import { ServicePricingType, ServiceStatus } from '@prisma/client';

import {
  CategoryRef,
  ListingPhoto,
  ListingProvider,
} from '../../../shared/moderation/listing.response';
import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** O que todas as respostas de um serviço trazem. */
class ServiceBase {
  id!: string;

  title!: string;

  description!: string;

  category!: CategoryRef;

  location!: string;

  basePrice!: number;

  @ApiEnum(ServicePricingType, 'ServicePricingType')
  pricingType!: ServicePricingType;

  acceptsUrgent!: boolean;

  /** Percentagem que acresce ao preço num pedido urgente. */
  urgentSurcharge!: number | null;

  /** O prestador tem o serviço aberto a pedidos. */
  availableNow!: boolean;

  /** Média das avaliações. Null sem avaliações. */
  totalRating!: number | null;

  totalReviews!: number;

  /** Trabalhos do serviço que chegaram ao fim. */
  totalCompleted!: number;
}

/** Um serviço no catálogo. */
export class ServiceListItem extends ServiceBase {
  /** A foto de capa. Null quando o serviço não tem fotos. */
  image!: string | null;

  provider!: UserRef;
}

/** Um serviço como o prestador e a moderação o vêem numa lista. */
export class ServiceProviderListingItem extends ServiceBase {
  estimatedHours!: number | null;

  /** A foto de capa. Null quando o serviço não tem fotos. */
  image!: string | null;

  @ApiEnum(ServiceStatus, 'ServiceStatus')
  status!: ServiceStatus;

  /** Só vem preenchido enquanto o anúncio está rejeitado. */
  rejectionReason!: string | null;

  createdAt!: Date | null;

  provider!: UserRef;
}

/** O detalhe público de um serviço. A localização sai aproximada. */
export class ServiceDetails extends ServiceBase {
  estimatedHours!: number | null;

  latitude!: number | null;

  longitude!: number | null;

  @ApiEnum(ServiceStatus, 'ServiceStatus')
  status!: ServiceStatus;

  photos!: ListingPhoto[];

  provider!: ListingProvider;

  createdAt!: Date;

  updatedAt!: Date;
}

/**
 * O detalhe como o prestador o vê ao editar: com a localização exacta que
 * ele indicou e, num anúncio rejeitado, o motivo.
 */
export class ServiceProviderDetails extends ServiceDetails {
  rejectionReason!: string | null;

  rejectedAt!: Date | null;
}
