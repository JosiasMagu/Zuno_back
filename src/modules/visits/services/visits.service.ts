import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PropertyStatus,
  UserRole,
  VisitStatus,
} from '@prisma/client';
import * as crypto from 'crypto';

import { ApiErrors } from '../../../common/exceptions/api.exception';
import { ErrorCode } from '../../../common/exceptions/error-codes';
import {
  AuditService,
  SYSTEM_ACTOR_ID,
} from '../../../shared/audit/audit.service';
import {
  VISIT_FEE,
  VISIT_REPORT_WINDOW_HOURS,
} from '../../../shared/constants/policy';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  runSerializable,
  writeConflict,
} from '../../../shared/db/serializable-transaction';
import { PushService } from '../../../shared/push/push.service';
import { itemFailureOf } from '../../../shared/scheduling/job-failures';
import { processDue } from '../../../shared/scheduling/process-due';
import { issueProviderStrike } from '../../../shared/strikes/provider-strikes';
import { EscrowRefundService } from '../../payments/services/escrow-refund.service';
import { PaymentsService } from '../../payments/services/payments.service';
import { offersLongTerm } from '../../properties/property-rules';
import {
  CreateVisitDto,
  FindVisitsQueryDto,
  ReportVisitNoShowDto,
  ResolveVisitNoShowDto,
  VisitReasonDto,
} from '../dto/visit.dto';
import {
  VISIT_INCLUDE,
  VisitEntity,
  VisitPresenter,
  VisitViewerRole,
} from '../presenters/visit.presenter';
import {
  OPEN_VISIT_STATUSES,
  visitPaymentDeadline,
  visitReportDeadline,
  visitTimeProblem,
} from '../visit-rules';

const HOUR_MS = 60 * 60 * 1000;
const JOB_BATCH_SIZE = 50;

const visitChanged = writeConflict(
  'A visita mudou entretanto. Actualize e tente de novo.',
);

