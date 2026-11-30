import { EquipmentCondition, EquipmentStatus } from '@prisma/client';

import {
  CategoryRef,
  ListingPhoto,
  ListingProvider,
} from '../../../shared/moderation/listing.response';
import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** O que todas as respostas de um equipamento trazem. */
class EquipmentBase {
  id!: string;

  title!: string;

  description!: string;

  location!: string;

  pricePerDay!: number;

  /** O dono tem o anúncio aberto a reservas. */
  isAvailable!: boolean;

  /** Quantas unidades o anúncio tem. */
  quantity?: number;

  /** Quantas unidades estão livres hoje. */
  availableQuantity!: number;

  deliveryIncluded!: boolean;

  operatorAvailable!: boolean;

  @ApiEnum(EquipmentCondition, 'EquipmentCondition')
  condition!: EquipmentCondition;

  @ApiEnum(EquipmentStatus, 'EquipmentStatus')
  status!: EquipmentStatus;

  /** Média das avaliações. Null sem avaliações. */
  totalRating!: number | null;

  totalReviews!: number;

  /** Alugueres do anúncio que chegaram ao fim. */
  totalBookings!: number;

  category!: CategoryRef;

  photos!: ListingPhoto[];
}

/** Um equipamento no catálogo. */
export class EquipmentListItem extends EquipmentBase {
  owner!: UserRef;
}

/** Um equipamento como o dono e a moderação o vêem numa lista. */
export class EquipmentOwnerListingItem extends EquipmentBase {
  pricePerWeek!: number | null;

  pricePerMonth!: number | null;

  depositAmount!: number | null;

  /** Só vem preenchido enquanto o anúncio está rejeitado. */
  rejectionReason!: string | null;

  isPremium!: boolean;

  createdAt!: Date | null;

  owner!: UserRef;
}

/** O detalhe público de um equipamento. A localização sai aproximada. */
export class EquipmentDetails extends EquipmentBase {
  pricePerWeek!: number | null;

  pricePerMonth!: number | null;

  depositAmount!: number | null;

  latitude!: number | null;

  longitude!: number | null;

  createdAt!: Date;

  updatedAt!: Date;

  owner!: ListingProvider;
}

/**
 * O detalhe como o dono o vê ao editar: com a localização exacta que ele
 * indicou e, num anúncio rejeitado, o motivo.
 */
export class EquipmentOwnerDetails extends EquipmentDetails {
  rejectionReason!: string | null;

  rejectedAt!: Date | null;
}

export class EquipmentCounts {
  total!: number;

  active!: number;

  pendingReview!: number;

  paused!: number;

  rejected!: number;

  deleted!: number;
}

export class BookingCounts {
  total!: number;

  pending!: number;

  confirmed!: number;

  active!: number;

  completed!: number;

  cancelled!: number;

  disputed!: number;
}

export class RevenueSummary {
  /** @example 'MZN' */
  currency!: string;

  totalPayments!: number;

  /** O que os clientes pagaram. */
  totalCharged!: number;

  /** O que coube ao prestador. */
  totalPayout!: number;
}

export class RatingSummary {
  average!: number | null;

  totalReviews!: number;
}

/** Os números do prestador sobre os seus equipamentos. */
export class ProviderAnalytics {
  equipment!: EquipmentCounts;

  bookings!: BookingCounts;

  revenue!: RevenueSummary;

  rating!: RatingSummary;
}
