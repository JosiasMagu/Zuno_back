import { Prisma } from '@prisma/client';

import { PLATFORM_FEE_PERCENT } from '../constants/fees';
import { WELCOME_DISCOUNT_PERCENT } from '../constants/policy';
import {
  applyWelcomeOffer,
  hasWelcomeOffer,
  welcomeDiscount,
} from './welcome-offer';

const counts = (
  values: Partial<
    Record<'payment' | 'booking' | 'stay' | 'serviceBooking', number>
  > = {},
) => {
  const model = (n = 0) => ({ count: jest.fn().mockResolvedValue(n) });
  return {
    payment: model(values.payment),
    booking: model(values.booking),
    stay: model(values.stay),
    serviceBooking: model(values.serviceBooking),
  } as unknown as Prisma.TransactionClient;
};

describe('desconto de boas-vindas', () => {
  afterEach(() => {
    delete process.env.WELCOME_OFFER_ENABLED;
  });

  it.each([
    [1000, 50],
    [4500, 225],
    [10_000, 500],
    [250_000, 500],
    [1.15, 0.06],
  ])('sobre %p dá %p: 5%%, até 500', (amount, discount) => {
    expect(welcomeDiscount(amount)).toBe(discount);
  });

  it('cabe sempre na comissão da Zuno, que é quem o paga', () => {
    expect(WELCOME_DISCOUNT_PERCENT).toBeLessThan(PLATFORM_FEE_PERCENT);
  });

  it('tem-no quem nunca pagou nada', async () => {
    expect(await hasWelcomeOffer(counts(), 'client')).toBe(true);
  });

  it.each(['payment', 'booking', 'stay', 'serviceBooking'] as const)(
    'não o tem quem já o usou ou o leva noutra reserva (%s)',
    async (model) => {
      expect(await hasWelcomeOffer(counts({ [model]: 1 }), 'client')).toBe(
        false,
      );
    },
  );

  it('ninguém o tem com a promoção desligada', async () => {
    process.env.WELCOME_OFFER_ENABLED = 'false';

    expect(await hasWelcomeOffer(counts(), 'client')).toBe(false);
  });

  it('desconta ao aluguer e deixa o depósito por inteiro', async () => {
    const price = { amount: 4500, totalAmount: 9500 };

    expect(await applyWelcomeOffer(counts(), 'client', price)).toEqual({
      discountAmount: 225,
      totalAmount: 9275,
    });
    expect(
      await applyWelcomeOffer(counts({ payment: 1 }), 'client', price),
    ).toEqual({ discountAmount: 0, totalAmount: 9500 });
  });
});
