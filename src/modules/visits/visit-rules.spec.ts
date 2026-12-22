import {
  visitPaymentDeadline,
  visitReportDeadline,
  visitTimeProblem,
} from './visit-rules';

/** Um instante a uma hora de Moçambique (UTC+2). */
const maputo = (iso: string) => new Date(`${iso}+02:00`);

describe('visit rules', () => {
  const now = maputo('2026-12-22T09:00:00');

  describe('visitTimeProblem', () => {
    it('accepts a visit in business hours, far enough ahead', () => {
      expect(visitTimeProblem(maputo('2026-12-23T10:30:00'), now)).toBeNull();
    });

    it('accepts the first hour and refuses the last', () => {
      expect(visitTimeProblem(maputo('2026-12-23T07:00:00'), now)).toBeNull();
      expect(visitTimeProblem(maputo('2026-12-23T18:30:00'), now)).toBeNull();
      expect(visitTimeProblem(maputo('2026-12-23T19:00:00'), now)).toMatch(
        /entre as 7h e as 19h/,
      );
    });

    it('refuses a visit at night', () => {
      expect(visitTimeProblem(maputo('2026-12-23T05:00:00'), now)).toMatch(
        /entre as/,
      );
    });

    it('refuses a visit too soon', () => {
      expect(visitTimeProblem(maputo('2026-12-22T11:00:00'), now)).toMatch(
        /3 horas/,
      );
    });

    it('refuses a visit too far ahead', () => {
      expect(visitTimeProblem(maputo('2027-02-01T10:00:00'), now)).toMatch(
        /30 dias/,
      );
    });

    it('refuses an invalid date', () => {
      expect(visitTimeProblem(new Date('nope'), now)).toMatch(/válida/);
    });
  });

  describe('visitPaymentDeadline', () => {
    it('gives 24 hours when the visit is far away', () => {
      expect(visitPaymentDeadline(now, maputo('2026-12-28T10:00:00'))).toEqual(
        maputo('2026-12-23T09:00:00'),
      );
    });

    it('ends an hour before a visit that is sooner', () => {
      expect(visitPaymentDeadline(now, maputo('2026-12-22T15:00:00'))).toEqual(
        maputo('2026-12-22T14:00:00'),
      );
    });
  });

  it('lets the client report for 24 hours after the visit', () => {
    expect(visitReportDeadline(maputo('2026-12-23T10:00:00'))).toEqual(
      maputo('2026-12-24T10:00:00'),
    );
  });
});
