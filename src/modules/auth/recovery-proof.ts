import { User, UserRole } from '@prisma/client';

import { normalizeMzPhone } from '../../shared/phone/mz-phone';
import { normalizeUsername } from './username';

/**
 * A segunda prova que um fornecedor dá para recuperar a conta.
 *
 * Um cliente recupera só com o código por SMS. Numa conta que recebe dinheiro
 * isso não chega: quem clonar o SIM recebe o código e os pagamentos. Pede-se
 * então um dado que não aparece na app de mais ninguém.
 */
export type RecoveryProof = 'PAYOUT_NUMBER' | 'EMAIL' | 'USERNAME';

type Account = Pick<
  User,
  'role' | 'phone' | 'payoutMsisdn' | 'email' | 'username'
>;

/** Qual das provas se pede a esta conta, da mais forte para a mais fraca. */
export function recoveryProofFor(user: Account): RecoveryProof | null {
  if (user.role === UserRole.CLIENT) return null;
  // Igual ao telefone da conta não prova nada: quem tem o SIM já o sabe.
  if (user.payoutMsisdn && user.payoutMsisdn !== user.phone) {
    return 'PAYOUT_NUMBER';
  }
  return user.email ? 'EMAIL' : 'USERNAME';
}

export function recoveryProofMatches(
  user: Account,
  kind: RecoveryProof,
  answer: string,
): boolean {
  switch (kind) {
    case 'PAYOUT_NUMBER':
      return normalizeMzPhone(answer) === user.payoutMsisdn;
    case 'EMAIL':
      return answer.trim().toLowerCase() === user.email?.toLowerCase();
    case 'USERNAME':
      return normalizeUsername(answer) === user.username;
  }
}

/** A pergunta, como aparece a quem recupera. */
export const RECOVERY_PROOF_QUESTION: Record<RecoveryProof, string> = {
  PAYOUT_NUMBER:
    'Esta conta recebe pagamentos. Confirme o número onde os recebe.',
  EMAIL: 'Esta conta recebe pagamentos. Confirme o email da conta.',
  USERNAME:
    'Esta conta recebe pagamentos. Confirme o nome de utilizador da conta.',
};
