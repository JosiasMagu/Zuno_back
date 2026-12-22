import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  AuditAction,
  BookingStatus,
  EquipmentStatus,
  PaymentStatus,
  PayoutStatus,
  Prisma,
  PropertyStatus,
  ServiceBookingStatus,
  ServiceQuoteStatus,
  ServiceRequestStatus,
  ServiceStatus,
  UserRole,
} from '@prisma/client';
import { randomBytes } from 'crypto';

import {
  ApiErrors,
  ApiException,
} from '../../../common/exceptions/api.exception';
import { ErrorCode } from '../../../common/exceptions/error-codes';
import { AuditService } from '../../../shared/audit/audit.service';
import { CloudinaryService } from '../../../shared/cloudinary/cloudinary.service';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  runSerializable,
  writeConflict,
} from '../../../shared/db/serializable-transaction';
import { PasswordConfirmationService } from '../../auth/services/password-confirmation.service';
import { PasswordHasher } from '../../auth/services/password-hasher.service';
import { SessionsService } from '../../auth/services/sessions.service';
import { RESERVING_STATUSES } from '../../bookings/booking-occupancy';
import { OPEN_VISIT_STATUSES } from '../../visits/visit-rules';

/** What still keeps an account from being deleted. */
export type DeletionBlockerKind =
  | 'BOOKINGS'
  | 'STAYS'
  | 'SERVICE_BOOKINGS'
  | 'VISITS'
  | 'HELD_PAYMENTS'
  | 'PAYOUTS';

export type DeletionBlocker = {
  kind: DeletionBlockerKind;
  count: number;
  /** Dito ao utilizador: "2 alugueres de equipamento em curso". */
  label: string;
};

/** Contratações de serviços que ainda não acabaram. */
const SERVICE_BOOKINGS_OPEN: ServiceBookingStatus[] = [
  ServiceBookingStatus.PENDING,
  ServiceBookingStatus.CONFIRMED,
  ServiceBookingStatus.IN_PROGRESS,
  ServiceBookingStatus.DISPUTED,
];

/** Pagamentos à conta que ainda não chegaram ao destino. */
const PAYOUTS_OWED: PayoutStatus[] = [
  PayoutStatus.PENDING,
  PayoutStatus.SENDING,
  PayoutStatus.FAILED,
];

const OPEN_REQUEST_STATUSES: ServiceRequestStatus[] = [
  ServiceRequestStatus.OPEN,
  ServiceRequestStatus.QUOTED,
];

/** O nome que os outros passam a ver nas conversas, avaliações e histórico. */
export const DELETED_ACCOUNT_NAME = 'Conta eliminada';

