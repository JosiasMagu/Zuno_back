import { UserRole } from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';

/** A conta de quem está autenticado. */
export class AccountProfile {
  id!: string;

  name!: string;

  phone!: string;

  email!: string | null;

  @ApiEnum(UserRole, 'UserRole')
  role!: UserRole;

  /** O telefone da conta foi confirmado com um código. */
  isVerified!: boolean;

  /** False numa conta suspensa. */
  isActive!: boolean;

  avatarUrl!: string | null;

  bio!: string | null;

  /** O número M-Pesa onde a pessoa quer receber. */
  payoutMsisdn!: string | null;

  createdAt!: Date;

  updatedAt?: Date;
}

/**
 * A conta com as duas notas. `totalRating` e `totalReviews` são a nota como
 * prestador, a que a app mostra ao lado dos anúncios. A nota como cliente
 * sai à parte.
 */
export class MyProfile extends AccountProfile {
  totalRating!: number | null;

  totalReviews!: number;

  clientRating!: number | null;

  clientReviews!: number;
}

/** O que qualquer pessoa pode ver de uma conta. */
export class PublicProfile {
  id!: string;

  name!: string;

  avatarUrl!: string | null;

  bio!: string | null;

  @ApiEnum(UserRole, 'UserRole')
  role!: UserRole;

  /** A nota como prestador. Null sem avaliações. */
  totalRating!: number | null;

  totalReviews!: number;

  /** A nota como cliente. Null sem avaliações. */
  clientRating!: number | null;

  clientReviews!: number;

  createdAt!: Date;
}
