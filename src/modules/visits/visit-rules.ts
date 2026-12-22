import { VisitStatus } from '@prisma/client';

import {
  BUSINESS_UTC_OFFSET_HOURS,
  VISIT_FIRST_HOUR,
  VISIT_LAST_HOUR,
  VISIT_MAX_DAYS_AHEAD,
  VISIT_MIN_LEAD_HOURS,
  VISIT_PAYMENT_CUTOFF_HOURS,
  VISIT_PAYMENT_WINDOW_HOURS,
  VISIT_REPORT_WINDOW_HOURS,
} from '../../shared/constants/policy';

const HOUR_MS = 60 * 60 * 1000;

/** Visitas que ainda ocupam o cliente e o dono: uma por cliente e casa. */
export const OPEN_VISIT_STATUSES: VisitStatus[] = [
  VisitStatus.AWAITING_PAYMENT,
  VisitStatus.REQUESTED,
  VisitStatus.CONFIRMED,
  VisitStatus.NO_SHOW_REPORTED,
];

/** Com a visita marcada pelo dono, o cliente vê a morada e o telefone. */
export const ADDRESS_VISIBLE_VISIT_STATUSES: VisitStatus[] = [
  VisitStatus.CONFIRMED,
  VisitStatus.NO_SHOW_REPORTED,
  VisitStatus.COMPLETED,
];

/** A hora em Moçambique (0–23) de um instante. */
function businessHourOf(date: Date): number {
  return (date.getUTCHours() + BUSINESS_UTC_OFFSET_HOURS) % 24;
}

/**
 * O que está errado na hora proposta, ou null se serve: com antecedência
 * mínima, até VISIT_MAX_DAYS_AHEAD dias, e a começar entre as
 * VISIT_FIRST_HOUR e as VISIT_LAST_HOUR de Moçambique.
 */
export function visitTimeProblem(scheduledFor: Date, now: Date): string | null {
  if (Number.isNaN(scheduledFor.getTime())) {
    return 'A data da visita não é válida.';
  }
  if (scheduledFor.getTime() < now.getTime() + VISIT_MIN_LEAD_HOURS * HOUR_MS) {
    return `A visita tem de ser marcada com pelo menos ${VISIT_MIN_LEAD_HOURS} horas de antecedência.`;
  }
  if (
    scheduledFor.getTime() >
    now.getTime() + VISIT_MAX_DAYS_AHEAD * 24 * HOUR_MS
  ) {
    return `A visita tem de ser nos próximos ${VISIT_MAX_DAYS_AHEAD} dias.`;
  }
  const hour = businessHourOf(scheduledFor);
  if (hour < VISIT_FIRST_HOUR || hour >= VISIT_LAST_HOUR) {
    return `As visitas começam entre as ${VISIT_FIRST_HOUR}h e as ${VISIT_LAST_HOUR}h.`;
  }
  return null;
}

/**
 * Até quando a taxa pode ser paga: VISIT_PAYMENT_WINDOW_HOURS depois do
 * pedido, mas nunca depois de VISIT_PAYMENT_CUTOFF_HOURS antes da hora, para
 * o dono ter tempo de responder.
 */
export function visitPaymentDeadline(now: Date, scheduledFor: Date): Date {
  const window = now.getTime() + VISIT_PAYMENT_WINDOW_HOURS * HOUR_MS;
  const cutoff = scheduledFor.getTime() - VISIT_PAYMENT_CUTOFF_HOURS * HOUR_MS;
  return new Date(Math.min(window, cutoff));
}

/** Até quando o cliente pode dizer que o dono não apareceu. */
export function visitReportDeadline(scheduledFor: Date): Date {
  return new Date(scheduledFor.getTime() + VISIT_REPORT_WINDOW_HOURS * HOUR_MS);
}
