/** A categoria de um anúncio, como aparece dentro dele. */
export class CategoryRef {
  id!: string;

  name!: string;

  slug!: string;
}

/** Uma foto dentro de um anúncio. */
export class ListingPhoto {
  url!: string;

  /** A foto de capa. */
  isPrimary!: boolean;

  order!: number;
}

/** Uma foto acabada de carregar, com o identificador para a gerir. */
export class UploadedPhoto extends ListingPhoto {
  id!: string;
}

export class PrimaryPhoto {
  id!: string;

  isPrimary!: boolean;
}

/** Quem publica o anúncio, com a avaliação que tem como prestador. */
export class ListingProvider {
  id!: string;

  name!: string;

  avatarUrl!: string | null;

  bio!: string | null;

  /** Média das avaliações recebidas. Null sem avaliações. */
  totalRating!: number | null;

  totalReviews!: number;
}
