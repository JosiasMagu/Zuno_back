import { CategoryKind } from '@prisma/client';

import { CategoryRef } from '../../../shared/moderation/listing.response';
import { ApiEnum } from '../../../shared/openapi/api-enum';

/** Uma categoria do catálogo, de equipamentos ou de serviços. */
export class CategoryItem {
  id!: string;

  name!: string;

  slug!: string;

  iconUrl!: string | null;

  @ApiEnum(CategoryKind, 'CategoryKind')
  kind!: CategoryKind;

  isActive!: boolean;

  parentId!: string | null;

  /** A categoria de que esta é subcategoria. */
  parent!: CategoryRef | null;

  createdAt!: Date;

  updatedAt!: Date;
}

export class CategoryChild {
  id!: string;

  name!: string;

  slug!: string;

  isActive!: boolean;
}

/** A categoria com as suas subcategorias. */
export class CategoryDetails extends CategoryItem {
  children!: CategoryChild[];
}
