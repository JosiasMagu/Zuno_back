import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuditAction,
  PayoutKind,
  PayoutStatus,
  Prisma,
  ProviderOperation,
  ProviderOperationKind,
  ProviderOperationStatus,
  UserRole,
} from '@prisma/client';

import { ApiErrors } from '../../../common/exceptions/api.exception';
import { ErrorCode } from '../../../common/exceptions/error-codes';
import {
  AuditService,
  SYSTEM_ACTOR_ID,
} from '../../../shared/audit/audit.service';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  runSerializable,
  writeConflict,
} from '../../../shared/db/serializable-transaction';
import { itemFailureOf } from '../../../shared/scheduling/job-failures';
import {
  payoutsHeld,
  withoutPayoutHold,
} from '../../../shared/payouts/payout-hold';
import { processDue } from '../../../shared/scheduling/process-due';
import { captureUnhandled } from '../../../shared/sentry/sentry';
import {
  assertFourEyes,
  assertNotOwnPayout,
  fourEyesEnabled,
  leavesUnapproved,
  payoutAutoMaxAmount,
  payoutControls,
} from '../money-controls';
import {
  callProvider,
  newProviderReference,
  PAYMENT_PROVIDER,
  ProviderOutcome,
} from '../providers/payment-provider';
import type { PaymentProvider } from '../providers/payment-provider';
import { toProviderResponse } from '../providers/provider-response';
import { PayoutPresenter } from '../presenters/payout.presenter';
import { PaymentNotifier } from './payment-notifier.service';
import { PayoutsService } from './payouts.service';

type Confirmation = Extract<ProviderOutcome, { status: 'CONFIRMED' }>;

/** Quantos payouts o job envia de cada vez. */
const BATCH_SIZE = 20;

/** O que o destinatário vê na transferência. */
const DESCRIPTION: Record<PayoutKind, string> = {
  [PayoutKind.PROVIDER_PAYOUT]: 'ZUNO: pagamento de aluguer ou servico',
  [PayoutKind.CLIENT_REFUND]: 'ZUNO: reembolso',
  [PayoutKind.DEPOSIT_RETURN]: 'ZUNO: devolucao do deposito',
  [PayoutKind.DEPOSIT_CLAIM]: 'ZUNO: deposito atribuido',
};

const PAYOUT_INCLUDE = {
  recipient: {
    select: { id: true, name: true, phone: true, payoutMsisdn: true },
  },
  payment: {
    select: {
      id: true,
      receiptNumber: true,
      // Para saber se o payout espera por aprovação (quatro olhos).
      heldById: true,
      bookingId: true,
      serviceBookingId: true,
      stayId: true,
    },
  },
} as const;

const payoutConflict = writeConflict(
  'Outro pedido mexeu neste envio ao mesmo tempo. Actualize e tente de novo.',
);

/**
 * Envio dos payouts pelo fornecedor. Até um valor configurável saem sozinhos;
 * acima disso esperam pela aprovação de um admin. Cada envio reserva o
 * payout (SENDING) antes de chamar o fornecedor, por isso dois jobs ou dois
 * admins nunca enviam o mesmo payout duas vezes. Um envio sem resposta fica
 * SENDING até o fornecedor dizer o que aconteceu.
 */
