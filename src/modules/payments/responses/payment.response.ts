import {
  BookingStatus,
  DepositStatus,
  DisputeStatus,
  PaymentMethod,
  PaymentStatus,
  ProviderOperationStatus,
  ServiceBookingStatus,
} from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** A reserva de aluguer a que o pagamento pertence. */
export class PaymentBooking {
  id!: string;

  startDate!: Date;

  endDate!: Date;

  @ApiEnum(BookingStatus, 'BookingStatus')
  status!: BookingStatus;
}

export class PaymentBookingDetails extends PaymentBooking {
  totalDays!: number;

  deliveryAddress!: string | null;

  clientNote!: string | null;
}

/** A reserva de serviço a que o pagamento pertence. */
export class PaymentServiceBooking {
  id!: string;

  @ApiEnum(ServiceBookingStatus, 'ServiceBookingStatus')
  status!: ServiceBookingStatus;

  /** A data pedida pelo cliente. Só informação. */
  scheduledFor!: Date | null;
}

export class PaymentDispute {
  id!: string;

  @ApiEnum(DisputeStatus, 'DisputeStatus')
  status!: DisputeStatus;
}

/**
 * Uma cobrança no telemóvel do cliente: se ainda espera pela confirmação,
 * se passou, ou porque falhou.
 */
export class PaymentCollection {
  id!: string;

  /** O fornecedor que cobra. */
  provider!: string;

  @ApiEnum(ProviderOperationStatus, 'ProviderOperationStatus')
  status!: ProviderOperationStatus;

  /** Ainda à espera de resposta do fornecedor. */
  inProgress!: boolean;

  amount!: number;

  /**
   * O número cobrado. Só chega ao cliente que pagou e a um admin; para o
   * proprietário vem null.
   */
  msisdn!: string | null;

  failureCode!: string | null;

  failureReason!: string | null;

  requestedAt!: Date;

  confirmedAt!: Date | null;
}

/** O que todas as respostas de um pagamento trazem. */
class PaymentBase {
  id!: string;

  /** Preenchido num aluguer. */
  bookingId!: string | null;

  /** Preenchido num serviço. */
  serviceBookingId!: string | null;

  rentalAmount!: number;

  depositAmount!: number;

  platformFee!: number;

  /** O que o cliente paga: rental, caução e taxa. */
  totalCharged!: number;

  /** O que o proprietário recebe. */
  ownerPayout!: number | null;

  /** @example 'MZN' */
  currency!: string;

  @ApiEnum(PaymentMethod, 'PaymentMethod')
  method!: PaymentMethod;

  mpesaReference!: string | null;

  @ApiEnum(PaymentStatus, 'PaymentStatus')
  status!: PaymentStatus;

  heldAt!: Date | null;

  /** Quando o cliente declarou que pagou. */
  declaredAt!: Date | null;

  releasedAt!: Date | null;

  refundedAt!: Date | null;

  refundAmount!: number | null;

  @ApiEnum(DepositStatus, 'DepositStatus', { nullable: true })
  depositStatus!: DepositStatus | null;

  /** Só vem preenchido quando havia caução e ela já saiu. */
  depositReleasedAt!: Date | null;

  depositHeldAmount!: number | null;

  receiptNumber!: string;

  createdAt!: Date;

  updatedAt!: Date;

  serviceBooking!: PaymentServiceBooking | null;

  client?: UserRef;

  owner?: UserRef;

  ownerId!: string;
}

/** Um pagamento numa lista, e a resposta das acções sobre ele. */
export class PaymentListItem extends PaymentBase {
  booking!: PaymentBooking | null;
}

/** O pagamento com o detalhe da reserva, a disputa e a última cobrança. */
export class PaymentDetails extends PaymentBase {
  booking!: PaymentBookingDetails | null;

  /** A disputa mais recente da reserva. */
  dispute!: PaymentDispute | null;

  /** A cobrança mais recente no telemóvel. */
  collection!: PaymentCollection | null;
}

/** O pagamento como o vê quem acabou de o declarar. */
export class DeclaredPayment extends PaymentListItem {
  /** A referência M-Pesa que o cliente indicou. */
  declaredReference!: string | null;

  /** Até quando a reserva espera pela confirmação do admin. */
  confirmBy!: Date | null;
}

export class DeclaringClient {
  id!: string;

  name!: string;

  phone!: string;
}

/**
 * Um pagamento na fila do admin: o que o cliente declarou, para comparar
 * com o extracto.
 */
export class PaymentAwaitingConfirmation {
  id!: string;

  receiptNumber!: string;

  totalCharged!: number;

  declaredReference!: string | null;

  declaredPayerMsisdn!: string | null;

  declaredAt!: Date | null;

  /** Até quando a reserva espera pela confirmação. */
  confirmBy!: Date | null;

  bookingId!: string | null;

  serviceBookingId!: string | null;

  client!: DeclaringClient;
}

export class PaymentReceiver {
  number!: string | null;

  name!: string | null;
}

/** O que o cliente precisa de saber para pagar. */
export class PaymentInstructions {
  /**
   * `automatic`: a app pede a cobrança no telemóvel. `manual`: o cliente
   * paga para `receiver` e declara a referência.
   */
  mode!: 'automatic' | 'manual';

  provider!: string;

  /** Para onde se paga, no modo manual. */
  receiver!: PaymentReceiver | null;
}
