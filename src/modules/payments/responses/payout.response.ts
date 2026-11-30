import {
  PayoutKind,
  PayoutStatus,
  UnallocatedReason,
  UnallocatedStatus,
} from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';

/** Quem recebe o payout, como o admin o vê. */
export class PayoutRecipient {
  id!: string;

  name!: string;

  phone!: string;

  /** O número que a pessoa indicou para receber. */
  payoutMsisdn!: string | null;
}

/** Uma transferência para fora do escrow: por executar, enviada ou falhada. */
export class PayoutListItem {
  id!: string;

  paymentId!: string;

  recipientId!: string;

  @ApiEnum(PayoutKind, 'PayoutKind')
  kind!: PayoutKind;

  amount!: number;

  /** O número para onde sai o dinheiro. */
  msisdn!: string | null;

  @ApiEnum(PayoutStatus, 'PayoutStatus')
  status!: PayoutStatus;

  mpesaReference!: string | null;

  executedAt!: Date | null;

  failReason!: string | null;

  approvedAt!: Date | null;

  /**
   * O payout espera pela aprovação de um admin antes de sair. Só vem nas
   * listas do admin.
   */
  needsApproval?: boolean;

  createdAt!: Date;

  updatedAt!: Date;

  recipient?: PayoutRecipient;

  receiptNumber?: string;

  bookingId!: string | null;

  serviceBookingId!: string | null;
}

/**
 * Dinheiro que entrou na conta sem fechar nenhum pagamento e que tem de
 * voltar a quem o enviou.
 */
export class UnallocatedFundsItem {
  id!: string;

  provider!: string;

  /** A referência da transacção no fornecedor. */
  providerReference!: string;

  amount!: number;

  payerMsisdn!: string | null;

  /** O pagamento a que o dinheiro dizia respeito, quando se sabe. */
  paymentId!: string | null;

  @ApiEnum(UnallocatedReason, 'UnallocatedReason')
  reason!: UnallocatedReason;

  @ApiEnum(UnallocatedStatus, 'UnallocatedStatus')
  status!: UnallocatedStatus;

  note!: string | null;

  /** A referência da devolução, depois de feita. */
  returnReference!: string | null;

  returnedAt!: Date | null;

  createdAt!: Date;
}

/** O que o servidor diz ao fornecedor depois de receber um aviso. */
export class ProviderEventReceipt {
  /** O aviso já tinha sido recebido antes. */
  duplicate!: boolean;
}