@Injectable()
export class PayoutDispatcher {
  private readonly logger = new Logger(PayoutDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifier: PaymentNotifier,
    private readonly config: ConfigService,
    private readonly payouts: PayoutsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  /** Valor até ao qual um payout sai sem aprovação. */
  autoMaxAmount(): number {
    return payoutAutoMaxAmount(this.config);
  }

  fourEyes(): boolean {
    return fourEyesEnabled(this.config);
  }

  /** Envia os payouts que podem sair sozinhos. Chamado pelo scheduler. */
  async dispatchDue(): Promise<number> {
    if (!this.provider.transfers) {
      return 0;
    }

    const unapproved = leavesUnapproved(payoutControls(this.config));

    return processDue({
      fetchBatch: (seenIds) =>
        this.prisma.payout.findMany({
          where: {
            id: { notIn: seenIds },
            status: PayoutStatus.PENDING,
            msisdn: { not: null },
            // Para uma conta suspensa nada sai sozinho: espera por um admin.
            recipient: { isActive: true, ...withoutPayoutHold() },
            OR: [unapproved, { approvedAt: { not: null } }],
          },
          select: { id: true },
          orderBy: { createdAt: 'asc' },
          take: BATCH_SIZE,
        }),
      handle: async (payout) => {
        await this.send(payout.id, SYSTEM_ACTOR_ID);
      },
      onFailure: itemFailureOf('payout-dispatch'),
    });
  }

  /**
   * Um admin aprova um payout acima do valor automático. Com o fornecedor a
   * enviar, o payout sai logo; no modo manual fica aprovado para o admin o
   * executar à mão.
   */
  async approve(adminId: string, payoutId: string) {
    await this.assertAdmin(adminId);

    await runSerializable(
      this.prisma,
      async (tx) => {
        const payout = await tx.payout.findUnique({
          where: { id: payoutId },
          select: {
            id: true,
            status: true,
            recipientId: true,
            amount: true,
            approvedAt: true,
            payment: { select: { heldById: true } },
          },
        });

        if (!payout) throw new NotFoundException('Envio não encontrado.');
        if (payout.status !== PayoutStatus.PENDING) {
          throw new BadRequestException(
            'Só envios pendentes podem ser aprovados.',
          );
        }
        if (payout.approvedAt) {
          throw new BadRequestException('Este envio já foi aprovado.');
        }

        assertNotOwnPayout(adminId, payout);
        assertFourEyes(this.fourEyes(), adminId, payout.payment);

        await tx.payout.update({
          where: { id: payoutId },
          data: { approvedById: adminId, approvedAt: new Date() },
        });

        await this.audit.record(
          {
            action: AuditAction.PAYOUT_APPROVED,
            actorId: adminId,
            targetType: 'Payout',
            targetId: payoutId,
            amount: payout.amount,
          },
          tx,
        );
      },
      payoutConflict,
    );

    if (this.provider.transfers) {
      await this.send(payoutId, adminId);
    }

    const payout = await this.prisma.payout.findUniqueOrThrow({
      where: { id: payoutId },
      include: PAYOUT_INCLUDE,
    });

    return {
      message: this.provider.transfers
        ? 'Envio aprovado e entregue ao fornecedor de pagamentos.'
        : 'Envio aprovado. Registe-o depois de fazer a transferência.',
      data: PayoutPresenter.toListItem(payout),
    };
  }

  /**
   * Repõe na fila um payout falhado. Antes pergunta ao fornecedor pelo envio
   * que falhou: se afinal saiu, o payout fica executado, porque repeti-lo
   * era pagar duas vezes.
   */
  async retry(adminId: string, payoutId: string) {
    await this.assertAdmin(adminId);

    if (await this.sentAfterAll(payoutId)) {
      throw ApiErrors.conflict(
        ErrorCode.CONFLICT,
        'O fornecedor de pagamentos confirma agora o envio que tinha falhado. O envio ficou registado e não precisa de ser repetido.',
      );
    }

    return this.payouts.retry(adminId, payoutId);
  }

  /** True se o último envio falhado deste payout está confirmado no fornecedor. */
  private async sentAfterAll(payoutId: string): Promise<boolean> {
    if (!this.provider.transfers) {
      return false;
    }

    const operation = await this.prisma.providerOperation.findFirst({
      where: {
        payoutId,
        provider: this.provider.name,
        kind: ProviderOperationKind.PAYOUT,
        status: ProviderOperationStatus.FAILED,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, reference: true, providerReference: true },
    });
    if (!operation) {
      return false;
    }

    const outcome = await callProvider(() =>
      this.provider.queryStatus({
        kind: 'TRANSFER',
        reference: operation.reference,
        providerReference: operation.providerReference,
      }),
    );
    if (outcome.status !== 'CONFIRMED') {
      return false;
    }

    await this.settle(operation.id, outcome);
    return true;
  }

  /**
   * Reserva o payout e envia-o. Se outro pedido o reservou primeiro, não
   * faz nada.
   */
  async send(payoutId: string, actorId: string): Promise<void> {
    const claimed = await runSerializable(
      this.prisma,
      async (tx) => {
        const payout = await tx.payout.findUnique({
          where: { id: payoutId },
          select: {
            id: true,
            status: true,
            amount: true,
            msisdn: true,
            kind: true,
            paymentId: true,
            recipient: { select: { payoutsHeldUntil: true } },
          },
        });

        if (payout?.status !== PayoutStatus.PENDING || !payout.msisdn) {
          return null;
        }
        // Conta recuperada há pouco: fica na fila e sai quando o prazo acabar.
        if (payoutsHeld(payout.recipient)) return null;

        await tx.payout.update({
          where: { id: payoutId },
          data: { status: PayoutStatus.SENDING },
        });

        const operation = await tx.providerOperation.create({
          data: {
            provider: this.provider.name,
            kind: ProviderOperationKind.PAYOUT,
            reference: newProviderReference('PAYOUT'),
            payoutId,
            paymentId: payout.paymentId,
            amount: payout.amount,
            msisdn: payout.msisdn,
          },
        });

        return { operation, kind: payout.kind };
      },
      payoutConflict,
    );

    if (!claimed) {
      return;
    }

    const { operation, kind } = claimed;
    const outcome = await callProvider(() =>
      this.provider.sendTransfer({
        reference: operation.reference,
        amount: Number(operation.amount),
        msisdn: operation.msisdn as string,
        description: DESCRIPTION[kind],
      }),
    );

    await this.settle(operation.id, outcome, actorId);
  }

  /** Aplica o que o fornecedor disse de um envio. Repetir não faz nada. */
  async settle(
    operationId: string,
    outcome: ProviderOutcome,
    actorId: string = SYSTEM_ACTOR_ID,
  ): Promise<void> {
    const result = await runSerializable(
      this.prisma,
      async (tx) => {
        const operation = await tx.providerOperation.findUnique({
          where: { id: operationId },
        });

        if (
          !operation?.payoutId ||
          operation.kind !== ProviderOperationKind.PAYOUT ||
          operation.status === ProviderOperationStatus.CONFIRMED
        ) {
          return null;
        }

        // Uma falha já registada só muda se o fornecedor disser que afinal
        // o dinheiro saiu.
        const afterFailure =
          operation.status === ProviderOperationStatus.FAILED;
        if (afterFailure && outcome.status !== 'CONFIRMED') {
          return null;
        }

        const payoutId = operation.payoutId;

        if (outcome.status === 'CONFIRMED') {
          return this.applyConfirmation(tx, operation, outcome, {
            actorId,
            afterFailure,
          });
        }

        if (outcome.status === 'FAILED') {
          await tx.providerOperation.update({
            where: { id: operationId },
            data: {
              status: ProviderOperationStatus.FAILED,
              failureCode: outcome.code,
              failureReason: outcome.reason,
              response: toProviderResponse(outcome),
            },
          });

          await tx.payout.update({
            where: { id: payoutId },
            data: {
              status: PayoutStatus.FAILED,
              failReason: `${outcome.reason} (${outcome.code})`,
            },
          });

          await this.audit.record(
            {
              action: AuditAction.PAYOUT_FAILED,
              actorId,
              targetType: 'Payout',
              targetId: payoutId,
              amount: operation.amount,
              metadata: { code: outcome.code, reason: outcome.reason },
            },
            tx,
          );

          return { payoutId, executed: false, paidTwice: false };
        }

        await tx.providerOperation.update({
          where: { id: operationId },
          data: {
            status:
              outcome.status === 'PENDING'
                ? ProviderOperationStatus.PENDING
                : ProviderOperationStatus.UNKNOWN,
            ...(outcome.status === 'PENDING' && outcome.providerReference
              ? { providerReference: outcome.providerReference }
              : {}),
            response: toProviderResponse(outcome),
          },
        });

        return null;
      },
      payoutConflict,
    );

    if (result?.paidTwice) {
      const message = `O payout ${result.payoutId} saiu duas vezes: o fornecedor confirmou um envio que tinha dado como falhado, depois de o payout ser repetido.`;
      this.logger.error(message);
      captureUnhandled(new Error(message));
    } else if (result?.executed) {
      void this.notifier.payoutExecuted(result.payoutId);
    } else if (result) {
      void this.notifier.payoutFailed(result.payoutId);
    }
  }

  /**
   * O fornecedor confirma um envio. O payout fica executado por ele, mesmo
   * que o envio tivesse sido dado como falhado. Só não fica se, depois dessa
   * falha, o payout já saiu ou está a sair por outro envio: aí o dinheiro
   * saiu duas vezes e o que há a fazer é avisar.
   */
  private async applyConfirmation(
    tx: Prisma.TransactionClient,
    operation: ProviderOperation,
    outcome: Confirmation,
    { actorId, afterFailure }: { actorId: string; afterFailure: boolean },
  ) {
    const payoutId = operation.payoutId as string;
    const payout = await tx.payout.findUniqueOrThrow({
      where: { id: payoutId },
      select: { status: true, approvedById: true, amount: true },
    });
    const sentBy = payout.approvedById ?? actorId;
    const paidTwice =
      afterFailure &&
      (payout.status === PayoutStatus.SENDING ||
        payout.status === PayoutStatus.EXECUTED);

    await tx.providerOperation.update({
      where: { id: operation.id },
      data: {
        status: ProviderOperationStatus.CONFIRMED,
        providerReference: outcome.providerReference,
        feeAmount: outcome.fee ?? null,
        confirmedAt: new Date(),
        response: toProviderResponse(outcome),
      },
    });

    if (!paidTwice) {
      if (payout.status === PayoutStatus.FAILED) {
        // A base só deixa um payout falhado voltar a pendente.
        await tx.payout.update({
          where: { id: payoutId },
          data: { status: PayoutStatus.PENDING },
        });
      }

      await tx.payout.update({
        where: { id: payoutId },
        data: {
          status: PayoutStatus.EXECUTED,
          mpesaReference: outcome.providerReference,
          // Para onde este envio foi, que pode já não ser o número do payout.
          msisdn: operation.msisdn,
          executedById: sentBy,
          executedAt: new Date(),
          failReason: null,
        },
      });
    }

    await this.audit.record(
      {
        action: AuditAction.PAYOUT_SENT,
        actorId: sentBy,
        targetType: 'Payout',
        targetId: payoutId,
        amount: payout.amount,
        metadata: {
          provider: operation.provider,
          reference: operation.reference,
          providerReference: outcome.providerReference,
          msisdn: operation.msisdn,
          ...(afterFailure ? { confirmedAfterFailure: true, paidTwice } : {}),
        },
      },
      tx,
    );

    return { payoutId, executed: !paidTwice, paidTwice };
  }

  private async assertAdmin(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Não tem permissão para fazer esta operação.',
      );
    }
  }
}
