import {
  DepositStatus,
  LedgerDirection,
  LedgerParty,
  PaymentStatus,
  PayoutKind,
  Prisma,
} from '@prisma/client';

import { SYSTEM_ACTOR_ID } from '../../../shared/audit/audit.service';
import { CancelledPaymentOutcome, EscrowService } from './escrow.service';
import { LedgerEntryInput, LedgerService } from './ledger.service';
import { CreatePayoutInput, PayoutsService } from './payouts.service';

const PAYMENT_ID = 'payment-uuid-001';
const CLIENT_ID = 'client-uuid-001';
const OWNER_ID = 'owner-uuid-001';
const ADMIN_ID = 'admin-uuid-001';

const ledgerMock = { record: jest.fn() };
const payoutsMock = { createPending: jest.fn() };
const txMock = {
  payment: {
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
};
const tx = txMock as unknown as Prisma.TransactionClient;

const CONTEXT = { actorId: ADMIN_ID, reason: 'Reembolso total ao cliente.' };

const SPLIT_REASONS = {
  client: 'Parte do cliente.',
  provider: 'Parte do provider.',
  platform: 'Parte da plataforma.',
};
const SPLIT = { actorId: ADMIN_ID, reasons: SPLIT_REASONS };

// Aluguer de 2200 com 500 de caução: o provider recebe 1800 e a plataforma
// fica com 400.
const makePayment = (overrides: Record<string, unknown> = {}) => ({
  id: PAYMENT_ID,
  status: PaymentStatus.HELD,
  totalCharged: new Prisma.Decimal(2700),
  depositAmount: new Prisma.Decimal(500),
  ownerPayout: new Prisma.Decimal(1800),
  depositStatus: DepositStatus.NONE,
  clientId: CLIENT_ID,
  ownerId: OWNER_ID,
  ...overrides,
});

/** As linhas escritas no ledger, pela ordem, no formato "SENTIDO:PARTE:valor". */
const ledgerLines = () =>
  ledgerMock.record.mock.calls.map(
    ([, entry]: [unknown, LedgerEntryInput]) =>
      `${entry.direction}:${entry.party}:${entry.amount}`,
  );

/** Os payouts criados, pela ordem, no formato "TIPO:destinatário:valor". */
const payoutsCreated = () =>
  payoutsMock.createPending.mock.calls.map(
    ([, payout]: [unknown, CreatePayoutInput]) =>
      `${payout.kind}:${payout.recipientId}:${payout.amount}`,
  );

/** O que a transição escreveu no pagamento. */
const paymentUpdate = () =>
  (
    txMock.payment.update.mock.calls as [
      { where: unknown; data: Record<string, unknown> },
    ][]
  )[0][0];

describe('EscrowService', () => {
  let service: EscrowService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new EscrowService(
      ledgerMock as unknown as LedgerService,
      payoutsMock as unknown as PayoutsService,
    );
  });

  describe('hold', () => {
    const RECEIPT = {
      amount: 2700,
      confirmedBy: ADMIN_ID,
      providerReference: 'CHK7H3ABCD',
      payerMsisdn: '+258840000002',
    };

    it('records the money coming in and holds the payment with its deposit', async () => {
      await service.hold(tx, makePayment(), RECEIPT);

      expect(ledgerMock.record).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        direction: LedgerDirection.INFLOW,
        party: LedgerParty.CLIENT,
        amount: 2700,
        reason: 'Pagamento confirmado e retido no escrow.',
        actorId: ADMIN_ID,
      });
      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.HELD,
          heldAt: expect.any(Date) as Date,
          heldById: ADMIN_ID,
          mpesaReference: 'CHK7H3ABCD',
          payerMsisdn: '+258840000002',
          receivedAmount: 2700,
          depositStatus: DepositStatus.HELD,
        },
      });
      expect(payoutsMock.createPending).not.toHaveBeenCalled();
    });

    it('holds no deposit for a payment that has none', async () => {
      await service.hold(
        tx,
        makePayment({ depositAmount: new Prisma.Decimal(0) }),
        RECEIPT,
      );

      expect(paymentUpdate().data.depositStatus).toBe(DepositStatus.NONE);
    });

    it('records no person as actor when the provider confirmed the money', async () => {
      await service.hold(tx, makePayment(), {
        ...RECEIPT,
        confirmedBy: SYSTEM_ACTOR_ID,
      });

      expect(ledgerMock.record).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          actorId: null,
          reason: 'Pagamento confirmado pelo fornecedor e retido no escrow.',
        }),
      );
      expect(paymentUpdate().data.heldById).toBe(SYSTEM_ACTOR_ID);
    });
  });

  describe('voidHold', () => {
    const VOID = { actorId: ADMIN_ID, reason: 'Estorno: referência errada.' };

    it('reverses the inflow and wipes the confirmation off the payment', async () => {
      await service.voidHold(tx, makePayment(), VOID);

      expect(ledgerMock.record).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        direction: LedgerDirection.OUTFLOW,
        party: LedgerParty.REVERSAL,
        amount: 2700,
        reason: 'Estorno: referência errada.',
        actorId: ADMIN_ID,
      });
      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.PENDING,
          heldAt: null,
          heldById: null,
          mpesaReference: null,
          payerMsisdn: null,
          receivedAmount: null,
        },
      });
      expect(payoutsMock.createPending).not.toHaveBeenCalled();
    });

    it('takes a held deposit back to none', async () => {
      await service.voidHold(
        tx,
        makePayment({ depositStatus: DepositStatus.HELD }),
        VOID,
      );

      expect(paymentUpdate().data.depositStatus).toBe(DepositStatus.NONE);
    });
  });

  describe('failUnpaid', () => {
    it.each([
      [{ id: PAYMENT_ID }],
      [{ bookingId: 'booking-uuid-001' }],
      [{ serviceBookingId: 'service-booking-uuid-001' }],
    ])('fails only the payment still waiting for money (%o)', async (which) => {
      await service.failUnpaid(tx, which);

      expect(txMock.payment.updateMany).toHaveBeenCalledWith({
        where: { ...which, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED },
      });
      expect(ledgerMock.record).not.toHaveBeenCalled();
    });
  });

  describe('release', () => {
    it('pays the provider, keeps the platform share and leaves the deposit held', async () => {
      await service.release(tx, makePayment(), SPLIT);

      expect(ledgerLines()).toEqual([
        'OUTFLOW:PROVIDER:1800',
        'OUTFLOW:PLATFORM:400',
      ]);
      expect(payoutsCreated()).toEqual([`PROVIDER_PAYOUT:${OWNER_ID}:1800`]);
      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.RELEASED,
          releasedAt: expect.any(Date) as Date,
        },
      });
    });

    it('writes each share under its own reason', async () => {
      await service.release(tx, makePayment(), SPLIT);

      expect(ledgerMock.record).toHaveBeenNthCalledWith(
        1,
        tx,
        expect.objectContaining({
          reason: 'Parte do provider.',
          actorId: ADMIN_ID,
        }),
      );
      expect(ledgerMock.record).toHaveBeenNthCalledWith(
        2,
        tx,
        expect.objectContaining({ reason: 'Parte da plataforma.' }),
      );
    });

    it('writes no platform line when no fee is left', async () => {
      await service.release(
        tx,
        makePayment({ totalCharged: new Prisma.Decimal(2300) }),
        SPLIT,
      );

      expect(ledgerLines()).toEqual(['OUTFLOW:PROVIDER:1800']);
    });
  });

  describe('refundInFull', () => {
    it('takes everything the client paid out of escrow, under the given reason', async () => {
      await service.refundInFull(tx, makePayment(), CONTEXT);

      expect(ledgerMock.record).toHaveBeenCalledWith(tx, {
        paymentId: PAYMENT_ID,
        direction: LedgerDirection.OUTFLOW,
        party: LedgerParty.CLIENT,
        amount: 2700,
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
        amount: 2700,
      });
    });

    it('closes the payment as refunded, with nothing left for the provider', async () => {
      await service.refundInFull(tx, makePayment(), CONTEXT);

      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.REFUNDED,
          refundedAt: expect.any(Date) as Date,
          refundAmount: 2700,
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

      expect(paymentUpdate().data).toMatchObject({
        depositStatus: DepositStatus.RETURNED,
        depositReleasedAt: expect.any(Date) as Date,
      });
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

  describe('refundWithRetention', () => {
    const SHARES = { toClient: 1300, toProvider: 270, toPlatform: 30 };

    it('shares the rental three ways and returns the held deposit with the refund', async () => {
      await service.refundWithRetention(
        tx,
        makePayment({ depositStatus: DepositStatus.HELD }),
        SHARES,
        SPLIT,
      );

      expect(ledgerLines()).toEqual([
        'OUTFLOW:CLIENT:1300',
        'OUTFLOW:PROVIDER:270',
        'OUTFLOW:PLATFORM:30',
      ]);
      expect(payoutsCreated()).toEqual([
        `CLIENT_REFUND:${CLIENT_ID}:1300`,
        `PROVIDER_PAYOUT:${OWNER_ID}:270`,
      ]);
      // Sem releasedAt: a entrega não aconteceu.
      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.PARTIALLY_REFUNDED,
          refundedAt: expect.any(Date) as Date,
          refundAmount: 1300,
          ownerPayout: 270,
          depositStatus: DepositStatus.RETURNED,
          depositReleasedAt: expect.any(Date) as Date,
        },
      });
    });
  });

  describe('splitRental', () => {
    it('shares the rental three ways, marks it released and leaves the deposit alone', async () => {
      await service.splitRental(
        tx,
        makePayment({ depositStatus: DepositStatus.HELD }),
        { toClient: 750, toProvider: 600, toPlatform: 300 },
        SPLIT,
      );

      expect(ledgerLines()).toEqual([
        'OUTFLOW:CLIENT:750',
        'OUTFLOW:PROVIDER:600',
        'OUTFLOW:PLATFORM:300',
      ]);
      expect(payoutsCreated()).toEqual([
        `CLIENT_REFUND:${CLIENT_ID}:750`,
        `PROVIDER_PAYOUT:${OWNER_ID}:600`,
      ]);
      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          status: PaymentStatus.PARTIALLY_REFUNDED,
          refundedAt: expect.any(Date) as Date,
          releasedAt: expect.any(Date) as Date,
          refundAmount: 750,
          ownerPayout: 600,
        },
      });
    });

    it('leaves no line and no payout for a share of zero', async () => {
      await service.splitRental(
        tx,
        makePayment(),
        { toClient: 2200, toProvider: 0, toPlatform: 0 },
        SPLIT,
      );

      expect(ledgerLines()).toEqual(['OUTFLOW:CLIENT:2200']);
      expect(payoutsCreated()).toEqual([`CLIENT_REFUND:${CLIENT_ID}:2200`]);
    });
  });

  describe('settleCancelled', () => {
    it('voids a payment whose money never arrived', async () => {
      txMock.payment.findUnique.mockResolvedValue(
        makePayment({ status: PaymentStatus.PENDING }),
      );

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.VOIDED);
      expect(txMock.payment.updateMany).toHaveBeenCalledWith({
        where: { id: PAYMENT_ID, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED },
      });
      expect(ledgerMock.record).not.toHaveBeenCalled();
      expect(payoutsMock.createPending).not.toHaveBeenCalled();
    });

    it('refunds in full a payment held in escrow', async () => {
      txMock.payment.findUnique.mockResolvedValue(makePayment());

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.REFUNDED);
      expect(ledgerLines()).toEqual(['OUTFLOW:CLIENT:2700']);
      expect(payoutsCreated()).toEqual([`CLIENT_REFUND:${CLIENT_ID}:2700`]);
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
      expect(txMock.payment.updateMany).not.toHaveBeenCalled();
      expect(ledgerMock.record).not.toHaveBeenCalled();
    });

    it('has nothing to settle when the payment does not exist', async () => {
      txMock.payment.findUnique.mockResolvedValue(null);

      const outcome = await service.settleCancelled(tx, PAYMENT_ID, CONTEXT);

      expect(outcome).toBe(CancelledPaymentOutcome.NOTHING_TO_SETTLE);
    });
  });

  describe('the deposit', () => {
    it('goes back to the client and closes as returned', async () => {
      await service.returnDeposit(tx, makePayment(), CONTEXT);

      expect(ledgerLines()).toEqual(['OUTFLOW:CLIENT:500']);
      expect(payoutsCreated()).toEqual([`DEPOSIT_RETURN:${CLIENT_ID}:500`]);
      expect(paymentUpdate()).toEqual({
        where: { id: PAYMENT_ID },
        data: {
          depositStatus: DepositStatus.RETURNED,
          depositReleasedAt: expect.any(Date) as Date,
        },
      });
    });

    it('goes to the provider and closes as claimed', async () => {
      await service.awardDeposit(tx, makePayment(), CONTEXT);

      expect(ledgerLines()).toEqual(['OUTFLOW:PROVIDER:500']);
      expect(payoutsCreated()).toEqual([`DEPOSIT_CLAIM:${OWNER_ID}:500`]);
      expect(paymentUpdate().data.depositStatus).toBe(DepositStatus.CLAIMED);
    });

    it('is shared between the two and closes as split', async () => {
      await service.splitDeposit(
        tx,
        makePayment(),
        { toClient: 200, toProvider: 300 },
        SPLIT,
      );

      expect(ledgerLines()).toEqual([
        'OUTFLOW:CLIENT:200',
        'OUTFLOW:PROVIDER:300',
      ]);
      expect(payoutsCreated()).toEqual([
        `DEPOSIT_RETURN:${CLIENT_ID}:200`,
        `DEPOSIT_CLAIM:${OWNER_ID}:300`,
      ]);
      expect(paymentUpdate().data.depositStatus).toBe(DepositStatus.SPLIT);
    });

    it('pays only the side that gets a part', async () => {
      await service.splitDeposit(
        tx,
        makePayment(),
        { toClient: 0, toProvider: 500 },
        SPLIT,
      );

      expect(ledgerLines()).toEqual(['OUTFLOW:PROVIDER:500']);
      expect(payoutsCreated()).toEqual([`DEPOSIT_CLAIM:${OWNER_ID}:500`]);
    });
  });

  // A base recusa um payout que chegue antes da linha do ledger que o cobre.
  it('writes each ledger line before the payout it backs', async () => {
    await service.refundWithRetention(
      tx,
      makePayment(),
      { toClient: 1300, toProvider: 270, toPlatform: 30 },
      SPLIT,
    );

    const [clientLine, providerLine] =
      ledgerMock.record.mock.invocationCallOrder;
    const [clientPayout, providerPayout] =
      payoutsMock.createPending.mock.invocationCallOrder;

    expect(clientLine).toBeLessThan(clientPayout);
    expect(clientPayout).toBeLessThan(providerLine);
    expect(providerLine).toBeLessThan(providerPayout);
  });
});
