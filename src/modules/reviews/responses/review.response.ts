import { ReviewAuthorRole } from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';
import { UserRef } from '../../users/responses/user-ref.response';

/** Uma avaliação deixada depois de uma reserva. */
export class ReviewItem {
  id!: string;

  /** Preenchido numa avaliação de aluguer. */
  bookingId!: string | null;

  /** Preenchido numa avaliação de serviço. */
  serviceBookingId!: string | null;

  /** Em que papel o autor avaliou. */
  @ApiEnum(ReviewAuthorRole, 'ReviewAuthorRole')
  authorRole!: ReviewAuthorRole;

  /** De 1 a 5. */
  rating!: number;

  comment!: string | null;

  createdAt!: Date;

  author!: UserRef;

  /** Quem foi avaliado. */
  targetId!: string;
}

/** Se quem pergunta pode avaliar a reserva, e em que papel. */
export class ReviewEligibility {
  canReview!: boolean;

  /** Porque não pode. Só vem quando `canReview` é false. */
  reason?: string;

  /** O papel em que avalia. Só vem quando `canReview` é true. */
  role?: 'CLIENT' | 'PROVIDER';
}
