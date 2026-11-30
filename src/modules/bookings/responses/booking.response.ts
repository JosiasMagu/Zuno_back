import {
  BookingStatus,
  DepositStatus,
  EquipmentStatus,
  PaymentStatus,
} from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** O equipamento reservado, como aparece numa lista de reservas. */
export class BookingEquipment {
  id!: string;

  title!: string;

  location!: string;

  @ApiEnum(EquipmentStatus, 'EquipmentStatus')
  status!: EquipmentStatus;
}

export class BookingEquipmentDetails extends BookingEquipment {
  description!: string | null;

  pricePerDay!: number | null;

  depositAmount!: number | null;
}

/** O pagamento da reserva, resumido. O detalhe está em GET /payments/:id. */
export class BookingPayment {
  id!: string;

  @ApiEnum(PaymentStatus, 'PaymentStatus')
  status!: PaymentStatus;

  totalCharged!: number;

  @ApiEnum(DepositStatus, 'DepositStatus')
  depositStatus?: DepositStatus;

  mpesaReference!: string | null;

  receiptNumber!: string;

  heldAt!: Date | null;

  releasedAt!: Date | null;
}

/** O que todas as respostas de uma reserva de aluguer trazem. */
class BookingBase {
  id!: string;

  startDate!: Date;

  endDate!: Date;

  totalDays!: number;

  rentalAmount!: number;

  depositAmount!: number;

  platformFee!: number;

  /** O que o cliente paga: rental, caução e taxa. */
  totalAmount!: number;

  @ApiEnum(BookingStatus, 'BookingStatus')
  status!: BookingStatus;

  deliveryAddress!: string | null;

  clientNote!: string | null;

  confirmedAt!: Date | null;

  /** Quando o cliente confirmou que recebeu o equipamento. */
  deliveryConfirmedAt!: Date | null;

  /** Quando o proprietário confirmou que o equipamento voltou. */
  returnConfirmedAt!: Date | null;

  /** Até quando a reserva pode ser paga. Null depois de o pagamento entrar. */
  expiresAt!: Date | null;

  cancelledAt!: Date | null;

  cancellationReason!: string | null;

  createdAt!: Date;

  updatedAt!: Date;

  ownerId!: string;
}

/** Uma reserva numa lista, e a resposta das acções sobre ela. */
export class BookingListItem extends BookingBase {
  equipment!: BookingEquipment;

  client?: UserRef;

  owner?: UserRef;
}

/** A reserva com o equipamento, as duas partes e o pagamento. */
export class BookingDetails extends BookingBase {
  equipment!: BookingEquipmentDetails;

  client!: UserRef;

  owner!: UserRef;

  payment!: BookingPayment | null;
}
