import { ApiEnum } from '../../../shared/openapi/api-enum';
import { ReconciliationCheck } from '../reconciliation';
import { ReconciliationAlertKind } from '../reconciliation-alerts';

/** Onde está o dinheiro, somado por todos os pagamentos. */
export class ReconciliationTotals {
  /** Tudo o que os clientes pagaram e entrou no escrow. */
  received!: number;

  /** O que ainda não foi atribuído a ninguém: entradas menos saídas. */
  heldInEscrow!: number;

  /** Saídas já decididas cujo payout ainda não foi executado. */
  owedInPayouts!: number;

  /** Payouts já executados por M-Pesa. */
  paidOut!: number;

  /** A parte da plataforma. Não sai por payout: fica na conta. */
  platformShare!: number;

  /**
   * Dinheiro que entrou sem fechar nenhum pagamento e ainda não voltou a
   * quem pagou (por atribuir ou a ser devolvido). Está na conta, mas não é
   * da plataforma.
   */
  unallocatedInAccount!: number;

  /** O que o fornecedor cobrou nas operações confirmadas, quando o diz. */
  providerFees!: number;

  /**
   * O que devia estar na conta M-Pesa: o que entrou nos pagamentos, mais o
   * dinheiro por atribuir, menos os payouts executados e as taxas.
   */
  expectedInAccount!: number;
}

/** Uma coisa que não bate certo num pagamento. */
export class ReconciliationFinding {
  paymentId!: string;

  receiptNumber!: string;

  @ApiEnum(ReconciliationCheck, 'ReconciliationCheck')
  check!: ReconciliationCheck;

  detail!: string;
}

/** Uma coisa parada tempo demais. Não conta como divergência. */
export class ReconciliationAlert {
  @ApiEnum(ReconciliationAlertKind, 'ReconciliationAlertKind')
  kind!: ReconciliationAlertKind;

  targetType!: 'ProviderOperation' | 'Payout' | 'UnallocatedFunds';

  targetId!: string;

  since!: Date;

  amount!: number;

  detail!: string;
}

export class ReconciliationReport {
  checkedAt!: Date;

  paymentsChecked!: number;

  totals!: ReconciliationTotals;

  findingsTotal!: number;

  findings!: ReconciliationFinding[];

  /** O que está parado tempo demais. Não conta como divergência. */
  alertsTotal!: number;

  alerts!: ReconciliationAlert[];
}
