import { Injectable } from '@nestjs/common';
import {
  DepositStatus,
  LedgerDirection,
  LedgerParty,
  PaymentStatus,
  PayoutKind,
  Prisma,
} from '@prisma/client';

import { SYSTEM_ACTOR_ID } from '../../../shared/audit/audit.service';
import { roundMoney } from '../../../shared/constants/policy';
import { LedgerService } from './ledger.service';
import { PayoutsService } from './payouts.service';

type Tx = Prisma.TransactionClient;

/** Quem decide o movimento e o motivo que fica escrito no ledger. */
export interface EscrowContext {
  /** Null quando é o sistema a agir. */
  actorId: string | null;
  reason: string;
}

/** O motivo de cada parcela de uma repartição, tal como fica no ledger. */
export interface ShareReasons {
  client: string;
  provider: string;
  platform: string;
}

/** Quem decide uma repartição e o motivo de cada parcela. */
export interface SplitContext<Party extends keyof ShareReasons> {
  actorId: string | null;
  reasons: Pick<ShareReasons, Party>;
}

/** Como se reparte o rental entre o cliente, o provider e a plataforma. */
export interface RentalShares {
  toClient: number;
  toProvider: number;
  toPlatform: number;
}

/** O que a confirmação de uma entrada traz. */
export interface HoldReceipt {
  amount: number;
  /** Um admin, ou 'system' quando foi o fornecedor a confirmar. */
  confirmedBy: string;
  providerReference: string;
  payerMsisdn: string | null;
}

/** O que é preciso saber de um pagamento retido para o devolver por inteiro. */
export interface RefundablePayment {
  id: string;
  totalCharged: Prisma.Decimal;
  depositStatus: DepositStatus;
  clientId: string;
}

/** O que é preciso saber de um pagamento retido para o libertar ao provider. */
export interface ReleasablePayment {
  id: string;
  ownerId: string;
  totalCharged: Prisma.Decimal;
  depositAmount: Prisma.Decimal | null;
  ownerPayout: Prisma.Decimal | null;
}

/** Como se identifica o pagamento por pagar de uma reserva. */
export type UnpaidPayment =
  | { id: string }
  | { bookingId: string }
  | { serviceBookingId: string };

/** O que aconteceu ao pagamento de uma reserva que foi cancelada. */
export enum CancelledPaymentOutcome {
  /** Não havia pagamento por fechar. */
  NOTHING_TO_SETTLE = 'NOTHING_TO_SETTLE',
  /** O dinheiro não chegou a entrar e o pagamento ficou FAILED. */
  VOIDED = 'VOIDED',
  /** O dinheiro estava no escrow e voltou todo ao cliente. */
  REFUNDED = 'REFUNDED',
  /** O cliente cancelou um aluguer tarde e parte do valor ficou com o provider. */
  REFUNDED_WITH_RETENTION = 'REFUNDED_WITH_RETENTION',
}

type ClientPayout =
  | typeof PayoutKind.CLIENT_REFUND
  | typeof PayoutKind.DEPOSIT_RETURN;
type ProviderPayout =
  | typeof PayoutKind.PROVIDER_PAYOUT
  | typeof PayoutKind.DEPOSIT_CLAIM;

/**
 * O cofre. É o único sítio que escreve no ledger, cria payouts e muda o
 * estado de um pagamento ou da sua caução, para as três coisas andarem
 * sempre juntas. Os outros serviços decidem quem pode e quanto cabe a cada
 * parte, e pedem aqui a transição.
 *
 * Tudo corre dentro da transacção de quem chama, que já releu o pagamento e
 * confirmou o estado de partida. A base tem a última palavra: recusa uma
 * transição ilegal, uma saída acima do saldo e um payout sem linha no ledger.
 */
@Injectable()
export class EscrowService {
  constructor(
    private readonly ledger: LedgerService,
    private readonly payouts: PayoutsService,
  ) {}

  // ─── Entrada ───────────────────────────────────────────────────────────────

