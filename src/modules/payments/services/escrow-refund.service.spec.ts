import {
  DepositStatus,
  LedgerDirection,
  LedgerParty,
  PaymentStatus,
  PayoutKind,
  Prisma,
} from '@prisma/client';

import {
  CancelledPaymentOutcome,
  EscrowRefundService,
} from './escrow-refund.service';
import { LedgerService } from './ledger.service';
import { PayoutsService } from './payouts.service';

const PAYMENT_ID = 'payment-uuid-001';
const CLIENT_ID = 'client-uuid-001';
const ADMIN_ID = 'admin-uuid-001';

const ledgerMock = { record: jest.fn(), recordMany: jest.fn() };
const payoutsMock = { createPending: jest.fn() };
const txMock = { payment: { findUnique: jest.fn(), update: jest.fn() } };
const tx = txMock as unknown as Prisma.TransactionClient;

const CONTEXT = { actorId: ADMIN_ID, reason: 'Reembolso total ao cliente.' };

const makePayment = (overrides: Record<string, unknown> = {}) => ({
  id: PAYMENT_ID,
  status: PaymentStatus.HELD,
  totalCharged: new Prisma.Decimal(5500),
  depositStatus: DepositStatus.NONE,
  clientId: CLIENT_ID,
  ...overrides,
});

