/**
 * O que a conta de quem mexe num anúncio pode fazer, igual para equipamentos
 * e serviços: quem o gere, quem publica sem revisão e quem está suspenso.
 */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';

import { listingsSuspended } from '../strikes/provider-strikes';
import { ListingEditor } from './listing-moderation';

type Accounts = Pick<Prisma.TransactionClient, 'user'>;

interface VerifiedAccounts {
  isVerified(userId: string): Promise<boolean>;
}

export type ListingKind = 'equipment' | 'service';

const AUTO_APPROVE_ENV: Record<ListingKind, string> = {
  equipment: 'AUTO_APPROVE_EQUIPMENT',
  service: 'AUTO_APPROVE_SERVICES',
};

const PUBLISHING_SUSPENDED =
  'A tua conta está temporariamente suspensa de publicar listagens devido a cancelamentos de reservas confirmadas.';

/**
 * Confirma que quem pede gere o anúncio, por ser o dono ou um admin, e
 * devolve o papel dele.
 */
export async function managerRoleOf(
  prisma: Accounts,
  userId: string,
  ownerId: string,
  forbiddenMessage: string,
): Promise<UserRole> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });

  if (!user) {
    throw new NotFoundException('Utilizador não encontrado.');
  }

  if (user.role !== UserRole.ADMIN && ownerId !== userId) {
    throw new ForbiddenException(forbiddenMessage);
  }

  return user.role;
}

/**
 * Este dono publica sem passar pela revisão: é um provider verificado, ou a
 * auto-aprovação está ligada no ambiente (desenvolvimento).
 */
export async function publishesWithoutReview(
  verifications: VerifiedAccounts,
  kind: ListingKind,
  ownerId: string,
): Promise<boolean> {
  return (
    process.env[AUTO_APPROVE_ENV[kind]] === 'true' ||
    (await verifications.isVerified(ownerId))
  );
}

/** Quem está a editar o anúncio, para as regras de `returnsToReview`. */
export async function editorOf(
  verifications: VerifiedAccounts,
  kind: ListingKind,
  role: UserRole,
  ownerId: string,
): Promise<ListingEditor> {
  if (role === UserRole.ADMIN) {
    return 'admin';
  }

  return (await publishesWithoutReview(verifications, kind, ownerId))
    ? 'trusted-owner'
    : 'owner';
}

/**
 * A conta que vai publicar um anúncio. Recusa quem tem os anúncios suspensos
 * por strikes.
 */
export async function publisherOf(
  prisma: Accounts,
  ownerId: string,
): Promise<{ role: UserRole } | null> {
  const publisher = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { role: true, listingsSuspendedUntil: true },
  });

  if (listingsSuspended(publisher?.listingsSuspendedUntil)) {
    throw new ForbiddenException(PUBLISHING_SUSPENDED);
  }

  return publisher;
}

/**
 * Quem publica passa a PROVIDER. O papel só serve à app para mostrar a área
 * de provider: as permissões decidem-se pela posse do anúncio e pela posição
 * em cada reserva.
 */
export async function promoteToProvider(
  prisma: Accounts,
  userId: string,
  publisher: { role: UserRole } | null,
): Promise<void> {
  if (publisher?.role !== UserRole.CLIENT) {
    return;
  }

  await prisma.user.update({
    where: { id: userId },
    data: { role: UserRole.PROVIDER },
  });
}

/**
 * Um provider suspenso por strikes não volta a abrir os anúncios antes de a
 * suspensão acabar. O admin pode fazê-lo por ele.
 */
export async function assertMayReopenListings(
  prisma: Accounts,
  ownerId: string,
  actorRole: UserRole,
  suspendedMessage: string,
): Promise<void> {
  if (actorRole === UserRole.ADMIN) {
    return;
  }

  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { listingsSuspendedUntil: true },
  });

  if (listingsSuspended(owner?.listingsSuspendedUntil)) {
    throw new ForbiddenException(suspendedMessage);
  }
}
