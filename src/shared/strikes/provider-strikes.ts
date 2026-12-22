import {
  AuditAction,
  EquipmentStatus,
  Prisma,
  PropertyStatus,
  ServiceStatus,
} from '@prisma/client';

import { AuditService, SYSTEM_ACTOR_ID } from '../audit/audit.service';
import {
  PROVIDER_LISTINGS_SUSPENSION_DAYS,
  PROVIDER_STRIKE_LIMIT,
  PROVIDER_STRIKE_WINDOW_DAYS,
} from '../constants/policy';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ProviderStrikeInput {
  providerId: string;
  /** Quem cancelou: é o autor do strike na auditoria. */
  actorId: string;
  /** A reserva de equipamento que o provider cancelou. */
  bookingId?: string;
  /** A reserva de serviço que o provider cancelou. */
  serviceBookingId?: string;
  /** A estadia que o dono do imóvel cancelou. */
  stayId?: string;
  /** A visita a que o dono faltou ou que cancelou depois de confirmar. */
  visitId?: string;
  reason: string;
}

/** A reserva que deu origem ao strike, como fica na auditoria. */
function reservationOf(strike: ProviderStrikeInput): Record<string, string> {
  if (strike.bookingId) return { bookingId: strike.bookingId };
  if (strike.stayId) return { stayId: strike.stayId };
  if (strike.visitId) return { visitId: strike.visitId };
  return { serviceBookingId: strike.serviceBookingId ?? '' };
}

/**
 * Regista um strike do provider, dentro da transacção que cancela a reserva.
 * A auditoria do strike, e a da suspensão se a houver, vão na mesma
 * transacção: não fica um sem a outra.
 *
 * Ao atingir o limite dentro da janela, os anúncios do provider ficam
 * suspensos: os equipamentos, os serviços e os imóveis activos passam a estar
 * em pausa e só voltam quando a suspensão acabar e ele os reabrir.
 *
 * Devolve até quando dura a suspensão, ou null se o limite não foi atingido.
 */
export async function issueProviderStrike(
  tx: Prisma.TransactionClient,
  audit: AuditService,
  strike: ProviderStrikeInput,
): Promise<Date | null> {
  const reservation = reservationOf(strike);

  await tx.providerStrike.create({
    data: {
      userId: strike.providerId,
      bookingId: strike.bookingId ?? null,
      serviceBookingId: strike.serviceBookingId ?? null,
      stayId: strike.stayId ?? null,
      reason: strike.reason,
    },
  });
  await audit.record(
    {
      action: AuditAction.PROVIDER_STRIKE_ISSUED,
      actorId: strike.actorId,
      targetType: 'User',
      targetId: strike.providerId,
      metadata: reservation,
    },
    tx,
  );

  const now = Date.now();
  const windowStart = new Date(now - PROVIDER_STRIKE_WINDOW_DAYS * DAY_MS);

  const strikeCount = await tx.providerStrike.count({
    where: { userId: strike.providerId, createdAt: { gte: windowStart } },
  });
  if (strikeCount < PROVIDER_STRIKE_LIMIT) {
    return null;
  }

  const suspendedUntil = new Date(
    now + PROVIDER_LISTINGS_SUSPENSION_DAYS * DAY_MS,
  );

  await tx.user.update({
    where: { id: strike.providerId },
    data: { listingsSuspendedUntil: suspendedUntil },
  });
  await tx.equipment.updateMany({
    where: { ownerId: strike.providerId, status: EquipmentStatus.ACTIVE },
    data: { isAvailable: false },
  });
  await tx.service.updateMany({
    where: { providerId: strike.providerId, status: ServiceStatus.ACTIVE },
    data: { isActive: false },
  });
  await tx.property.updateMany({
    where: { ownerId: strike.providerId, status: PropertyStatus.ACTIVE },
    data: { status: PropertyStatus.PAUSED },
  });
  await audit.record(
    {
      action: AuditAction.PROVIDER_LISTINGS_SUSPENDED,
      actorId: SYSTEM_ACTOR_ID,
      targetType: 'User',
      targetId: strike.providerId,
      metadata: {
        ...reservation,
        suspendedUntil: suspendedUntil.toISOString(),
      },
    },
    tx,
  );

  return suspendedUntil;
}
