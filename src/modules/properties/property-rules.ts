import { BadRequestException } from '@nestjs/common';
import { PropertyRentalMode, PropertyStatus } from '@prisma/client';

/**
 * Regras dos imóveis que não precisam da base: o que cada modo exige, quando
 * uma edição volta à revisão e o que o interruptor do dono faz.
 */

export function offersShortStay(mode: PropertyRentalMode): boolean {
  return (
    mode === PropertyRentalMode.SHORT_STAY || mode === PropertyRentalMode.BOTH
  );
}

export function offersLongTerm(mode: PropertyRentalMode): boolean {
  return (
    mode === PropertyRentalMode.LONG_TERM || mode === PropertyRentalMode.BOTH
  );
}

/**
 * Os modos de anúncio que o filtro `mode` da pesquisa apanha. Quem procura
 * estadias vê também os imóveis disponíveis nos dois modos.
 */
export function rentalModesFor(mode: PropertyRentalMode): PropertyRentalMode[] {
  switch (mode) {
    case PropertyRentalMode.SHORT_STAY:
      return [PropertyRentalMode.SHORT_STAY, PropertyRentalMode.BOTH];
    case PropertyRentalMode.LONG_TERM:
      return [PropertyRentalMode.LONG_TERM, PropertyRentalMode.BOTH];
    default:
      return [PropertyRentalMode.BOTH];
  }
}

/** Os termos de um anúncio de que depende cada modo. */
export interface PropertyTerms {
  rentalMode: PropertyRentalMode;
  pricePerNight?: unknown;
  maxGuests?: unknown;
  monthlyRent?: unknown;
  advanceMonths?: unknown;
}

const present = (value: unknown) => value !== null && value !== undefined;

/** Os campos que faltam ao anúncio para o modo escolhido. Vazio quando está completo. */
export function missingTermsFor(terms: PropertyTerms): string[] {
  const missing: string[] = [];

  if (offersShortStay(terms.rentalMode)) {
    if (!present(terms.pricePerNight)) missing.push('pricePerNight');
    if (!present(terms.maxGuests)) missing.push('maxGuests');
  }

  if (offersLongTerm(terms.rentalMode)) {
    if (!present(terms.monthlyRent)) missing.push('monthlyRent');
    if (!present(terms.advanceMonths)) missing.push('advanceMonths');
  }

  return missing;
}

const MODE_LABEL: Record<PropertyRentalMode, string> = {
  [PropertyRentalMode.SHORT_STAY]: 'estadia curta',
  [PropertyRentalMode.LONG_TERM]: 'arrendamento',
  [PropertyRentalMode.BOTH]: 'estadia curta e arrendamento',
};

export function assertTermsComplete(terms: PropertyTerms): void {
  const missing = missingTermsFor(terms);

  if (missing.length > 0) {
    throw new BadRequestException(
      `O modo ${MODE_LABEL[terms.rentalMode]} exige ${missing.join(', ')}.`,
    );
  }
}

/** O que um admin aprovou. Mudá-lo, ou juntar fotos, devolve o imóvel à revisão. */
export const MODERATED_PROPERTY_FIELDS: readonly string[] = [
  'title',
  'description',
  'type',
];

export interface PropertyEdit {
  status: PropertyStatus;
  /** O admin modera, por isso o que edita não volta à revisão. */
  byAdmin: boolean;
  /** A edição muda alguma coisa no anúncio. */
  changed: boolean;
  /** A edição muda o que um admin aprovou. */
  moderatedContentChanged: boolean;
}

/**
 * O imóvel volta à revisão depois desta edição?
 *
 * Como nos outros anúncios: um rejeitado volta sempre que o dono lhe muda
 * alguma coisa, e um aprovado só quando muda o conteúdo aprovado. Ao
 * contrário do equipamento, um dono verificado não dispensa a revisão: todo
 * o imóvel passa por um admin. Um imóvel pausado ou arrendado também volta,
 * para não sair da pausa com conteúdo que ninguém viu.
 */
export function propertyReturnsToReview(edit: PropertyEdit): boolean {
  if (edit.byAdmin) {
    return false;
  }

  if (edit.status === PropertyStatus.REJECTED) {
    return edit.changed;
  }

  const approved: PropertyStatus[] = [
    PropertyStatus.ACTIVE,
    PropertyStatus.PAUSED,
    PropertyStatus.RENTED,
  ];

  return approved.includes(edit.status) && edit.moderatedContentChanged;
}

/**
 * O estado a guardar para depois da revisão. Um imóvel que o dono tinha
 * tirado da pesquisa (pausado ou arrendado) volta assim, e não activo.
 */
export function statusToRestoreAfterReview(
  status: PropertyStatus,
): PropertyStatus | null {
  return status === PropertyStatus.PAUSED || status === PropertyStatus.RENTED
    ? status
    : null;
}

/**
 * O que o interruptor do dono faz: activo pausa, pausado volta a activo, e um
 * imóvel arrendado volta a estar disponível quando a casa fica livre. Null
 * quando o estado não se alterna.
 */
export function toggledStatus(status: PropertyStatus): PropertyStatus | null {
  switch (status) {
    case PropertyStatus.ACTIVE:
      return PropertyStatus.PAUSED;
    case PropertyStatus.PAUSED:
    case PropertyStatus.RENTED:
      return PropertyStatus.ACTIVE;
    default:
      return null;
  }
}

/**
 * Uma estadia já pedida segue em frente enquanto o imóvel estiver aprovado,
 * em revisão depois de uma edição, ou pausado pelo dono. Rejeitado, arrendado
 * ou removido, já não se confirma.
 */
export function propertyCarriesOnStays(status: PropertyStatus): boolean {
  const carriesOn: PropertyStatus[] = [
    PropertyStatus.ACTIVE,
    PropertyStatus.PENDING_REVIEW,
    PropertyStatus.PAUSED,
  ];

  return carriesOn.includes(status);
}
