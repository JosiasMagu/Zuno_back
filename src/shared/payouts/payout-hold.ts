import { Prisma } from '@prisma/client';

import { ApiErrors } from '../../common/exceptions/api.exception';
import { ErrorCode } from '../../common/exceptions/error-codes';
import { BUSINESS_UTC_OFFSET_HOURS } from '../constants/policy';

/**
 * Depois de um fornecedor recuperar a conta, os pagamentos para ele esperam
 * umas horas. Se quem entrou não foi o dono, este é o tempo que ele tem para
 * avisar antes de o dinheiro sair. Nada se perde: sai quando o prazo acabar.
 */
type HeldAccount = { payoutsHeldUntil: Date | null };

export function payoutsHeld(
  account: HeldAccount,
  now: Date = new Date(),
): boolean {
  return !!account.payoutsHeldUntil && account.payoutsHeldUntil > now;
}

/** A mesma regra, para uma consulta. */
export function withoutPayoutHold(
  now: Date = new Date(),
): Prisma.UserWhereInput {
  return {
    OR: [{ payoutsHeldUntil: null }, { payoutsHeldUntil: { lte: now } }],
  };
}

export function assertPayoutsNotHeld(account: HeldAccount, what: string): void {
  if (!payoutsHeld(account)) return;

  const until = new Date(
    account.payoutsHeldUntil!.getTime() + BUSINESS_UTC_OFFSET_HOURS * 3_600_000,
  );
  const day = `${String(until.getUTCDate()).padStart(2, '0')}/${String(until.getUTCMonth() + 1).padStart(2, '0')}`;
  const hour = `${String(until.getUTCHours()).padStart(2, '0')}:${String(until.getUTCMinutes()).padStart(2, '0')}`;

  throw ApiErrors.forbidden(
    ErrorCode.PAYOUTS_ON_HOLD,
    `A palavra-passe desta conta foi recuperada há pouco tempo. Por segurança, ${what} só a partir de ${day} às ${hour}.`,
  );
}
