import {
  BookingStatus,
  DepositStatus,
  DisputeReason,
  DisputeStatus,
  DisputeType,
  PaymentStatus,
  ServiceBookingStatus,
} from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** A reserva de aluguer em disputa. */
export class DisputeBooking {
  id!: string;

  @ApiEnum(BookingStatus, 'BookingStatus')
  status!: BookingStatus;

  startDate!: Date;

  endDate!: Date;

  clientId?: string;

  ownerId?: string;
}

/** A reserva de serviço em disputa. */
export class DisputeServiceBooking {
  id!: string;

  @ApiEnum(ServiceBookingStatus, 'ServiceBookingStatus')
  status!: ServiceBookingStatus;

  scheduledFor!: Date | null;

  clientId?: string;

  providerId?: string;
}

/** O dinheiro que a disputa decide. */
export class DisputePayment {
  id!: string;

  @ApiEnum(PaymentStatus, 'PaymentStatus')
  status!: PaymentStatus;

  totalCharged!: number;

  receiptNumber!: string;

  refundAmount!: number | null;

  rentalAmount!: number | null;

  depositAmount!: number | null;

  @ApiEnum(DepositStatus, 'DepositStatus', { nullable: true })
  depositStatus!: DepositStatus | null;
}

/** Uma disputa sobre o pagamento ou sobre a caução de uma reserva. */
export class DisputeItem {
  id!: string;

  /** Preenchido numa disputa de aluguer. */
  bookingId!: string | null;

  /** Preenchido numa disputa de serviço. */
  serviceBookingId!: string | null;

  paymentId!: string;

  /** Quem abriu a disputa. */
  openedBy!: string;

  /** A outra parte, que pode responder. */
  respondentId!: string | null;

  @ApiEnum(DisputeType, 'DisputeType')
  type!: DisputeType;

  @ApiEnum(DisputeReason, 'DisputeReason')
  reason!: DisputeReason;

  description!: string;

  evidenceUrls!: string[];

  response!: string | null;

  responseEvidenceUrls!: string[];

  respondedAt!: Date | null;

  /** Até quando a outra parte pode responder. */
  responseDeadline!: Date | null;

  /** O mesmo que `response`. Fica para a versão da app que ainda o lê. */
  ownerResponse!: string | null;

  /** O mesmo que `responseDeadline`. Fica para a versão da app que ainda o lê. */
  ownerDeadline!: Date | null;

  @ApiEnum(DisputeStatus, 'DisputeStatus')
  status!: DisputeStatus;

  resolution!: string | null;

  /** Numa resolução parcial, a percentagem que voltou ao cliente. */
  refundPercent!: number | null;

  autoResolvedAt!: Date | null;

  closedAt!: Date | null;

  createdAt!: Date;

  updatedAt!: Date;

  booking!: DisputeBooking | null;

  serviceBooking!: DisputeServiceBooking | null;

  payment!: DisputePayment;

  opener!: UserRef;
}

/** Uma prova carregada, para juntar à disputa ou à resposta. */
export class EvidenceUpload {
  url!: string;

  publicId!: string;
}
