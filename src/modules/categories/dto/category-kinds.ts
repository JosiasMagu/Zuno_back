import { CategoryKind } from '@prisma/client';

/**
 * Equipamentos e serviços não partilham categorias: cada lado tem as suas,
 * para os menus não se misturarem. BOTH fica no enum só pelas linhas antigas.
 */
export const SINGLE_CATEGORY_KINDS = [
  CategoryKind.EQUIPMENT,
  CategoryKind.SERVICE,
] as const;

export const CATEGORY_KIND_MESSAGE =
  'Escolha se a categoria é de equipamentos ou de serviços (não pode ser das duas).';
