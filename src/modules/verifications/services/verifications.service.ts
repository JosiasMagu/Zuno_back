import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, VerificationStatus } from '@prisma/client';

import {
  AuditService,
  SYSTEM_ACTOR_ID,
} from '../../../shared/audit/audit.service';
import { CloudinaryService } from '../../../shared/cloudinary/cloudinary.service';
import {
  IDENTITY_DOCUMENT_LINK_MINUTES,
  IDENTITY_UPLOAD_KEEP_HOURS,
} from '../../../shared/constants/policy';
import { PrismaService } from '../../../shared/db/prisma.service';
import { itemFailureOf } from '../../../shared/scheduling/job-failures';
import { processDue } from '../../../shared/scheduling/process-due';
import { SubmitVerificationDto } from '../dto/submit-verification.dto';
import {
  identityDocumentsFolder,
  isOwnIdentityDocument,
} from '../identity-documents';
import { VerificationPresenter } from '../presenters/verification.presenter';

const DOCUMENT_IDS = {
  documentFrontId: true,
  documentBackId: true,
  selfieId: true,
} as const;

type DocumentIds = Record<keyof typeof DOCUMENT_IDS, string | null>;

const idsOf = (documents: DocumentIds): string[] =>
  [
    documents.documentFrontId,
    documents.documentBackId,
    documents.selfieId,
  ].filter((id): id is string => id !== null);

const UPLOAD_FIRST =
  'Carrega primeiro cada foto em /users/me/verification/documents e envia os identificadores que recebeste.';

const HOUR_MS = 60 * 60 * 1000;

/** Quantas fotos por submeter o job de limpeza trata de cada vez. */
const PURGE_BATCH = 100;

export const PURGE_UPLOADS_JOB = 'kyc-purge-abandoned-uploads';