describe('EscrowRefundService', () => {
  let service: EscrowRefundService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new EscrowRefundService(
      ledgerMock as unknown as LedgerService,
      payoutsMock as unknown as PayoutsService,
    );
  });

  describe('refundInFull', () => {
    it('takes everything the client paid out of escrow, under the given reason', async () => {
      await service.refundInFull(tx, makePayment(), CONTEXT);

      expect(ledgerMock.record).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        direction: LedgerDirection.OUTFLOW,
        party: LedgerParty.CLIENT,
        amount: 5500,
        reason: 'Reembolso total ao cliente.',
        actorId: ADMIN_ID,
      });
    });

    it('creates the refund payout for the client', async () => {
      await service.refundInFull(tx, makePayment(), CONTEXT);

      expect(payoutsMock.createPending).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        recipientId: CLIENT_ID,
        kind: PayoutKind.CLIENT_REFUND,
        amount: 5500,
      });
    });

    it('closes the payment as refunded, with nothing left for the provider', async () => {
      await service.refundInFull(tx, makePayment(), CONTEXT);

      expect(txMock.payment.update).toHaveBeenCalledWith({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.REFUNDED,
          refundedAt: expect.any(Date) as Date,
          refundAmount: 5500,
          ownerPayout: 0,
        },
      });
    });

    it('marks a held deposit as returned', async () => {
      await service.refundInFull(
        tx,
        makePayment({ depositStatus: DepositStatus.HELD }),
        CONTEXT,
      );

      expect(txMock.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            depositStatus: DepositStatus.RETURNED,
            depositReleasedAt: expect.any(Date) as Date,
          }) as object,
        }),
      );
    });

    it('records the system as actor when nobody asked for the refund', async () => {
      await service.refundInFull(tx, makePayment(), {
        ...CONTEXT,
        actorId: null,
      });

      expect(ledgerMock.record).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({ actorId: null }),
      );
    });
  });

  describe('settleCancelled', () => {
    it('voids a payment whose money never arrived', async () => {
      txMock.payment.findUnique.mockResolvedValue(
        makePayment({ status: PaymentStatus.PENDING }),
      );

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.VOIDED);
      expect(txMock.payment.update).toHaveBeenCalledWith({
        where: { id: PAYMENT_ID },
        data: { status: PaymentStatus.FAILED },
      });
      expect(ledgerMock.record).not.toHaveBeenCalled();
      expect(payoutsMock.createPending).not.toHaveBeenCalled();
    });

    it('refunds in full a payment held in escrow', async () => {
      txMock.payment.findUnique.mockResolvedValue(makePayment());

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.REFUNDED);
      expect(ledgerMock.record).toHaveBeenCalledTimes(1);
      expect(payoutsMock.createPending).toHaveBeenCalledTimes(1);
    });

    it.each([
      PaymentStatus.FAILED,
      PaymentStatus.RELEASED,
      PaymentStatus.REFUNDED,
      PaymentStatus.PARTIALLY_REFUNDED,
    ])('leaves a %s payment alone', async (status) => {
      txMock.payment.findUnique.mockResolvedValue(makePayment({ status }));

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.NOTHING_TO_SETTLE);
      expect(txMock.payment.update).not.toHaveBeenCalled();
      expect(ledgerMock.record).not.toHaveBeenCalled();
    });

    it('has nothing to settle when the payment does not exist', async () => {
      txMock.payment.findUnique.mockResolvedValue(null);

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.NOTHING_TO_SETTLE);
    });
  });

  describe('refundWithRetention', () => {
    // Estadia de 3 noites a 3500 MZN, limpeza 500, caução 2000 e taxa 1100.
    const stayPayment = () => ({
      ...makePayment({
        totalCharged: new Prisma.Decimal(14100),
        depositStatus: DepositStatus.HELD,
      }),
      ownerId: 'owner-uuid-001',
    });
    const LATE = {
      actorId: CLIENT_ID,
      retained: 3150, // 30% das noites
      reason: 'Compensação ao dono por cancelamento tardio do cliente.',
      clientReason: 'Reembolso de cancelamento tardio.',
    };

    it('reparte o que foi cobrado entre cliente, dono e plataforma, sem sobrar nada', async () => {
      const split = await service.refundWithRetention(tx, stayPayment(), LATE);

      expect(split).toEqual({
        clientRefund: 10950,
        providerCompensation: 2835,
        platformCut: 315,
      });
      expect(
        split.clientRefund + split.providerCompensation + split.platformCut,
      ).toBe(14100);
    });

    it('regista as três saídas no ledger e os dois payouts', async () => {
      await service.refundWithRetention(tx, stayPayment(), LATE);

      expect(ledgerMock.recordMany).toHaveBeenCalledWith(tx, [
        expect.objectContaining({ party: LedgerParty.CLIENT, amount: 10950 }),
        expect.objectContaining({ party: LedgerParty.PROVIDER, amount: 2835 }),
        expect.objectContaining({ party: LedgerParty.PLATFORM, amount: 315 }),
      ]);
      expect(payoutsMock.createPending).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        recipientId: CLIENT_ID,
        kind: PayoutKind.CLIENT_REFUND,
        amount: 10950,
      });
      expect(payoutsMock.createPending).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        recipientId: 'owner-uuid-001',
        kind: PayoutKind.PROVIDER_PAYOUT,
        amount: 2835,
      });
    });

    it('fecha o pagamento como parcialmente reembolsado e devolve a caução', async () => {
      await service.refundWithRetention(tx, stayPayment(), LATE);

      expect(txMock.payment.update).toHaveBeenCalledWith({
        where: { id: PAYMENT_ID },
        data: expect.objectContaining({
          status: PaymentStatus.PARTIALLY_REFUNDED,
          refundAmount: 10950,
          ownerPayout: 2835,
          depositStatus: DepositStatus.RETURNED,
        }),
      });
    });

    it('não regista parcelas a zero, que o ledger e os payouts recusam', async () => {
      await service.refundWithRetention(tx, stayPayment(), {
        ...LATE,
        retained: 0.01,
      });

      const entries = ledgerMock.recordMany.mock.calls[0][1] as {
        amount: number;
      }[];
      expect(entries.every((entry) => entry.amount > 0)).toBe(true);
      expect(entries).toHaveLength(2);
    });
  });

  describe('returnHeldDeposit', () => {
    it('devolve ao cliente a caução retida depois de o aluguer ser pago', async () => {
      txMock.payment.findUnique.mockResolvedValue({
        id: PAYMENT_ID,
        status: PaymentStatus.RELEASED,
        depositStatus: DepositStatus.HELD,
        depositAmount: new Prisma.Decimal(2000),
        clientId: CLIENT_ID,
      });

      const returned = await service.returnHeldDeposit(tx, PAYMENT_ID, CONTEXT);

      expect(returned).toBe(true);
      expect(ledgerMock.record).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({ party: LedgerParty.CLIENT, amount: 2000 }),
      );
      expect(payoutsMock.createPending).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        recipientId: CLIENT_ID,
        kind: PayoutKind.DEPOSIT_RETURN,
        amount: 2000,
      });
    });

    it('sem caução retida, não faz nada', async () => {
      txMock.payment.findUnique.mockResolvedValue({
        id: PAYMENT_ID,
        status: PaymentStatus.RELEASED,
        depositStatus: DepositStatus.NONE,
        depositAmount: new Prisma.Decimal(0),
        clientId: CLIENT_ID,
      });

      const returned = await service.returnHeldDeposit(tx, PAYMENT_ID, CONTEXT);

      expect(returned).toBe(false);
      expect(ledgerMock.record).not.toHaveBeenCalled();
      expect(txMock.payment.update).not.toHaveBeenCalled();
    });
  });
});
