import { BadRequestException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';

import {
  isStayUnderway,
  earlyCheckOutAt,
  earlyCheckOutDay,
  atBusinessTime,
  businessDateKey,
  hostResponseDeadline,
  isLateClientCancellation,
  occupiedNights,
  priceStay,
  resolveStayNights,
  stayAutoReleaseAt,
  stayDepositClaimDeadline,
  stayPaymentDeadline,
  staysOccupying,
} from './stay-rules';

const HOUR_MS = 60 * 60 * 1000;

/** Meia-noite de Moçambique (UTC+2) do dia `day`. */
const maputoMidnight = (day: string) =>
  new Date(new Date(`${day}T00:00:00.000Z`).getTime() - 2 * HOUR_MS);

describe('stay-rules', () => {
  const NOW = new Date('2026-12-01T10:00:00.000Z'); // 12:00 em Maputo

  describe('isStayUnderway', () => {
    const base = {
      status: BookingStatus.ACTIVE,
      checkIn: maputoMidnight('2026-12-10'),
      checkOutAt: new Date('2026-12-13T09:00:00.000Z'), // 11:00 em Maputo
      leftEarlyAt: null,
      paymentHeld: false,
    };
    const during = new Date('2026-12-11T10:00:00.000Z');

    it('está a decorrer com as chaves confirmadas, até à hora de saída', () => {
      expect(isStayUnderway(base, during)).toBe(true);
      expect(isStayUnderway(base, new Date('2026-12-13T09:30:00.000Z'))).toBe(
        false,
      );
    });

    it('conta já no dia de entrada se estiver paga (quem chega e não consegue entrar)', () => {
      const paid = {
        ...base,
        status: BookingStatus.CONFIRMED,
        paymentHeld: true,
      };
      expect(isStayUnderway(paid, new Date('2026-12-10T08:00:00.000Z'))).toBe(
        true,
      );
      expect(isStayUnderway(paid, new Date('2026-12-09T08:00:00.000Z'))).toBe(
        false,
      );
    });

    it('não conta se ainda não foi paga, nem depois de sair mais cedo', () => {
      expect(
        isStayUnderway({ ...base, status: BookingStatus.CONFIRMED }, during),
      ).toBe(false);
      expect(isStayUnderway({ ...base, leftEarlyAt: during }, during)).toBe(
        false,
      );
    });
  });

  describe('earlyCheckOutAt', () => {
    const checkInAt = new Date('2026-12-05T12:00:00.000Z'); // 14:00 em Maputo

    it('é agora, quando já passou a hora de entrada', () => {
      const now = new Date('2026-12-07T08:00:00.000Z');
      expect(earlyCheckOutAt(checkInAt, now)).toEqual(now);
    });

    it('fica logo a seguir à entrada para quem sai antes dela (chaves confirmadas cedo)', () => {
      const now = new Date('2026-12-04T21:00:00.000Z');
      expect(earlyCheckOutAt(checkInAt, now).getTime()).toBeGreaterThan(
        checkInAt.getTime(),
      );
    });
  });

  describe('earlyCheckOutDay', () => {
    const checkIn = maputoMidnight('2026-12-10');

    it('passa a saída para hoje: as noites a partir de hoje ficam livres', () => {
      const leaving = new Date('2026-12-12T07:30:00.000Z'); // 09:30 em Maputo, 3.º dia

      expect(earlyCheckOutDay(checkIn, leaving)).toEqual(
        maputoMidnight('2026-12-12'),
      );
    });

    it('conta a primeira noite mesmo a quem sai no dia da entrada', () => {
      const leavingSameDay = new Date('2026-12-10T18:00:00.000Z'); // 20:00 em Maputo

      expect(earlyCheckOutDay(checkIn, leavingSameDay)).toEqual(
        maputoMidnight('2026-12-11'),
      );
    });

    it('usa o dia de Moçambique, não o de UTC, perto da meia-noite', () => {
      const justAfterMidnightMaputo = new Date('2026-12-12T22:30:00.000Z'); // 00:30 de 13/12 em Maputo

      expect(earlyCheckOutDay(checkIn, justAfterMidnightMaputo)).toEqual(
        maputoMidnight('2026-12-13'),
      );
    });
  });

  describe('resolveStayNights', () => {
    it('conta as noites entre o dia de entrada e o de saída', () => {
      const nights = resolveStayNights('2026-12-20', '2026-12-23', NOW);

      expect(nights).toEqual({
        checkIn: maputoMidnight('2026-12-20'),
        checkOut: maputoMidnight('2026-12-23'),
        nights: 3,
      });
    });

    it('aceita entrar hoje', () => {
      expect(resolveStayNights('2026-12-01', '2026-12-02', NOW).nights).toBe(1);
    });

    it('recusa um dia de entrada no passado', () => {
      expect(() => resolveStayNights('2026-11-30', '2026-12-02', NOW)).toThrow(
        'O dia de entrada não pode ser no passado.',
      );
    });

    it('recusa sair no mesmo dia em que entra', () => {
      expect(() => resolveStayNights('2026-12-20', '2026-12-20', NOW)).toThrow(
        BadRequestException,
      );
    });

    it('recusa mais de 90 noites', () => {
      expect(() => resolveStayNights('2026-12-02', '2027-03-03', NOW)).toThrow(
        'Uma estadia não pode ter mais de 90 noites.',
      );
    });

    it('recusa datas inválidas', () => {
      expect(() => resolveStayNights('amanhã', '2026-12-03', NOW)).toThrow(
        'Datas inválidas.',
      );
    });
  });

  describe('atBusinessTime', () => {
    it('põe a hora de Moçambique no dia', () => {
      const at = atBusinessTime(maputoMidnight('2026-12-20'), '14:00');

      // 14:00 em Maputo são 12:00 UTC.
      expect(at.toISOString()).toBe('2026-12-20T12:00:00.000Z');
    });
  });

  describe('priceStay', () => {
    it('cobra as noites, a limpeza e a caução, e a comissão fica fora do total', () => {
      expect(
        priceStay(
          { pricePerNight: 3500, cleaningFee: 500, stayDeposit: 2000 },
          3,
        ),
      ).toEqual({
        rentalAmount: 10500,
        cleaningFee: 500,
        depositAmount: 2000,
        platformFee: 1100,
        totalAmount: 13000,
      });
    });

    it('sem limpeza nem caução, cobra só as noites', () => {
      expect(priceStay({ pricePerNight: 1000.1 }, 3)).toEqual({
        rentalAmount: 3000.3,
        cleaningFee: 0,
        depositAmount: 0,
        platformFee: 300.03,
        totalAmount: 3000.3,
      });
    });
  });

  describe('prazos', () => {
    const checkInAt = new Date('2026-12-20T12:00:00.000Z');

    it('o dono tem 24 horas para responder', () => {
      expect(hostResponseDeadline(NOW, checkInAt)).toEqual(
        new Date(NOW.getTime() + 24 * HOUR_MS),
      );
    });

    it('o prazo do dono acaba à hora de entrada, se esta chegar antes', () => {
      const soon = new Date(NOW.getTime() + 5 * HOUR_MS);

      expect(hostResponseDeadline(NOW, soon)).toEqual(soon);
    });

    it('o cliente tem 24 horas para pagar, ou até à entrada', () => {
      expect(stayPaymentDeadline(NOW, checkInAt)).toEqual(
        new Date(NOW.getTime() + 24 * HOUR_MS),
      );

      const soon = new Date(NOW.getTime() + 3 * HOUR_MS);
      expect(stayPaymentDeadline(NOW, soon)).toEqual(soon);
    });

    it('o pagamento sai sozinho 24 horas depois da entrada', () => {
      expect(stayAutoReleaseAt(checkInAt, null)).toEqual(
        new Date(checkInAt.getTime() + 24 * HOUR_MS),
      );
    });

    it('quem pagou depois da entrada tem as 24 horas a contar do pagamento', () => {
      const heldAt = new Date(checkInAt.getTime() + 6 * HOUR_MS);

      expect(stayAutoReleaseAt(checkInAt, heldAt)).toEqual(
        new Date(heldAt.getTime() + 24 * HOUR_MS),
      );
    });

    it('a caução reclama-se até 48 horas depois da saída', () => {
      const checkOutAt = new Date('2026-12-23T09:00:00.000Z');

      expect(
        stayDepositClaimDeadline({ checkOutAt, checkInConfirmedAt: null }),
      ).toEqual(new Date(checkOutAt.getTime() + 48 * HOUR_MS));
    });

    it('ou depois das chaves confirmadas, se isso foi mais tarde', () => {
      const checkOutAt = new Date('2026-12-23T09:00:00.000Z');
      const checkInConfirmedAt = new Date('2026-12-24T09:00:00.000Z');

      expect(
        stayDepositClaimDeadline({ checkOutAt, checkInConfirmedAt }),
      ).toEqual(new Date(checkInConfirmedAt.getTime() + 48 * HOUR_MS));
    });

    it('cancelar a menos de 48 horas da entrada é tardio', () => {
      expect(
        isLateClientCancellation(new Date(NOW.getTime() + 47 * HOUR_MS), NOW),
      ).toBe(true);
      expect(
        isLateClientCancellation(new Date(NOW.getTime() + 49 * HOUR_MS), NOW),
      ).toBe(false);
    });
  });

  describe('ocupação', () => {
    it('só as estadias confirmadas ocupam noites, e a saída de uma pode ser a entrada da seguinte', () => {
      const period = {
        checkIn: maputoMidnight('2026-12-20'),
        checkOut: maputoMidnight('2026-12-23'),
      };

      expect(staysOccupying(period)).toEqual({
        status: {
          in: [
            BookingStatus.CONFIRMED,
            BookingStatus.ACTIVE,
            BookingStatus.DISPUTED,
          ],
        },
        checkIn: { lt: period.checkOut },
        checkOut: { gt: period.checkIn },
      });
    });

    it('lista as noites ocupadas dentro do intervalo, sem repetidos', () => {
      const nights = occupiedNights(
        [
          {
            checkIn: maputoMidnight('2026-12-19'),
            checkOut: maputoMidnight('2026-12-22'),
          },
          {
            checkIn: maputoMidnight('2026-12-21'),
            checkOut: maputoMidnight('2026-12-23'),
          },
        ],
        {
          from: maputoMidnight('2026-12-20'),
          to: maputoMidnight('2027-01-01'),
        },
      );

      expect(nights).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    });

    it('escreve o dia de Moçambique, e não o de UTC', () => {
      expect(businessDateKey(maputoMidnight('2026-12-20'))).toBe('2026-12-20');
      // 23:30 de dia 20 em Maputo ainda é dia 20.
      expect(businessDateKey(new Date('2026-12-20T21:30:00.000Z'))).toBe(
        '2026-12-20',
      );
    });
  });
});