@Injectable()
export class VerificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /**
   * Guarda a foto de um documento no armazenamento privado. O identificador
   * que devolve é o que segue na submissão.
   */
  async uploadDocument(userId: string, file: Express.Multer.File) {
    await this.findSubmittable(userId);

    const { publicId } = await this.cloudinary.uploadPrivateImage(
      file,
      identityDocumentsFolder(userId),
    );

    try {
      await this.prisma.identityDocumentUpload.create({
        data: { id: publicId, userId },
      });
    } catch (error) {
      // Sem registo, a foto ficava no armazenamento sem ninguém saber dela.
      await this.cloudinary.deletePrivateImages([publicId]);
      throw error;
    }

    return {
      message: 'Documento carregado com sucesso.',
      data: { documentId: publicId },
    };
  }

  /**
   * Submete (ou resubmete após REJECTED) os documentos KYC do utilizador.
   * Reset para PENDING limpa o motivo da rejeição anterior.
   */
  async submit(userId: string, dto: SubmitVerificationDto) {
    const existing = await this.findSubmittable(userId);
    const documents = this.ownDocuments(userId, dto);
    const submitted = idsOf(documents);
    const previous = existing ? idsOf(existing) : [];
    // Numa resubmissão podem repetir-se fotos da submissão rejeitada.
    const fresh = submitted.filter((id) => !previous.includes(id));

    const v = await this.prisma.$transaction(async (tx) => {
      // Cada foto nova sai da lista das carregadas e passa para a
      // verificação. Uma que não esteja lá nunca foi carregada, já foi usada
      // ou foi apagada por ter passado o prazo.
      const claimed = await tx.identityDocumentUpload.deleteMany({
        where: { id: { in: fresh }, userId },
      });
      if (claimed.count !== fresh.length) {
        throw new BadRequestException(UPLOAD_FIRST);
      }

      return existing
        ? // Resubmissão após rejeição: actualiza e volta a PENDING
          tx.userVerification.update({
            where: { userId },
            data: {
              status: VerificationStatus.PENDING,
              documentType: dto.documentType,
              ...documents,
              submittedAt: new Date(),
              reviewedAt: null,
              reviewedBy: null,
              rejectionReason: null,
            },
          })
        : tx.userVerification.create({
            data: { userId, documentType: dto.documentType, ...documents },
          });
    });

    await this.audit.record({
      action: AuditAction.USER_KYC_SUBMITTED,
      actorId: userId,
      targetType: 'UserVerification',
      targetId: v.id,
      metadata: {
        documentType: dto.documentType,
        isResubmission: !!existing,
      },
    });

    if (existing) {
      // Os documentos da submissão rejeitada que não se repetem deixaram de ter uso.
      await this.cloudinary.deletePrivateImages(
        previous.filter((id) => !submitted.includes(id)),
      );
    }

    return {
      message: 'Documentos submetidos. Aguarda revisão (até 48h).',
      data: VerificationPresenter.toOwnSummary(v),
    };
  }

  async getMyStatus(userId: string) {
    const v = await this.prisma.userVerification.findUnique({
      where: { userId },
    });

    if (!v) {
      return {
        message: 'Sem submissão de KYC ainda.',
        data: null,
      };
    }

    return {
      message: 'Estado de verificação obtido com sucesso.',
      data: VerificationPresenter.toOwnSummary(v),
    };
  }

  async findPending() {
    const items = await this.prisma.userVerification.findMany({
      where: { status: VerificationStatus.PENDING },
      orderBy: { submittedAt: 'asc' },
      include: {
        user: { select: { id: true, name: true, phone: true, role: true } },
      },
    });

    return {
      message: 'Verificações pendentes obtidas com sucesso.',
      data: items.map((v) => VerificationPresenter.toAdminItem(v)),
    };
  }

  async approve(adminId: string, verificationId: string) {
    const v = await this.prisma.userVerification.findUnique({
      where: { id: verificationId },
      select: { id: true, userId: true, status: true },
    });

    if (!v) {
      throw new NotFoundException('Verificação não encontrada.');
    }
    if (v.status === VerificationStatus.VERIFIED) {
      throw new BadRequestException('Já aprovada anteriormente.');
    }

    const updated = await this.prisma.userVerification.update({
      where: { id: verificationId },
      data: {
        status: VerificationStatus.VERIFIED,
        reviewedAt: new Date(),
        reviewedBy: adminId,
        rejectionReason: null,
      },
      include: {
        user: { select: { id: true, name: true, phone: true, role: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.USER_KYC_APPROVED,
      actorId: adminId,
      targetType: 'UserVerification',
      targetId: verificationId,
      metadata: {
        userId: v.userId,
        previousStatus: v.status,
      },
    });

    return {
      message: 'Verificação aprovada. Utilizador agora é VERIFIED.',
      data: VerificationPresenter.toAdminItem(updated),
    };
  }

  async reject(adminId: string, verificationId: string, reason: string) {
    const v = await this.prisma.userVerification.findUnique({
      where: { id: verificationId },
      select: { id: true, userId: true, status: true },
    });

    if (!v) {
      throw new NotFoundException('Verificação não encontrada.');
    }
    if (v.status === VerificationStatus.REJECTED) {
      throw new BadRequestException('Já rejeitada anteriormente.');
    }

    const updated = await this.prisma.userVerification.update({
      where: { id: verificationId },
      data: {
        status: VerificationStatus.REJECTED,
        reviewedAt: new Date(),
        reviewedBy: adminId,
        rejectionReason: reason,
      },
      include: {
        user: { select: { id: true, name: true, phone: true, role: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.USER_KYC_REJECTED,
      actorId: adminId,
      targetType: 'UserVerification',
      targetId: verificationId,
      metadata: {
        userId: v.userId,
        previousStatus: v.status,
        reason,
      },
    });

    return {
      message: 'Verificação rejeitada. Utilizador pode resubmeter.',
      data: VerificationPresenter.toAdminItem(updated),
    };
  }

  /**
   * Os documentos de uma verificação, para o admin decidir. São os dados
   * mais sensíveis que a plataforma guarda: os endereços valem poucos
   * minutos e cada consulta fica em auditoria, ou não se mostra nada.
   */
  async viewDocuments(adminId: string, verificationId: string) {
    const v = await this.prisma.userVerification.findUnique({
      where: { id: verificationId },
      select: { id: true, userId: true, ...DOCUMENT_IDS },
    });

    if (!v) {
      throw new NotFoundException('Verificação não encontrada.');
    }

    await this.prisma.$transaction((tx) =>
      this.audit.record(
        {
          action: AuditAction.USER_KYC_DOCUMENTS_VIEWED,
          actorId: adminId,
          targetType: 'UserVerification',
          targetId: v.id,
          metadata: { userId: v.userId },
        },
        tx,
      ),
    );

    const expiresAt = new Date(
      Date.now() + IDENTITY_DOCUMENT_LINK_MINUTES * 60_000,
    );
    const linkTo = (documentId: string | null) =>
      documentId
        ? this.cloudinary.privateImageUrl(documentId, expiresAt)
        : null;

    return {
      message: 'Documentos obtidos com sucesso.',
      data: {
        verificationId: v.id,
        documentFront: linkTo(v.documentFrontId),
        documentBack: linkTo(v.documentBackId),
        selfie: linkTo(v.selfieId),
        expiresAt,
      },
    };
  }

  /**
   * Apaga do armazenamento as fotos carregadas há mais de
   * IDENTITY_UPLOAD_KEEP_HOURS que nunca entraram numa submissão. Devolve
   * quantas apagou.
   */
  async purgeAbandonedUploads(now = new Date()): Promise<number> {
    const cutoff = new Date(
      now.getTime() - IDENTITY_UPLOAD_KEEP_HOURS * HOUR_MS,
    );

    let purged = 0;

    await processDue({
      fetchBatch: (seenIds) =>
        this.prisma.identityDocumentUpload.findMany({
          where: { createdAt: { lt: cutoff }, id: { notIn: seenIds } },
          orderBy: { createdAt: 'asc' },
          take: PURGE_BATCH,
        }),
      handle: async (upload) => {
        // Primeiro sai da lista: se a conta a submeter neste instante, uma
        // das duas operações fica sem ela e a foto não é apagada em uso.
        const claimed = await this.prisma.identityDocumentUpload.deleteMany({
          where: { id: upload.id },
        });
        if (claimed.count === 0) {
          return;
        }

        try {
          await this.cloudinary.destroyPrivateImage(upload.id);
        } catch (error) {
          // Volta à lista, para a próxima execução tentar de novo.
          await this.prisma.identityDocumentUpload.create({ data: upload });
          throw error;
        }

        purged += 1;
        await this.audit.record({
          action: AuditAction.USER_KYC_UPLOAD_PURGED,
          actorId: SYSTEM_ACTOR_ID,
          targetType: 'User',
          targetId: upload.userId,
          metadata: { documentId: upload.id },
        });
      },
      onFailure: itemFailureOf(PURGE_UPLOADS_JOB),
    });

    return purged;
  }

  /**
   * A verificação que a conta já tem, se ainda puder submeter. Quem está
   * verificado ou em revisão não submete nem carrega mais documentos.
   */
  private async findSubmittable(userId: string) {
    const existing = await this.prisma.userVerification.findUnique({
      where: { userId },
      select: { id: true, status: true, ...DOCUMENT_IDS },
    });

    if (existing?.status === VerificationStatus.VERIFIED) {
      throw new BadRequestException(
        'A tua conta já está verificada. Não é necessário resubmeter.',
      );
    }
    if (existing?.status === VerificationStatus.PENDING) {
      throw new BadRequestException(
        'Já tens uma submissão pendente em revisão.',
      );
    }

    return existing;
  }

  private ownDocuments(
    userId: string,
    dto: SubmitVerificationDto,
  ): DocumentIds {
    const documents = {
      documentFrontId: dto.documentFrontId,
      documentBackId: dto.documentBackId ?? null,
      selfieId: dto.selfieId,
    };
    const ids = idsOf(documents);

    if (ids.some((id) => !isOwnIdentityDocument(id, userId))) {
      throw new BadRequestException(UPLOAD_FIRST);
    }
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'Cada foto tem de ser um carregamento diferente.',
      );
    }

    return documents;
  }

  /**
   * True quando o utilizador tem o KYC aprovado. É o que decide se os
   * anúncios dele (equipamentos e serviços) se publicam sem revisão.
   */
  async isVerified(userId: string): Promise<boolean> {
    const v = await this.prisma.userVerification.findUnique({
      where: { userId },
      select: { status: true },
    });
    return v?.status === VerificationStatus.VERIFIED;
  }
}
