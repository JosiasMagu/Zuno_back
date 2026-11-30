import {
  PaymentStatus,
  ServiceBookingStatus,
  ServiceQuoteStatus,
  ServiceRequestStatus,
} from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** O serviço pedido, com o que é preciso para orçamentar. */
export class RequestedService {
  id!: string;

  title!: string;

  providerId!: string;

  basePrice!: number;

  /** Percentagem que acresce ao preço num pedido urgente. */
  urgentSurcharge!: number | null;

  acceptsUrgent!: boolean;
}

/** Um pedido de orçamento que o cliente fez a um serviço. */
export class ServiceRequestItem {
  id!: string;

  clientId!: string;

  serviceId!: string;

  description!: string;

  /** A data que o cliente prefere. Só informação. */
  preferredDate!: Date | null;

  isUrgent!: boolean;

  address!: string;

  latitude!: number | null;

  longitude!: number | null;

  @ApiEnum(ServiceRequestStatus, 'ServiceRequestStatus')
  status!: ServiceRequestStatus;

  /** Até quando o pedido aceita orçamentos. */
  expiresAt!: Date | null;

  createdAt!: Date;

  updatedAt!: Date;

  service?: RequestedService;

  client?: UserRef;
}

/** O pedido a que um orçamento responde. */
export class QuotedRequest {
  id!: string;

  clientId!: string;

  description!: string;

  isUrgent!: boolean;

  @ApiEnum(ServiceRequestStatus, 'ServiceRequestStatus')
  status!: ServiceRequestStatus;

  serviceId!: string;
}

/** Um orçamento do prestador para um pedido. */
export class ServiceQuoteItem {
  id!: string;

  requestId!: string;

  providerId!: string;

  /** O preço do serviço, sem a majoração de urgência. */
  amount!: number;

  /** O valor que acresce num pedido urgente. */
  urgentSurcharge!: number | null;

  totalAmount!: number;

  estimatedDays!: number;

  message!: string | null;

  @ApiEnum(ServiceQuoteStatus, 'ServiceQuoteStatus')
  status!: ServiceQuoteStatus;

  expiresAt!: Date | null;

  createdAt!: Date;

  updatedAt!: Date;

  provider?: UserRef;

  request?: QuotedRequest;
}

/** O que nasce quando o cliente aceita um orçamento. */
export class QuoteAcceptanceResult {
  quote!: ServiceQuoteItem | null;

  serviceBookingId!: string;

  /** O pagamento a fazer, em GET /payments/:id. */
  paymentId!: string;

  /** Até quando a reserva pode ser paga. */
  payBy!: Date | null;
}

export class BookedService {
  id!: string;

  title!: string;
}

/** O pagamento da reserva, resumido. O detalhe está em GET /payments/:id. */
export class ServiceBookingPayment {
  id!: string;

  @ApiEnum(PaymentStatus, 'PaymentStatus')
  status!: PaymentStatus;

  receiptNumber!: string;

  /** Quando o cliente declarou que pagou. */
  declaredAt!: Date | null;
}

/** Uma reserva de serviço, do orçamento aceite à conclusão. */
export class ServiceBookingItem {
  id!: string;

  clientId!: string;

  providerId!: string;

  serviceId!: string;

  requestId!: string;

  quoteId!: string;

  /** A data pedida pelo cliente. Só informação. */
  scheduledFor!: Date | null;

  isUrgent!: boolean;

  serviceAmount!: number;

  platformFee!: number;

  /** O que o cliente paga: serviço e taxa. */
  totalAmount!: number;

  @ApiEnum(ServiceBookingStatus, 'ServiceBookingStatus')
  status!: ServiceBookingStatus;

  startedAt!: Date | null;

  /** Quando o prestador deu o serviço por concluído. */
  completedAt!: Date | null;

  cancelledAt!: Date | null;

  cancellationReason!: string | null;

  /** Até quando a reserva pode ser paga. Null depois de o pagamento entrar. */
  expiresAt!: Date | null;

  /**
   * Quando o pagamento é libertado sozinho, se o cliente não confirmar nem
   * abrir disputa. Null enquanto o serviço não estiver concluído.
   */
  autoReleaseAt!: Date | null;

  createdAt!: Date;

  updatedAt!: Date;

  service?: BookedService;

  client?: UserRef;

  provider?: UserRef;

  payment!: ServiceBookingPayment | null;
}