/** A data de uma visita como aparece nos avisos. */
function when(date: Date): string {
  return date.toLocaleString('pt-PT', {
    timeZone: 'Africa/Maputo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Visitas a casas para arrendar (arrendamento mensal).
 *
 * O cliente propõe o dia e a hora e paga a taxa de visita. Com a taxa paga,
 * o dono confirma (o cliente passa a ver a morada e o telefone) ou recusa (a
 * taxa volta ao cliente). Depois da hora, o cliente tem
 * VISIT_REPORT_WINDOW_HOURS horas para dizer que o dono faltou; senão, a
 * visita conta como feita e a taxa fica para a Zuno.
 *
 * A taxa passa pelo mesmo pagamento do escrow: a cobrança, a confirmação, o
 * reembolso e a reconciliação são os mesmos das reservas.
 */
@Injectable()
export class VisitsService {
  private readonly logger = new Logger(VisitsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly push: PushService,
    private readonly payments: PaymentsService,
    private readonly escrowRefunds: EscrowRefundService,
  ) {}

  // ─── Pedir ──────────────────────────────────────────────────────────────────

  async request(clientId: string, dto: CreateVisitDto) {
    const now = new Date();
    const scheduledFor = new Date(dto.scheduledFor);
    const problem = visitTimeProblem(scheduledFor, now);
    if (problem) {
      throw ApiErrors.badRequest(ErrorCode.VISIT_TIME_INVALID, problem);
    }

    const property = await this.prisma.property.findUnique({
      where: { id: dto.propertyId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        rentalMode: true,
        owner: { select: { isActive: true } },
      },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException('Imóvel não encontrado.');
    }

    if (
      property.status !== PropertyStatus.ACTIVE ||
      !property.owner.isActive ||
      !offersLongTerm(property.rentalMode)
    ) {
      throw ApiErrors.badRequest(
        ErrorCode.VISIT_NOT_OFFERED,
        'Esta casa não está a receber visitas para arrendamento.',
      );
    }

    if (property.ownerId === clientId) {
      throw new BadRequestException(
        'Não pode pedir uma visita à sua própria casa.',
      );
    }

    const visitId = await runSerializable(
      this.prisma,
      async (tx) => {
        const open = await tx.propertyVisit.findFirst({
          where: {
            propertyId: property.id,
            clientId,
            status: { in: OPEN_VISIT_STATUSES },
          },
          select: { id: true },
        });
        if (open) {
          throw ApiErrors.conflict(
            ErrorCode.VISIT_ALREADY_OPEN,
            'Já tem uma visita em aberto a esta casa.',
          );
        }

        const visit = await tx.propertyVisit.create({
          data: {
            propertyId: property.id,
            clientId,
            ownerId: property.ownerId,
            scheduledFor,
            message: dto.message || null,
            fee: VISIT_FEE,
            status: VisitStatus.AWAITING_PAYMENT,
            expiresAt: visitPaymentDeadline(now, scheduledFor),
          },
        });

        // A taxa toda é da Zuno: o dono não recebe parte dela.
        await tx.payment.create({
          data: {
            visitId: visit.id,
            clientId,
            ownerId: property.ownerId,
            rentalAmount: VISIT_FEE,
            depositAmount: 0,
            platformFee: VISIT_FEE,
            discountAmount: 0,
            totalCharged: VISIT_FEE,
            ownerPayout: 0,
            method: PaymentMethod.MPESA,
            status: PaymentStatus.PENDING,
            receiptNumber: await this.receiptNumber(tx),
          },
        });

        await this.audit.record(
          {
            action: AuditAction.VISIT_REQUESTED,
            actorId: clientId,
            targetType: 'PropertyVisit',
            targetId: visit.id,
            amount: VISIT_FEE,
            metadata: { propertyId: property.id, scheduledFor },
          },
          tx,
        );

        return visit.id;
      },
      visitChanged,
    );

    return {
      message: 'Visita pedida. Pague a taxa para o dono a receber.',
      data: await this.present(visitId, 'CLIENT'),
    };
  }

  // ─── Ler ────────────────────────────────────────────────────────────────────

  findMine(clientId: string, query: FindVisitsQueryDto) {
    return this.list({ clientId }, query, 'CLIENT');
  }

  /** O dono só vê as visitas pagas: um pedido por pagar ainda não é dele. */
  findHosting(ownerId: string, query: FindVisitsQueryDto) {
    return this.list(
      { ownerId, status: { not: VisitStatus.AWAITING_PAYMENT } },
      query,
      'OWNER',
    );
  }

  /** A fila do admin: faltas do dono reportadas e por decidir. */
  async findReported(adminId: string, query: FindVisitsQueryDto) {
    await this.assertAdmin(adminId);
    return this.list({ status: VisitStatus.NO_SHOW_REPORTED }, query, 'ADMIN');
  }

  async findOne(userId: string, id: string) {
    const visit = await this.load(id);
    const role = await this.roleOf(userId, visit);
    return {
      message: 'Visita obtida com sucesso.',
      data: VisitPresenter.toItem(visit, role),
    };
  }

  // ─── Dono ───────────────────────────────────────────────────────────────────

  async confirm(ownerId: string, id: string) {
    const visit = await this.load(id);
    this.assertOwner(ownerId, visit);
    this.assertStatus(visit, [VisitStatus.REQUESTED]);
    if (visit.scheduledFor <= new Date()) {
      throw new BadRequestException('A hora desta visita já passou.');
    }

    await runSerializable(
      this.prisma,
      async (tx) => {
        await this.move(tx, id, [VisitStatus.REQUESTED], {
          status: VisitStatus.CONFIRMED,
          confirmedAt: new Date(),
        });
        await this.record(tx, AuditAction.VISIT_CONFIRMED, ownerId, id);
      },
      visitChanged,
    );

    this.notify(visit.client.pushToken, {
      title: '✅ Visita confirmada',
      body: `O dono confirmou a visita a "${visit.property.title}" (${when(visit.scheduledFor)}). Já pode ver a morada e o telefone.`,
      visitId: id,
    });

    return {
      message: 'Visita confirmada.',
      data: await this.present(id, 'OWNER'),
    };
  }

  async decline(ownerId: string, id: string, dto: VisitReasonDto) {
    const visit = await this.load(id);
    this.assertOwner(ownerId, visit);
    this.assertStatus(visit, [VisitStatus.REQUESTED]);

    await runSerializable(
      this.prisma,
      async (tx) => {
        await this.move(tx, id, [VisitStatus.REQUESTED], {
          status: VisitStatus.DECLINED,
          declineReason: dto.reason ?? null,
        });
        await this.refundFee(tx, id, ownerId, 'Visita recusada pelo dono.');
        await this.record(tx, AuditAction.VISIT_DECLINED, ownerId, id, {
          reason: dto.reason ?? null,
        });
      },
      visitChanged,
    );

    this.notify(visit.client.pushToken, {
      title: 'Visita recusada',
      body: `O dono não pode receber a visita a "${visit.property.title}". A taxa de ${VISIT_FEE} MZN vai ser devolvida.`,
      visitId: id,
    });

    return {
      message: 'Visita recusada. A taxa vai ser devolvida ao cliente.',
      data: await this.present(id, 'OWNER'),
    };
  }

  // ─── Cancelar ───────────────────────────────────────────────────────────────

  /**
   * O cliente cancela: sem custo enquanto o dono não confirmou; depois de
   * confirmada, a taxa fica para a Zuno. O dono cancela: a taxa volta toda ao
   * cliente e, se a visita já estava confirmada, o dono leva uma falta.
   */
  async cancel(userId: string, id: string, dto: VisitReasonDto) {
    const visit = await this.load(id);
    const byClient = visit.clientId === userId;
    const byOwner = visit.ownerId === userId;
    if (!byClient && !byOwner) {
      throw new ForbiddenException('Esta visita não é sua.');
    }

    const allowed = byClient
      ? [
          VisitStatus.AWAITING_PAYMENT,
          VisitStatus.REQUESTED,
          VisitStatus.CONFIRMED,
        ]
      : [VisitStatus.REQUESTED, VisitStatus.CONFIRMED];
    this.assertStatus(visit, allowed);

    if (
      visit.status === VisitStatus.CONFIRMED &&
      visit.scheduledFor <= new Date()
    ) {
      throw new BadRequestException(
        byClient
          ? 'A hora da visita já passou. Confirme que a visita aconteceu, ou diga que o dono não apareceu.'
          : 'A hora da visita já passou e já não pode ser cancelada.',
      );
    }

    const feeKept = byClient && visit.status === VisitStatus.CONFIRMED;
    const ownerMissesIt = byOwner && visit.status === VisitStatus.CONFIRMED;

    await runSerializable(
      this.prisma,
      async (tx) => {
        await this.move(tx, id, [visit.status], {
          status: VisitStatus.CANCELLED,
          expiresAt: null,
          cancelledAt: new Date(),
          cancelledById: userId,
          cancellationReason: dto.reason ?? null,
        });

        if (feeKept) {
          await this.payments.keepVisitFee(
            tx,
            visit.payment!.id,
            userId,
            'Taxa de visita: o cliente cancelou uma visita já confirmada.',
          );
        } else {
          await this.refundFee(
            tx,
            id,
            userId,
            byClient
              ? 'Visita cancelada pelo cliente antes de o dono confirmar.'
              : 'Visita cancelada pelo dono.',
          );
        }

        if (ownerMissesIt) {
          await issueProviderStrike(tx, this.audit, {
            providerId: visit.ownerId,
            actorId: userId,
            visitId: id,
            reason: `Cancelou a visita ${id} depois de a confirmar.`,
          });
        }

        await this.record(tx, AuditAction.VISIT_CANCELLED, userId, id, {
          by: byClient ? 'CLIENT' : 'OWNER',
          feeKept,
          reason: dto.reason ?? null,
        });
      },
      visitChanged,
    );

    if (byClient && visit.status !== VisitStatus.AWAITING_PAYMENT) {
      this.notify(visit.owner.pushToken, {
        title: 'Visita cancelada',
        body: `O cliente cancelou a visita a "${visit.property.title}" (${when(visit.scheduledFor)}).`,
        visitId: id,
      });
    }
    if (byOwner) {
      this.notify(visit.client.pushToken, {
        title: 'Visita cancelada',
        body: `O dono cancelou a visita a "${visit.property.title}". A taxa de ${VISIT_FEE} MZN vai ser devolvida.`,
        visitId: id,
      });
    }

    return {
      message: feeKept
        ? 'Visita cancelada. Como o dono já a tinha confirmado, a taxa não é devolvida.'
        : visit.status === VisitStatus.AWAITING_PAYMENT
          ? 'Visita cancelada.'
          : 'Visita cancelada. A taxa vai ser devolvida ao cliente.',
      data: await this.present(id, byClient ? 'CLIENT' : 'OWNER'),
    };
  }

  // ─── Depois da hora ─────────────────────────────────────────────────────────

  /** O cliente diz que a visita aconteceu: a taxa fica para a Zuno. */
  async complete(clientId: string, id: string) {
    const visit = await this.load(id);
    this.assertClient(clientId, visit);
    this.assertStatus(visit, [VisitStatus.CONFIRMED]);
    if (visit.scheduledFor > new Date()) {
      throw new BadRequestException('A visita ainda não aconteceu.');
    }

    await runSerializable(
      this.prisma,
      (tx) => this.applyCompletion(tx, id, clientId),
      visitChanged,
    );

    return {
      message: 'Obrigado! Fale com o dono para combinar o arrendamento.',
      data: await this.present(id, 'CLIENT'),
    };
  }

  /** O cliente diz que o dono não apareceu. Decide um admin. */
  async reportNoShow(clientId: string, id: string, dto: ReportVisitNoShowDto) {
    const visit = await this.load(id);
    this.assertClient(clientId, visit);
    this.assertStatus(visit, [VisitStatus.CONFIRMED]);

    const now = new Date();
    if (visit.scheduledFor > now) {
      throw new BadRequestException('A visita ainda não aconteceu.');
    }
    if (now > visitReportDeadline(visit.scheduledFor)) {
      throw new BadRequestException(
        `Uma falta reporta-se até ${VISIT_REPORT_WINDOW_HOURS} horas depois da visita.`,
      );
    }

    await runSerializable(
      this.prisma,
      async (tx) => {
        await this.move(tx, id, [VisitStatus.CONFIRMED], {
          status: VisitStatus.NO_SHOW_REPORTED,
          noShowReportedAt: now,
          noShowNote: dto.note || null,
        });
        await this.record(
          tx,
          AuditAction.VISIT_NO_SHOW_REPORTED,
          clientId,
          id,
          {
            note: dto.note ?? null,
          },
        );
      },
      visitChanged,
    );

    this.notify(visit.owner.pushToken, {
      title: 'Falta na visita',
      body: `O cliente disse que não estava ninguém na visita a "${visit.property.title}". A equipa Zuno vai analisar.`,
      visitId: id,
    });

    return {
      message:
        'Recebemos a sua indicação. A equipa Zuno vai analisar e, se o dono faltou, a taxa é devolvida.',
      data: await this.present(id, 'CLIENT'),
    };
  }

  /** O admin decide uma falta reportada. */
  async resolveNoShow(adminId: string, id: string, dto: ResolveVisitNoShowDto) {
    await this.assertAdmin(adminId);
    const visit = await this.load(id);
    if (visit.clientId === adminId || visit.ownerId === adminId) {
      throw new ForbiddenException('Não pode decidir uma visita sua.');
    }
    this.assertStatus(visit, [VisitStatus.NO_SHOW_REPORTED]);

    await runSerializable(
      this.prisma,
      async (tx) => {
        if (dto.ownerMissed) {
          await this.move(tx, id, [VisitStatus.NO_SHOW_REPORTED], {
            status: VisitStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelledById: adminId,
            cancellationReason: 'O dono faltou à visita.',
            resolvedById: adminId,
          });
          await this.refundFee(tx, id, adminId, 'O dono faltou à visita.');
          await issueProviderStrike(tx, this.audit, {
            providerId: visit.ownerId,
            actorId: adminId,
            visitId: id,
            reason: `Faltou à visita ${id}.`,
          });
        } else {
          await this.move(tx, id, [VisitStatus.NO_SHOW_REPORTED], {
            status: VisitStatus.COMPLETED,
            completedAt: new Date(),
            resolvedById: adminId,
          });
          await this.payments.keepVisitFee(
            tx,
            visit.payment!.id,
            adminId,
            'Taxa de visita: a falta reportada não se confirmou.',
          );
        }
        await this.record(tx, AuditAction.VISIT_NO_SHOW_RESOLVED, adminId, id, {
          ownerMissed: dto.ownerMissed,
        });
      },
      visitChanged,
    );

    this.notify(visit.client.pushToken, {
      title: dto.ownerMissed ? 'Taxa devolvida' : 'Falta não confirmada',
      body: dto.ownerMissed
        ? `Confirmámos que o dono faltou à visita a "${visit.property.title}". A taxa de ${VISIT_FEE} MZN vai ser devolvida.`
        : `Analisámos a visita a "${visit.property.title}" e não confirmámos a falta do dono. A taxa não é devolvida.`,
      visitId: id,
    });
    this.notify(visit.owner.pushToken, {
      title: dto.ownerMissed ? 'Falta registada' : 'Falta não confirmada',
      body: dto.ownerMissed
        ? `A equipa Zuno confirmou que faltou à visita a "${visit.property.title}". Ficou registada uma falta na sua conta.`
        : `A equipa Zuno não confirmou a falta na visita a "${visit.property.title}".`,
      visitId: id,
    });

    return {
      message: dto.ownerMissed
        ? 'Decidido: o dono faltou. A taxa vai ser devolvida.'
        : 'Decidido: a visita aconteceu. A taxa fica para a Zuno.',
      data: await this.present(id, 'ADMIN'),
    };
  }

  // ─── Relógio ────────────────────────────────────────────────────────────────

  /**
   * Expira as visitas que não foram pagas a tempo, e as que o dono não
   * confirmou antes da hora (a taxa volta ao cliente). Chamado pelo
   * VisitsScheduler.
   */
  async expireDue(): Promise<number> {
    const now = new Date();

    return processDue({
      fetchBatch: (seenIds) =>
        this.prisma.propertyVisit.findMany({
          where: {
            id: { notIn: seenIds },
            OR: [
              {
                status: VisitStatus.AWAITING_PAYMENT,
                expiresAt: { lte: now },
              },
              { status: VisitStatus.REQUESTED, scheduledFor: { lte: now } },
            ],
          },
          select: { id: true },
          take: JOB_BATCH_SIZE,
        }),
      handle: (visit) => this.expire(visit.id, now),
      onFailure: itemFailureOf('visits-expire'),
    });
  }

  /**
   * Fechada a janela para reportar uma falta, a visita confirmada conta como
   * feita e a taxa fica para a Zuno. Chamado pelo VisitsScheduler.
   */
  async completeDue(): Promise<number> {
    const cutoff = new Date(Date.now() - VISIT_REPORT_WINDOW_HOURS * HOUR_MS);

    return processDue({
      fetchBatch: (seenIds) =>
        this.prisma.propertyVisit.findMany({
          where: {
            id: { notIn: seenIds },
            status: VisitStatus.CONFIRMED,
            scheduledFor: { lte: cutoff },
          },
          select: { id: true },
          take: JOB_BATCH_SIZE,
        }),
      handle: (visit) =>
        runSerializable(
          this.prisma,
          (tx) => this.applyCompletion(tx, visit.id, null),
          visitChanged,
        ),
      onFailure: itemFailureOf('visits-complete'),
    });
  }

  private async expire(id: string, now: Date): Promise<void> {
    const visit = await this.load(id);
    const ownerDidNotAnswer = visit.status === VisitStatus.REQUESTED;

    const expired = await runSerializable(
      this.prisma,
      async (tx) => {
        const moved = await tx.propertyVisit.updateMany({
          where: ownerDidNotAnswer
            ? { id, status: VisitStatus.REQUESTED, scheduledFor: { lte: now } }
            : {
                id,
                status: VisitStatus.AWAITING_PAYMENT,
                expiresAt: { lte: now },
              },
          data: { status: VisitStatus.EXPIRED, expiresAt: null },
        });
        if (moved.count === 0) return false;

        await this.refundFee(
          tx,
          id,
          null,
          'O dono não respondeu ao pedido de visita a tempo.',
        );
        await this.record(tx, AuditAction.VISIT_EXPIRED, SYSTEM_ACTOR_ID, id, {
          reason: ownerDidNotAnswer ? 'owner_did_not_answer' : 'not_paid',
        });
        return true;
      },
      visitChanged,
    );

    if (expired && ownerDidNotAnswer) {
      this.notify(visit.client.pushToken, {
        title: 'O dono não respondeu',
        body: `O dono não confirmou a visita a "${visit.property.title}" a tempo. A taxa de ${VISIT_FEE} MZN vai ser devolvida.`,
        visitId: id,
      });
      this.notify(visit.owner.pushToken, {
        title: 'Pedido de visita expirado',
        body: `Não respondeu ao pedido de visita a "${visit.property.title}" antes da hora. A taxa foi devolvida ao cliente.`,
        visitId: id,
      });
    }
  }

  private async applyCompletion(
    tx: Prisma.TransactionClient,
    id: string,
    actorId: string | null,
  ): Promise<void> {
    const visit = await tx.propertyVisit.findUnique({
      where: { id },
      select: { status: true, payment: { select: { id: true } } },
    });
    if (visit?.status !== VisitStatus.CONFIRMED || !visit.payment) return;

    await this.move(tx, id, [VisitStatus.CONFIRMED], {
      status: VisitStatus.COMPLETED,
      completedAt: new Date(),
    });
    await this.payments.keepVisitFee(
      tx,
      visit.payment.id,
      actorId,
      'Taxa de visita: a visita aconteceu.',
    );
    await this.record(
      tx,
      AuditAction.VISIT_COMPLETED,
      actorId ?? SYSTEM_ACTOR_ID,
      id,
      { automatic: actorId === null },
    );
  }

  // ─── Auxiliares ─────────────────────────────────────────────────────────────

  /**
   * Fecha o dinheiro de uma visita que não aconteceu: o pagamento por pagar
   * fica FAILED; a taxa retida volta toda ao cliente.
   */
  private async refundFee(
    tx: Prisma.TransactionClient,
    visitId: string,
    actorId: string | null,
    reason: string,
  ): Promise<void> {
    const payment = await tx.payment.findUnique({
      where: { visitId },
      select: {
        id: true,
        status: true,
        totalCharged: true,
        depositStatus: true,
        clientId: true,
      },
    });

    if (payment?.status === PaymentStatus.PENDING) {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });
      return;
    }

    if (payment?.status === PaymentStatus.HELD) {
      await this.escrowRefunds.refundInFull(tx, payment, {
        actorId,
        reason: `Reembolso da taxa de visita. ${reason}`,
      });
    }
  }

  /** Muda o estado só se a visita ainda estiver num dos estados esperados. */
  private async move(
    tx: Prisma.TransactionClient,
    id: string,
    from: VisitStatus[],
    data: Prisma.PropertyVisitUpdateManyMutationInput,
  ): Promise<void> {
    const moved = await tx.propertyVisit.updateMany({
      where: { id, status: { in: from } },
      data,
    });
    if (moved.count === 0) {
      throw visitChanged();
    }
  }

  private record(
    tx: Prisma.TransactionClient,
    action: AuditAction,
    actorId: string,
    visitId: string,
    metadata?: Record<string, unknown>,
  ) {
    return this.audit.record(
      {
        action,
        actorId,
        targetType: 'PropertyVisit',
        targetId: visitId,
        ...(metadata ? { metadata } : {}),
      },
      tx,
    );
  }

  private async list(
    where: Prisma.PropertyVisitWhereInput,
    query: FindVisitsQueryDto,
    role: VisitViewerRole,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const filter: Prisma.PropertyVisitWhereInput = query.status
      ? { AND: [where, { status: query.status }] }
      : where;

    const [items, total] = await Promise.all([
      this.prisma.propertyVisit.findMany({
        where: filter,
        include: VISIT_INCLUDE,
        orderBy: { scheduledFor: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.propertyVisit.count({ where: filter }),
    ]);

    return {
      message: 'Visitas obtidas com sucesso.',
      data: items.map((visit) => VisitPresenter.toItem(visit, role)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  private async load(id: string): Promise<VisitEntity> {
    const visit = await this.prisma.propertyVisit.findUnique({
      where: { id },
      include: VISIT_INCLUDE,
    });
    if (!visit) throw new NotFoundException('Visita não encontrada.');
    return visit;
  }

  private async present(id: string, role: VisitViewerRole) {
    return VisitPresenter.toItem(await this.load(id), role);
  }

  private async roleOf(
    userId: string,
    visit: VisitEntity,
  ): Promise<VisitViewerRole> {
    if (visit.clientId === userId) return 'CLIENT';
    if (visit.ownerId === userId) return 'OWNER';
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (user?.role === UserRole.ADMIN) return 'ADMIN';
    throw new ForbiddenException('Esta visita não é sua.');
  }

  private assertOwner(userId: string, visit: VisitEntity) {
    if (visit.ownerId !== userId) {
      throw new ForbiddenException('Só o dono da casa pode fazer isto.');
    }
  }

  private assertClient(userId: string, visit: VisitEntity) {
    if (visit.clientId !== userId) {
      throw new ForbiddenException('Só quem pediu a visita pode fazer isto.');
    }
  }

  private assertStatus(visit: VisitEntity, allowed: VisitStatus[]) {
    if (!allowed.includes(visit.status)) {
      throw new BadRequestException(
        'O estado desta visita já não permite isto.',
      );
    }
  }

  private async assertAdmin(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (user?.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Só um administrador pode fazer isto.');
    }
  }

  private async receiptNumber(tx: Prisma.TransactionClient): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = `ZUNO-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
      const taken = await tx.payment.findUnique({
        where: { receiptNumber: candidate },
        select: { id: true },
      });
      if (!taken) return candidate;
    }
    throw new BadRequestException(
      'Não foi possível gerar um número de recibo único.',
    );
  }

  /** Um aviso que falha nunca desfaz o que já foi feito. */
  private notify(
    pushToken: string | null,
    notice: { title: string; body: string; visitId: string },
  ): void {
    if (!pushToken) return;
    this.push
      .send({
        to: pushToken,
        title: notice.title,
        body: notice.body,
        data: { type: 'visit', visitId: notice.visitId },
      })
      .catch((error: unknown) =>
        this.logger.warn(
          `Aviso da visita ${notice.visitId} falhou: ${String(error)}`,
        ),
      );
  }
}
