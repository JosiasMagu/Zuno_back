import { Injectable } from '@nestjs/common';
import {
  DepositStatus,
  LedgerDirection,
  LedgerParty,
  PaymentStatus,
  PayoutKind,
  Prisma,
} from '@prisma/client';

import { calculatePlatformFee } from '../../../shared/constants/fees';
import { roundMoney } from '../../../shared/constants/policy';
import { RENTAL_PAID_OUT_STATUSES } from '../payment-states';
import { LedgerService } from './ledger.service';
import { PayoutsService } from './payouts.service';

/** O que é preciso saber de um pagamento retido para o devolver por inteiro. */
export interface RefundablePayment {
  id: string;
  totalCharged: Prisma.Decimal;
  depositStatus: DepositStatus;
  clientId: string;
}

/** Quem pede a devolução e o motivo que fica escrito no ledger. */
export interface RefundContext {
  /** Null quando é o sistema a agir. */
  actorId: string | null;
  reason: string;
}

/** Um reembolso em que parte do valor fica com o provider. */
export interface RetentionContext extends RefundContext {
  /**
   * O que fica com o provider, antes da taxa da plataforma sobre essa parte.
   * Quem chama decide sobre que valor se calcula: numa estadia são só as
   * noites, sem a limpeza.
   */
  retained: number;
  /** Texto do movimento do cliente no ledger. */
  clientReason: string;
}

/** Como ficou repartido um reembolso com retenção. */
export interface RetentionSplit {
  clientRefund: number;
  providerCompensation: number;
  platformCut: number;
}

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

/**
 * Devolução total ao cliente.
 *
 * O reembolso feito pelo admin, o cancelamento de um aluguer sem penalização
 * e o cancelamento de um serviço fazem o mesmo movimento de dinheiro. Vive
 * aqui para as três situações não divergirem.
 */
@Injectable()
export class EscrowRefundService {
  constructor(
    private readonly ledger: LedgerService,
    private readonly payouts: PayoutsService,
  ) {}

