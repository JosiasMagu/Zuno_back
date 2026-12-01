import { BadRequestException } from '@nestjs/common';
import { PropertyRentalMode, PropertyStatus } from '@prisma/client';

import {
  assertTermsComplete,
  missingTermsFor,
  propertyCarriesOnStays,
  propertyReturnsToReview,
  rentalModesFor,
  statusToRestoreAfterReview,
  toggledStatus,
} from './property-rules';

describe('property-rules', () => {
  describe('termos por modo', () => {
    it('estadia curta exige preço por noite e máximo de hóspedes', () => {
      expect(
        missingTermsFor({ rentalMode: PropertyRentalMode.SHORT_STAY }),
      ).toEqual(['pricePerNight', 'maxGuests']);
    });

    it('arrendamento exige renda e meses adiantados', () => {
      expect(
        missingTermsFor({
          rentalMode: PropertyRentalMode.LONG_TERM,
          monthlyRent: 25000,
        }),
      ).toEqual(['advanceMonths']);
    });

    it('os dois modos exigem tudo', () => {
      expect(
        missingTermsFor({
          rentalMode: PropertyRentalMode.BOTH,
          pricePerNight: 3000,
          maxGuests: 4,
          monthlyRent: 25000,
          advanceMonths: 3,
        }),
      ).toEqual([]);
    });

    it('recusa um anúncio incompleto com uma mensagem que diz o que falta', () => {
      expect(() =>
        assertTermsComplete({
          rentalMode: PropertyRentalMode.SHORT_STAY,
          pricePerNight: 3000,
        }),
      ).toThrow(
        new BadRequestException('O modo estadia curta exige maxGuests.'),
      );
    });
  });

  describe('filtro de modo', () => {
    it('quem procura estadias vê também os imóveis nos dois modos', () => {
      expect(rentalModesFor(PropertyRentalMode.SHORT_STAY)).toEqual([
        PropertyRentalMode.SHORT_STAY,
        PropertyRentalMode.BOTH,
      ]);
      expect(rentalModesFor(PropertyRentalMode.LONG_TERM)).toEqual([
        PropertyRentalMode.LONG_TERM,
        PropertyRentalMode.BOTH,
      ]);
      expect(rentalModesFor(PropertyRentalMode.BOTH)).toEqual([
        PropertyRentalMode.BOTH,
      ]);
    });
  });

  describe('revisão depois de uma edição', () => {
    const edit = {
      status: PropertyStatus.ACTIVE,
      byAdmin: false,
      changed: true,
      moderatedContentChanged: true,
    };

    it('mudar o conteúdo aprovado devolve à revisão', () => {
      expect(propertyReturnsToReview(edit)).toBe(true);
    });

    it('mudar o preço não devolve à revisão', () => {
      expect(
        propertyReturnsToReview({ ...edit, moderatedContentChanged: false }),
      ).toBe(false);
    });

    it('um imóvel pausado ou arrendado também volta, para não reabrir com conteúdo que ninguém viu', () => {
      expect(
        propertyReturnsToReview({ ...edit, status: PropertyStatus.PAUSED }),
      ).toBe(true);
      expect(
        propertyReturnsToReview({ ...edit, status: PropertyStatus.RENTED }),
      ).toBe(true);
    });

    it('qualquer mudança num imóvel rejeitado pede nova revisão', () => {
      expect(
        propertyReturnsToReview({
          ...edit,
          status: PropertyStatus.REJECTED,
          moderatedContentChanged: false,
        }),
      ).toBe(true);
    });

    it('o que o admin edita não volta à revisão', () => {
      expect(propertyReturnsToReview({ ...edit, byAdmin: true })).toBe(false);
    });

    it('guarda pausado e arrendado para depois da revisão', () => {
      expect(statusToRestoreAfterReview(PropertyStatus.PAUSED)).toBe(
        PropertyStatus.PAUSED,
      );
      expect(statusToRestoreAfterReview(PropertyStatus.RENTED)).toBe(
        PropertyStatus.RENTED,
      );
      expect(statusToRestoreAfterReview(PropertyStatus.ACTIVE)).toBeNull();
    });
  });

  describe('interruptor do dono', () => {
    it('pausa, reactiva e volta a disponibilizar um arrendado', () => {
      expect(toggledStatus(PropertyStatus.ACTIVE)).toBe(PropertyStatus.PAUSED);
      expect(toggledStatus(PropertyStatus.PAUSED)).toBe(PropertyStatus.ACTIVE);
      expect(toggledStatus(PropertyStatus.RENTED)).toBe(PropertyStatus.ACTIVE);
    });

    it('não mexe num imóvel em revisão, rejeitado ou removido', () => {
      expect(toggledStatus(PropertyStatus.PENDING_REVIEW)).toBeNull();
      expect(toggledStatus(PropertyStatus.REJECTED)).toBeNull();
      expect(toggledStatus(PropertyStatus.DELETED)).toBeNull();
    });
  });

  it('uma estadia já pedida segue com o imóvel em revisão ou pausado, mas não arrendado', () => {
    expect(propertyCarriesOnStays(PropertyStatus.PENDING_REVIEW)).toBe(true);
    expect(propertyCarriesOnStays(PropertyStatus.PAUSED)).toBe(true);
    expect(propertyCarriesOnStays(PropertyStatus.RENTED)).toBe(false);
    expect(propertyCarriesOnStays(PropertyStatus.REJECTED)).toBe(false);
  });
});
