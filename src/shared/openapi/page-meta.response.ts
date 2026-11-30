/** A posição de uma página dentro de uma lista paginada. */
export class PageMeta {
  /** @example 1 */
  page!: number;

  /** @example 10 */
  limit!: number;

  /** Quantos itens a lista tem ao todo. */
  total!: number;

  totalPages!: number;

  hasNextPage!: boolean;

  hasPreviousPage!: boolean;
}
