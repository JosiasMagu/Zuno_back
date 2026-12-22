import {
  BookingStatus,
  PaymentStatus,
  Prisma,
  ServiceBookingStatus,
} from '@prisma/client';

import {
  percentOf,
  roundMoney,
  WELCOME_DISCOUNT_MAX,
  WELCOME_DISCOUNT_PERCENT,
} from '../constants/policy';

/** A promoção está ligada, a menos que WELCOME_OFFER_ENABLED seja "false". */
export function welcomeOfferEnabled(): boolean {
  return process.env.WELCOME_OFFER_ENABLED !== 'false';
}

/** O desconto de boas-vindas sobre um aluguer, um serviço ou uma estadia. */
export function welcomeDiscount(amount: number): number {
  return Math.min(
    percentOf(amount, WELCOME_DISCOUNT_PERCENT),
    WELCOME_DISCOUNT_MAX,
  );
}

/**
 * Se o cliente ainda tem o desconto por usar: nunca pagou nada que tenha
 * ficado de pé (um reembolso total não conta) e nenhuma reserva sua em
 * aberto já o leva. Sem esta segunda regra, quem fizesse cinco reservas antes
 * de pagar a primeira levava o desconto cinco vezes.
 */
export async function hasWelcomeOffer(
  db: Prisma.TransactionClient,
  clientId: string,
): Promise<boolean> {
  if (!welcomeOfferEnabled()) return false;

  const paid = await db.payment.count({
    where: {
      clientId,
      heldAt: { not: null },
      status: { not: PaymentStatus.REFUNDED },
      // A taxa de uma visita não é uma reserva: não gasta o desconto.
      visitId: null,
    },
  });
  if (paid > 0) return false;

  const discounted = { clientId, discountAmount: { gt: 0 } };
  const closed = [BookingStatus.CANCELLED, BookingStatus.EXPIRED];

  const bookings = await db.booking.count({
    where: { ...discounted, status: { notIn: closed } },
  });
  if (bookings > 0) return false;

  const stays = await db.stay.count({
    where: { ...discounted, status: { notIn: closed } },
  });
  if (stays > 0) return false;

  const services = await db.serviceBooking.count({
    where: {
      ...discounted,
      status: {
        notIn: [ServiceBookingStatus.CANCELLED, ServiceBookingStatus.EXPIRED],
      },
    },
  });

  return services === 0;
}

/**
 * Desconta as boas-vindas ao total, se o cliente ainda as tiver. Corre dentro
 * da transacção que cria a reserva. O desconto é da Zuno: sai da comissão, e
 * o fornecedor recebe o mesmo.
 */
export async function applyWelcomeOffer(
  tx: Prisma.TransactionClient,
  clientId: string,
  price: {
    /** O que paga comissão: aluguer, noites e limpeza, ou serviço. */
    amount: number;
    /** O total antes do desconto, com o depósito. */
    totalAmount: number;
  },
): Promise<{ discountAmount: number; totalAmount: number }> {
  const discountAmount = (await hasWelcomeOffer(tx, clientId))
    ? welcomeDiscount(price.amount)
    : 0;

  return {
    discountAmount,
    totalAmount: roundMoney(price.totalAmount - discountAmount),
  };
}