  /**
   * Tira do escrow tudo o que o cliente pagou, taxa incluída, cria o payout
   * do reembolso e fecha o pagamento como REFUNDED. Quem chama já confirmou,
   * dentro da mesma transacção, que o pagamento está HELD.
   */
  async refundInFull(
    tx: Prisma.TransactionClient,
    payment: RefundablePayment,
    context: RefundContext,
  ): Promise<void> {
    const totalCharged = Number(payment.totalCharged);

    await this.ledger.record(tx, {
      paymentId: payment.id,
      direction: LedgerDirection.OUTFLOW,
      party: LedgerParty.CLIENT,
      amount: totalCharged,
      reason: context.reason,
      actorId: context.actorId,
    });

    await this.payouts.createPending(tx, {
      paymentId: payment.id,
      recipientId: payment.clientId,
      kind: PayoutKind.CLIENT_REFUND,
      amount: totalCharged,
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.REFUNDED,
        refundedAt: new Date(),
        refundAmount: totalCharged,
        ownerPayout: 0,
        ...(payment.depositStatus === DepositStatus.HELD
          ? {
              depositStatus: DepositStatus.RETURNED,
              depositReleasedAt: new Date(),
            }
          : {}),
      },
    });
  }

  /**
   * Devolve ao cliente tudo menos `retained`, que compensa o provider; a
   * plataforma cobra a taxa sobre essa parte. O depósito volta inteiro com o
   * resto. Fecha o pagamento como PARTIALLY_REFUNDED. Quem chama já confirmou,
   * dentro da mesma transacção, que o pagamento está HELD.
   *
   * O ledger e os payouts não aceitam valores a zero, por isso uma parcela
   * que dê zero não se regista.
   */
  async refundWithRetention(
    tx: Prisma.TransactionClient,
    payment: RefundablePayment & { ownerId: string },
    context: RetentionContext,
  ): Promise<RetentionSplit> {
    const totalCharged = Number(payment.totalCharged);
    const retained = roundMoney(Math.min(context.retained, totalCharged));
    const platformCut = calculatePlatformFee(retained);
    const split: RetentionSplit = {
      clientRefund: roundMoney(totalCharged - retained),
      providerCompensation: roundMoney(retained - platformCut),
      platformCut,
    };

    const outflow = (party: LedgerParty, amount: number, reason: string) => ({
      paymentId: payment.id,
      direction: LedgerDirection.OUTFLOW,
      party,
      amount,
      reason,
      actorId: context.actorId,
    });

    await this.ledger.recordMany(
      tx,
      [
        outflow(LedgerParty.CLIENT, split.clientRefund, context.clientReason),
        outflow(
          LedgerParty.PROVIDER,
          split.providerCompensation,
          context.reason,
        ),
        outflow(
          LedgerParty.PLATFORM,
          split.platformCut,
          'Comissão da Zuno sobre a retenção do cancelamento.',
        ),
      ].filter((entry) => entry.amount > 0),
    );

    if (split.clientRefund > 0) {
      await this.payouts.createPending(tx, {
        paymentId: payment.id,
        recipientId: payment.clientId,
        kind: PayoutKind.CLIENT_REFUND,
        amount: split.clientRefund,
      });
    }
    if (split.providerCompensation > 0) {
      await this.payouts.createPending(tx, {
        paymentId: payment.id,
        recipientId: payment.ownerId,
        kind: PayoutKind.PROVIDER_PAYOUT,
        amount: split.providerCompensation,
      });
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PARTIALLY_REFUNDED,
        refundedAt: new Date(),
        refundAmount: split.clientRefund,
        ownerPayout: split.providerCompensation,
        ...(payment.depositStatus === DepositStatus.HELD
          ? {
              depositStatus: DepositStatus.RETURNED,
              depositReleasedAt: new Date(),
            }
          : {}),
      },
    });

    return split;
  }

  /**
   * Devolve ao cliente o depósito que ficou retido depois de o aluguer ser
   * pago ao provider. Sem depósito retido não faz nada e devolve false.
   * Relê o pagamento dentro da transacção.
   */
  async returnHeldDeposit(
    tx: Prisma.TransactionClient,
    paymentId: string,
    context: RefundContext,
  ): Promise<boolean> {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        status: true,
        depositStatus: true,
        depositAmount: true,
        clientId: true,
      },
    });

    if (
      !payment ||
      !RENTAL_PAID_OUT_STATUSES.includes(payment.status) ||
      payment.depositStatus !== DepositStatus.HELD
    ) {
      return false;
    }

    const depositAmount = roundMoney(Number(payment.depositAmount));

    if (depositAmount > 0) {
      await this.ledger.record(tx, {
        paymentId: payment.id,
        direction: LedgerDirection.OUTFLOW,
        party: LedgerParty.CLIENT,
        amount: depositAmount,
        reason: context.reason,
        actorId: context.actorId,
      });

      await this.payouts.createPending(tx, {
        paymentId: payment.id,
        recipientId: payment.clientId,
        kind: PayoutKind.DEPOSIT_RETURN,
        amount: depositAmount,
      });
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        depositStatus: DepositStatus.RETURNED,
        depositReleasedAt: new Date(),
      },
    });

    return true;
  }

  /**
   * Fecha o pagamento de uma reserva cancelada sem penalização para ninguém.
   * O pagamento que ainda não entrou fica FAILED, e o que está retido volta
   * todo ao cliente. Relê o estado dentro da transacção.
   */
  async settleCancelled(
    tx: Prisma.TransactionClient,
    paymentId: string,
    context: RefundContext,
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
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });
      return CancelledPaymentOutcome.VOIDED;
    }

    if (payment?.status !== PaymentStatus.HELD) {
      return CancelledPaymentOutcome.NOTHING_TO_SETTLE;
    }

    await this.refundInFull(tx, payment, context);
    return CancelledPaymentOutcome.REFUNDED;
  }
}
