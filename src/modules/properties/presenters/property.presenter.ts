import { approximateCoordinate } from '../../../shared/geo/approximate-location';

type Photo = { id?: string; url: string; isPrimary: boolean; order: number };

type PropertyListEntity = {
  id: string;
  ownerId: string;
  title: string;
  type: string;
  rentalMode: string;
  bedrooms: number;
  bathrooms: number;
  areaM2: number | null;
  furnished: boolean;
  maxGuests: number | null;
  amenities: string[];
  city: string;
  neighbourhood: string;
  latitude: unknown;
  longitude: unknown;
  pricePerNight: unknown;
  cleaningFee: unknown;
  monthlyRent: unknown;
  status: string;
  totalRating: unknown;
  totalReviews: number;
  createdAt: Date;
  /** Estadias concluídas, contadas nas estadias em vez de num contador. */
  _count?: { stays: number };
  owner: { id: string; name: string; avatarUrl: string | null };
  photos: Photo[];
};

type PropertyDetailsEntity = PropertyListEntity & {
  description: string;
  address: string;
  stayDeposit: unknown;
  minNights: number;
  checkInTime: string;
  checkOutTime: string;
  depositMonths: number;
  advanceMonths: number | null;
  minLeaseMonths: number;
  utilitiesIncluded: boolean;
  availableFrom: Date | null;
  rejectionReason: string | null;
  rejectedAt: Date | null;
  updatedAt: Date;
  owner: {
    id: string;
    name: string;
    avatarUrl: string | null;
    bio?: string | null;
    providerRating?: unknown;
    providerReviews?: number;
  };
};

/** O que quem vê o detalhe tem direito a ver além do público. */
export interface PropertyViewer {
  /** A morada: o dono, o admin, e o cliente com estadia confirmada. */
  seesAddress: boolean;
  /** As coordenadas exactas e o motivo de rejeição: o dono e o admin. */
  manages: boolean;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function sortedPhotos(photos: Photo[]) {
  return [...(photos ?? [])]
    .sort(
      (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.order - b.order,
    )
    .map((photo) => ({
      ...(photo.id ? { id: photo.id } : {}),
      url: photo.url,
      isPrimary: photo.isPrimary,
      order: photo.order,
    }));
}

/** O motivo da rejeição só interessa enquanto o imóvel está rejeitado. */
function rejectionOf(property: {
  status: string;
  rejectionReason: string | null;
}): string | null {
  return property.status === 'REJECTED' ? property.rejectionReason : null;
}

export class PropertyPresenter {
  /** O cartão da pesquisa: localização à zona, sem morada. */
  static toListItem(property: PropertyListEntity) {
    const photos = sortedPhotos(property.photos);

    return {
      id: property.id,
      title: property.title,
      type: property.type,
      rentalMode: property.rentalMode,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      areaM2: property.areaM2,
      furnished: property.furnished,
      maxGuests: property.maxGuests,
      amenities: property.amenities,
      city: property.city,
      neighbourhood: property.neighbourhood,
      latitude: approximateCoordinate(property.latitude),
      longitude: approximateCoordinate(property.longitude),
      pricePerNight: toNumber(property.pricePerNight),
      cleaningFee: toNumber(property.cleaningFee),
      monthlyRent: toNumber(property.monthlyRent),
      status: property.status,
      totalRating: toNumber(property.totalRating),
      totalReviews: property.totalReviews,
      totalStays: property._count?.stays ?? 0,
      image: photos[0]?.url ?? null,
      photos,
      owner: {
        id: property.owner.id,
        name: property.owner.name,
        avatarUrl: property.owner.avatarUrl,
      },
      createdAt: property.createdAt,
    };
  }

  /** O imóvel nas listas do dono e do admin: com a morada e o motivo da rejeição. */
  static toOwnerListItem(
    property: PropertyListEntity & {
      address: string;
      rejectionReason: string | null;
    },
  ) {
    return {
      ...this.toListItem(property),
      latitude: toNumber(property.latitude),
      longitude: toNumber(property.longitude),
      address: property.address,
      rejectionReason: rejectionOf(property),
    };
  }

  static toDetails(property: PropertyDetailsEntity, viewer: PropertyViewer) {
    return {
      ...this.toListItem(property),
      description: property.description,
      // A morada é privada: sai a null a quem ainda não tem direito a ela.
      address: viewer.seesAddress ? property.address : null,
      latitude: viewer.manages
        ? toNumber(property.latitude)
        : approximateCoordinate(property.latitude),
      longitude: viewer.manages
        ? toNumber(property.longitude)
        : approximateCoordinate(property.longitude),
      stayDeposit: toNumber(property.stayDeposit),
      minNights: property.minNights,
      checkInTime: property.checkInTime,
      checkOutTime: property.checkOutTime,
      depositMonths: property.depositMonths,
      advanceMonths: property.advanceMonths,
      minLeaseMonths: property.minLeaseMonths,
      utilitiesIncluded: property.utilitiesIncluded,
      availableFrom: property.availableFrom,
      rejectionReason: viewer.manages ? rejectionOf(property) : null,
      updatedAt: property.updatedAt,
      owner: {
        id: property.owner.id,
        name: property.owner.name,
        avatarUrl: property.owner.avatarUrl,
        bio: property.owner.bio ?? null,
        totalRating: toNumber(property.owner.providerRating),
        totalReviews: property.owner.providerReviews ?? 0,
      },
    };
  }
}