/**
 * Eliminar a conta, a pedido do próprio (exigido pela Apple e pelo Google).
 *
 * A linha do utilizador não se apaga: os pagamentos, o ledger, as disputas e a
 * auditoria apontam para ela e a lei obriga a guardá-los. Apagam-se os dados
 * pessoais (nome, telefone, email, nome de utilizador, foto, bio, número de
 * recebimento, documentos de identificação), os anúncios saem do ar e as
 * sessões acabam. As mensagens e as avaliações ficam para a outra parte, com
 * o autor a aparecer como "Conta eliminada".
 *
 * Só se elimina sem nada em curso: nem reservas, estadias, serviços ou visitas
 * abertos (de um lado ou do outro), nem dinheiro retido, nem pagamentos por
 * receber.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sessions: SessionsService,
    private readonly passwordConfirmation: PasswordConfirmationService,
    private readonly passwords: PasswordHasher,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /** O que ainda impede a eliminação, para a app mostrar antes de pedir a password. */
  async check(userId: string) {
    const blockers = await this.blockersOf(this.prisma, userId);
    return { data: { canDelete: blockers.length === 0, blockers } };
  }

  async delete(userId: string, currentPassword: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, deletedAt: true },
    });
    if (!account || account.deletedAt) {
      throw ApiErrors.notFound(ErrorCode.NOT_FOUND, 'Conta não encontrada.');
    }
    if (account.role === UserRole.ADMIN) {
      throw ApiErrors.forbidden(
        ErrorCode.ACCOUNT_DELETION_NOT_ALLOWED,
        'Uma conta de administrador é removida pela equipa da Zuno, não pela app.',
      );
    }

    await this.passwordConfirmation.confirm(
      userId,
      currentPassword,
      'ACCOUNT_DELETION',
    );

    // A password nova é um segredo que ninguém sabe: a conta não volta a entrar.
    const lockedHash = await this.passwords.hash(
      randomBytes(32).toString('hex'),
    );

    const documents = await runSerializable(
      this.prisma,
      async (tx) => {
        // Dentro da transacção, para não se cruzar com uma reserva nova.
        const blockers = await this.blockersOf(tx, userId);
        if (blockers.length > 0) {
          throw new ApiException(
            ErrorCode.ACCOUNT_DELETION_BLOCKED,
            'Ainda tem coisas em curso. Termine-as antes de eliminar a conta.',
            HttpStatus.CONFLICT,
            { blockers },
          );
        }

        const listings = await this.takeDownListings(tx, userId);
        await this.closeOpenRequests(tx, userId);

        const verification = await tx.userVerification.findUnique({
          where: { userId },
          select: {
            documentFrontId: true,
            documentBackId: true,
            selfieId: true,
          },
        });
        await tx.userVerification.deleteMany({ where: { userId } });

        const tag = `#eliminado-${userId}`;
        await tx.user.update({
          where: { id: userId },
          data: {
            name: DELETED_ACCOUNT_NAME,
            phone: tag,
            username: tag,
            email: null,
            passwordHash: lockedHash,
            avatarUrl: null,
            bio: null,
            pushToken: null,
            payoutMsisdn: null,
            isActive: false,
            isVerified: false,
            deletedAt: new Date(),
          },
        });

        await this.audit.record(
          {
            action: AuditAction.USER_DELETED,
            actorId: userId,
            targetType: 'User',
            targetId: userId,
            metadata: { role: account.role, ...listings },
          },
          tx,
        );

        return [
          verification?.documentFrontId,
          verification?.documentBackId,
          verification?.selfieId,
        ].filter((id): id is string => !!id);
      },
      writeConflict(
        'Entrou um pedido enquanto eliminava a conta. Tente de novo.',
      ),
    );

    await this.sessions.revokeAllForUser(userId);

    // Os ficheiros apagam-se depois: se a nuvem falhar, a conta já está
    // eliminada e fica só um aviso no log para limpar à mão.
    await Promise.all([
      this.cloudinary.deleteAvatar(userId),
      documents.length ? this.cloudinary.deletePrivateImages(documents) : null,
    ]).catch((error: unknown) =>
      this.logger.warn(
        `Conta ${userId} eliminada, mas ficaram ficheiros por apagar: ${String(error)}`,
      ),
    );

    return { message: 'A sua conta foi eliminada.' };
  }

  private async blockersOf(
    db: Prisma.TransactionClient | PrismaService,
    userId: string,
  ): Promise<DeletionBlocker[]> {
    const either = { OR: [{ clientId: userId }, { ownerId: userId }] };
    const [bookings, stays, serviceBookings, visits, held, payouts] =
      await Promise.all([
        db.booking.count({
          where: { ...either, status: { in: RESERVING_STATUSES } },
        }),
        db.stay.count({
          where: {
            ...either,
            status: {
              in: [
                BookingStatus.PENDING,
                BookingStatus.CONFIRMED,
                BookingStatus.ACTIVE,
                BookingStatus.DISPUTED,
              ],
            },
          },
        }),
        db.serviceBooking.count({
          where: {
            OR: [{ clientId: userId }, { providerId: userId }],
            status: { in: SERVICE_BOOKINGS_OPEN },
          },
        }),
        db.propertyVisit.count({
          where: { ...either, status: { in: OPEN_VISIT_STATUSES } },
        }),
        db.payment.count({ where: { ...either, status: PaymentStatus.HELD } }),
        db.payout.count({
          where: { recipientId: userId, status: { in: PAYOUTS_OWED } },
        }),
      ]);

    const blockers: DeletionBlocker[] = [];
    // Each text is whole, number included, so it can be translated as one.
    const add = (kind: DeletionBlockerKind, count: number, label: string) => {
      if (count > 0) blockers.push({ kind, count, label });
    };
    add(
      'BOOKINGS',
      bookings,
      bookings === 1
        ? `${bookings} aluguer de equipamento em curso`
        : `${bookings} alugueres de equipamento em curso`,
    );
    add(
      'STAYS',
      stays,
      stays === 1 ? `${stays} estadia em curso` : `${stays} estadias em curso`,
    );
    add(
      'SERVICE_BOOKINGS',
      serviceBookings,
      serviceBookings === 1
        ? `${serviceBookings} serviço em curso`
        : `${serviceBookings} serviços em curso`,
    );
    add(
      'VISITS',
      visits,
      visits === 1
        ? `${visits} visita a uma casa por terminar`
        : `${visits} visitas a casas por terminar`,
    );
    add(
      'HELD_PAYMENTS',
      held,
      held === 1
        ? `${held} pagamento retido pela Zuno`
        : `${held} pagamentos retidos pela Zuno`,
    );
    add(
      'PAYOUTS',
      payouts,
      payouts === 1
        ? `${payouts} pagamento por receber`
        : `${payouts} pagamentos por receber`,
    );
    return blockers;
  }

  /** Os anúncios da conta saem do ar, como se o dono os removesse um a um. */
  private async takeDownListings(tx: Prisma.TransactionClient, userId: string) {
    const [equipment, services, properties] = await Promise.all([
      tx.equipment.updateMany({
        where: { ownerId: userId, status: { not: EquipmentStatus.DELETED } },
        data: { status: EquipmentStatus.DELETED, isAvailable: false },
      }),
      tx.service.updateMany({
        where: { providerId: userId, status: { not: ServiceStatus.DELETED } },
        data: { status: ServiceStatus.DELETED, isActive: false },
      }),
      tx.property.updateMany({
        where: { ownerId: userId, status: { not: PropertyStatus.DELETED } },
        data: { status: PropertyStatus.DELETED },
      }),
    ]);
    return {
      equipmentRemoved: equipment.count,
      servicesRemoved: services.count,
      propertiesRemoved: properties.count,
    };
  }

  /**
   * Pedidos de orçamento sem dinheiro envolvido: os do cliente ficam
   * cancelados; os feitos aos serviços do fornecedor expiram, e os
   * orçamentos que ele enviou são retirados.
   */
  private async closeOpenRequests(
    tx: Prisma.TransactionClient,
    userId: string,
  ) {
    const asClient = await tx.serviceRequest.findMany({
      where: { clientId: userId, status: { in: OPEN_REQUEST_STATUSES } },
      select: { id: true },
    });
    if (asClient.length) {
      const ids = asClient.map((r) => r.id);
      await tx.serviceRequest.updateMany({
        where: { id: { in: ids } },
        data: { status: ServiceRequestStatus.CANCELLED },
      });
      await tx.serviceQuote.updateMany({
        where: { requestId: { in: ids }, status: ServiceQuoteStatus.PENDING },
        data: { status: ServiceQuoteStatus.REJECTED },
      });
    }

    await tx.serviceQuote.updateMany({
      where: { providerId: userId, status: ServiceQuoteStatus.PENDING },
      data: { status: ServiceQuoteStatus.WITHDRAWN },
    });
    await tx.serviceRequest.updateMany({
      where: {
        service: { providerId: userId },
        status: { in: OPEN_REQUEST_STATUSES },
      },
      data: { status: ServiceRequestStatus.EXPIRED },
    });
  }
}
