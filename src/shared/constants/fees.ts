import { percentOf, roundMoney } from './policy';

/**
 * A comissão da Zuno. Sai da parte do fornecedor: o cliente paga o preço
 * anunciado e nunca vê a comissão, e o fornecedor recebe o resto.
 */
export const PLATFORM_FEE_PERCENT = 10;

export function calculatePlatformFee(amount: number): number {
  return percentOf(amount, PLATFORM_FEE_PERCENT);
}

export function calculateProviderPayout(
  amount: number,
  platformFee: number,
): number {
  return roundMoney(amount - platformFee);
}