  /** O dinheiro entrou: fica todo retido, e a caução, quando existe, também. */
  async hold(
    tx: Tx,
    payment: { id: string; depositAmount: Prisma.Decimal },
    receipt: HoldReceipt,
  ): Promise<void> {
    const bySystem = receipt.confirmedBy === SYSTEM_ACTOR_ID;

    await this.ledger.record(tx, {
      paymentId: payment.id,
      direction: LedgerDirection.INFLOW,
      party: LedgerParty.CLIENT,
      amount: receipt.amount,
      reason: bySystem
        ? 'Pagamento confirmado pelo fornecedor e retido no escrow.'
        : 'Pagamento confirmado e retido no escrow.',
      actorId: bySystem ? null : receipt.confirmedBy,
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.HELD,
        heldAt: new Date(),
        heldById: receipt.confirmedBy,
        mpesaReference: receipt.providerReference,
        payerMsisdn: receipt.payerMsisdn,
        receivedAmount: receipt.amount,
        depositStatus:
          Number(payment.depositAmount) > 0
            ? DepositStatus.HELD
            : DepositStatus.NONE,
      },
    });
  }

  /**
   * A entrada foi confirmada por engano. O ledger só cresce, por isso a
   * entrada fica e junta-se-lhe um estorno do mesmo valor. O pagamento volta
   * a esperar pelo dinheiro com os campos da confirmação limpos, que é a
   * condição com que a base aceita este passo atrás.
   */
  async voidHold(
    tx: Tx,
    payment: {
      id: string;
      totalCharged: Prisma.Decimal;
      depositStatus: DepositStatus;
    },
    context: EscrowContext,
  ): Promise<void> {
    await this.ledger.record(tx, {
      paymentId: payment.id,
      direction: LedgerDirection.OUTFLOW,
      party: LedgerParty.REVERSAL,
      amount: Number(payment.totalCharged),
      reason: context.reason,
      actorId: context.actorId,
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PENDING,
        heldAt: null,
        heldById: null,
        mpesaReference: null,
        payerMsisdn: null,
        receivedAmount: null,
        ...(payment.depositStatus === DepositStatus.HELD
          ? { depositStatus: DepositStatus.NONE }
          : {}),
      },
    });
  }

  /**
   * O dinheiro nunca entrou: o pagamento fica FAILED. Nada se moveu, por
   * isso não há linha no ledger. Um pagamento que entretanto recebeu o
   * dinheiro não é apanhado.
   */
  async failUnpaid(tx: Tx, payment: UnpaidPayment): Promise<void> {
    await tx.payment.updateMany({
      where: { ...payment, status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.FAILED },
    });
  }

  // ─── Saída do rental ───────────────────────────────────────────────────────

  /**
   * A entrega ficou confirmada, ou a disputa deu razão ao provider: ele
   * recebe o rental menos a taxa e a plataforma fica com o resto. A caução,
   * quando existe, continua retida até o equipamento voltar.
   */
  async release(
    tx: Tx,
    payment: ReleasablePayment,
    by: SplitContext<'provider' | 'platform'>,
  ): Promise<void> {
    const toProvider = roundMoney(Number(payment.ownerPayout ?? 0));
    const deposit = roundMoney(Number(payment.depositAmount ?? 0));
    const toPlatform = roundMoney(
      Number(payment.totalCharged) - deposit - toProvider,
    );

    await this.payProvider(
      tx,
      payment,
      PayoutKind.PROVIDER_PAYOUT,
      toProvider,
      { actorId: by.actorId, reason: by.reasons.provider },
    );
    await this.keepForPlatform(tx, payment.id, toPlatform, {
      actorId: by.actorId,
      reason: by.reasons.platform,
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.RELEASED, releasedAt: new Date() },
    });
  }

  /**
   * Tudo o que o cliente pagou volta para ele, taxa e caução incluídas, e o
   * pagamento fecha como REFUNDED.
   */
  async refundInFull(
    tx: Tx,
    payment: RefundablePayment,
    context: EscrowContext,
  ): Promise<void> {
    const totalCharged = Number(payment.totalCharged);

    await this.payClient(
      tx,
      payment,
      PayoutKind.CLIENT_REFUND,
      totalCharged,
      context,
    );

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.REFUNDED,
        refundedAt: new Date(),
        refundAmount: totalCharged,
        ownerPayout: 0,
        ...this.depositReturnedIfHeld(payment.depositStatus),
      },
    });
  }

  /**
   * O cliente cancelou tarde: parte do rental compensa o provider, a
   * plataforma cobra a taxa sobre essa parte e o resto volta ao cliente,
   * caução incluída. A entrega não aconteceu, por isso o pagamento não fica
   * dado como libertado.
   */
  async refundWithRetention(
    tx: Tx,
    payment: {
      id: string;
      clientId: string;
      ownerId: string;
      depositStatus: DepositStatus;
    },
    shares: RentalShares,
    by: SplitContext<keyof ShareReasons>,
  ): Promise<void> {
    await this.shareRental(tx, payment, shares, by);

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PARTIALLY_REFUNDED,
        refundedAt: new Date(),
        refundAmount: shares.toClient,
        ownerPayout: shares.toProvider,
        ...this.depositReturnedIfHeld(payment.depositStatus),
      },
    });
  }

  /**
   * Disputa de pagamento resolvida a meio: o rental reparte-se entre os
   * três. A entrega aconteceu, por isso a caução continua retida até o
   * equipamento voltar.
   */
  async splitRental(
    tx: Tx,
    payment: { id: string; clientId: string; ownerId: string },
    shares: RentalShares,
    by: SplitContext<keyof ShareReasons>,
  ): Promise<void> {
    await this.shareRental(tx, payment, shares, by);

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PARTIALLY_REFUNDED,
        refundedAt: new Date(),
        releasedAt: new Date(),
        refundAmount: shares.toClient,
        ownerPayout: shares.toProvider,
      },
    });
  }

  /**
   * Fecha o pagamento de uma reserva cancelada sem penalização para ninguém.
   * O pagamento que ainda não entrou fica FAILED, e o que está retido volta
   * todo ao cliente. Relê o estado dentro da transacção.
   */
  async settleCancelled(
    tx: Tx,
    paymentId: string,
    context: EscrowContext,
  ): Promise<CancelledPaymentOutcome> {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        status: true,
        totalCharged: true,
        depositStatus: true,
        clientId: true,
      },
    });

    if (payment?.status === PaymentStatus.PENDING) {
      await this.failUnpaid(tx, { id: payment.id });
      return CancelledPaymentOutcome.VOIDED;
    }

    if (payment?.status !== PaymentStatus.HELD) {
      return CancelledPaymentOutcome.NOTHING_TO_SETTLE;
    }

    await this.refundInFull(tx, payment, context);
    return CancelledPaymentOutcome.REFUNDED;
  }

  // ─── Caução ────────────────────────────────────────────────────────────────

  /** O equipamento voltou em condições: a caução volta ao cliente. */
  async returnDeposit(
    tx: Tx,
    payment: { id: string; clientId: string; depositAmount: Prisma.Decimal },
    context: EscrowContext,
  ): Promise<void> {
    await this.payClient(
      tx,
      payment,
      PayoutKind.DEPOSIT_RETURN,
      roundMoney(Number(payment.depositAmount)),
      context,
    );
    await this.closeDeposit(tx, payment.id, DepositStatus.RETURNED);
  }

  /** O dano ficou provado: a caução fica com o provider. */
  async awardDeposit(
    tx: Tx,
    payment: { id: string; ownerId: string; depositAmount: Prisma.Decimal },
    context: EscrowContext,
  ): Promise<void> {
    await this.payProvider(
      tx,
      payment,
      PayoutKind.DEPOSIT_CLAIM,
      roundMoney(Number(payment.depositAmount)),
      context,
    );
    await this.closeDeposit(tx, payment.id, DepositStatus.CLAIMED);
  }

  /** Disputa da caução resolvida a meio: reparte-se entre os dois. */
  async splitDeposit(
    tx: Tx,
    payment: { id: string; clientId: string; ownerId: string },
    parts: { toClient: number; toProvider: number },
    by: SplitContext<'client' | 'provider'>,
  ): Promise<void> {
    if (parts.toClient > 0) {
      await this.payClient(
        tx,
        payment,
        PayoutKind.DEPOSIT_RETURN,
        parts.toClient,
        { actorId: by.actorId, reason: by.reasons.client },
      );
    }
    if (parts.toProvider > 0) {
      await this.payProvider(
        tx,
        payment,
        PayoutKind.DEPOSIT_CLAIM,
        parts.toProvider,
        { actorId: by.actorId, reason: by.reasons.provider },
      );
    }
    await this.closeDeposit(tx, payment.id, DepositStatus.SPLIT);
  }

  // ─── O movimento ───────────────────────────────────────────────────────────

  /**
   * A parte do cliente sai sempre. As do provider e da plataforma podem ser
   * zero, e nesse caso não deixam linha.
   */
  private async shareRental(
    tx: Tx,
    payment: { id: string; clientId: string; ownerId: string },
    shares: RentalShares,
    by: SplitContext<keyof ShareReasons>,
  ): Promise<void> {
    const { actorId, reasons } = by;

    await this.payClient(
      tx,
      payment,
      PayoutKind.CLIENT_REFUND,
      shares.toClient,
      { actorId, reason: reasons.client },
    );
    if (shares.toProvider > 0) {
      await this.payProvider(
        tx,
        payment,
        PayoutKind.PROVIDER_PAYOUT,
        shares.toProvider,
        { actorId, reason: reasons.provider },
      );
    }
    await this.keepForPlatform(tx, payment.id, shares.toPlatform, {
      actorId,
      reason: reasons.platform,
    });
  }

  private payClient(
    tx: Tx,
    payment: { id: string; clientId: string },
    kind: ClientPayout,
    amount: number,
    context: EscrowContext,
  ): Promise<void> {
    return this.payOut(
      tx,
      payment.id,
      { party: LedgerParty.CLIENT, recipientId: payment.clientId, kind },
      amount,
      context,
    );
  }

  private payProvider(
    tx: Tx,
    payment: { id: string; ownerId: string },
    kind: ProviderPayout,
    amount: number,
    context: EscrowContext,
  ): Promise<void> {
    return this.payOut(
      tx,
      payment.id,
      { party: LedgerParty.PROVIDER, recipientId: payment.ownerId, kind },
      amount,
      context,
    );
  }

  /**
   * Dinheiro que sai da conta para uma das partes: a linha no ledger e, a
   * seguir, o payout que a paga. A ordem é a que a base exige.
   */
  private async payOut(
    tx: Tx,
    paymentId: string,
    to: { party: LedgerParty; recipientId: string; kind: PayoutKind },
    amount: number,
    context: EscrowContext,
  ): Promise<void> {
    await this.ledger.record(tx, {
      paymentId,
      direction: LedgerDirection.OUTFLOW,
      party: to.party,
      amount,
      reason: context.reason,
      actorId: context.actorId,
    });

    await this.payouts.createPending(tx, {
      paymentId,
      recipientId: to.recipientId,
      kind: to.kind,
      amount,
    });
  }

  /**
   * A parte da plataforma fica na conta, por isso só tem linha no ledger.
   * Sem taxa não há linha.
   */
  private async keepForPlatform(
    tx: Tx,
    paymentId: string,
    amount: number,
    context: EscrowContext,
  ): Promise<void> {
    if (amount <= 0) {
      return;
    }

    await this.ledger.record(tx, {
      paymentId,
      direction: LedgerDirection.OUTFLOW,
      party: LedgerParty.PLATFORM,
      amount,
      reason: context.reason,
      actorId: context.actorId,
    });
  }

  private async closeDeposit(
    tx: Tx,
    paymentId: string,
    status: DepositStatus,
  ): Promise<void> {
    await tx.payment.update({
      where: { id: paymentId },
      data: { depositStatus: status, depositReleasedAt: new Date() },
    });
  }

  /** Num reembolso, a caução que estava retida volta com o resto. */
  private depositReturnedIfHeld(depositStatus: DepositStatus) {
    return depositStatus === DepositStatus.HELD
      ? { depositStatus: DepositStatus.RETURNED, depositReleasedAt: new Date() }
      : {};
  }
}
