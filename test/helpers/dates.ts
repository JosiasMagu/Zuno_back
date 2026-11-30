import { startOfDay } from '../../src/modules/bookings/booking-occupancy';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Meio-dia do dia que fica a `days` dias de hoje, no calendário de
 * Moçambique, que é o das reservas. Contado pelo relógio de quem corre os
 * testes, um servidor em UTC entre as 22h e a meia-noite pedia «amanhã» e
 * recebia o hoje de Maputo.
 */
export function noonInDays(days: number): string {
  const today = startOfDay(new Date()).getTime();

  return new Date(today + days * DAY_MS + DAY_MS / 2).toISOString();
}
