import { BadRequestException } from '@nestjs/common';
import { BookingStatus, Prisma } from '@prisma/client';

import { calculatePlatformFee } from '../../shared/constants/fees';
import {
  BUSINESS_UTC_OFFSET_HOURS,
  CANCELLATION_FREE_WINDOW_HOURS,
  DEPOSIT_CLAIM_WINDOW_HOURS,
  roundMoney,
  STAY_AUTO_RELEASE_HOURS,
  STAY_HOST_RESPONSE_HOURS,
  STAY_MAX_NIGHTS,
  STAY_PAYMENT_WINDOW_HOURS,
} from '../../shared/constants/policy';
import { startOfDay } from '../bookings/booking-occupancy';

/**
 * Regras das estadias curtas que não precisam da base: as noites, o preço e
 * os prazos. Os dias contam-se em Moçambique, como nas reservas de
 * equipamento; as horas de entrada e saída vêm do imóvel.
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Estados em que uma estadia ocupa as suas noites: o dono confirmou-a. Um
 * pedido por confirmar não ocupa nada, por isso vários clientes podem pedir
 * as mesmas noites e o dono escolhe.
 */
export const OCCUPYING_STAY_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.ACTIVE,
  BookingStatus.DISPUTED,
];

/** Estados em que a estadia ainda espera pelo dono ou pelo pagamento. */
export const OPEN_STAY_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
];

/**
 * Estados em que o cliente já tem direito à morada: o dono confirmou e a
 * estadia não foi cancelada nem expirou.
 */
export const ADDRESS_VISIBLE_STAY_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.ACTIVE,
  BookingStatus.DISPUTED,
  BookingStatus.COMPLETED,
];

/** As noites de uma estadia: do dia de entrada ao dia de saída, que já não conta. */
export interface StayNights {
  checkIn: Date;
  checkOut: Date;
  nights: number;
}

export interface StayPrice {
  /** Só as noites. */
  rentalAmount: number;
  cleaningFee: number;
  depositAmount: number;
  /** A comissão da Zuno sobre as noites e a limpeza, paga pelo dono. */
  platformFee: number;
  /** O que o cliente paga: noites, limpeza e caução. */
  totalAmount: number;
}

/** HH:mm, das 00:00 às 23:59. */
export const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Filtro das estadias que ocupam pelo menos uma das noites de `period`. A
 * noite de saída de uma estadia pode ser a de entrada da seguinte.
 */
export function staysOccupying(period: {
  checkIn: Date;
  checkOut: Date;
}): Prisma.StayWhereInput {
  return {
    status: { in: OCCUPYING_STAY_STATUSES },
    checkIn: { lt: period.checkOut },
    checkOut: { gt: period.checkIn },
  };
}

/**
 * Converte as datas pedidas em dias de Moçambique e conta as noites. O dia
 * de entrada não pode ser no passado e o de saída tem de vir depois.
 */
export function resolveStayNights(
  checkIn: string | Date,
  checkOut: string | Date,
  now: Date = new Date(),
): StayNights {
  const requestedIn = new Date(checkIn);
  const requestedOut = new Date(checkOut);

  if (
    Number.isNaN(requestedIn.getTime()) ||
    Number.isNaN(requestedOut.getTime())
  ) {
    throw new BadRequestException('Datas inválidas.');
  }

  const inDay = startOfDay(requestedIn);
  const outDay = startOfDay(requestedOut);

  if (inDay < startOfDay(now)) {
    throw new BadRequestException('O dia de entrada não pode ser no passado.');
  }

  if (outDay <= inDay) {
    throw new BadRequestException(
      'O dia de saída tem de ser depois do dia de entrada.',
    );
  }

  const nights = Math.round((outDay.getTime() - inDay.getTime()) / DAY_MS);

  if (nights > STAY_MAX_NIGHTS) {
    throw new BadRequestException(
      `Uma estadia não pode ter mais de ${STAY_MAX_NIGHTS} noites.`,
    );
  }

  return { checkIn: inDay, checkOut: outDay, nights };
}

/** A hora `time` (HH:mm, de Moçambique) do dia que começa em `day`. */
export function atBusinessTime(day: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);

  return new Date(day.getTime() + hours * HOUR_MS + minutes * MINUTE_MS);
}

/**
 * O preço de uma estadia, calculado no servidor. As contas fazem-se em
 * decimal, como o resto do dinheiro.
 */
export function priceStay(
  property: {
    pricePerNight: Prisma.Decimal | number;
    cleaningFee?: Prisma.Decimal | number | null;
    stayDeposit?: Prisma.Decimal | number | null;
  },
  nights: number,
): StayPrice {
  const rentalAmount = roundMoney(
    new Prisma.Decimal(property.pricePerNight).mul(nights).toNumber(),
  );
  const cleaningFee = roundMoney(Number(property.cleaningFee ?? 0));
  const depositAmount = roundMoney(Number(property.stayDeposit ?? 0));
  const platformFee = calculatePlatformFee(
    new Prisma.Decimal(rentalAmount).plus(cleaningFee).toNumber(),
  );

  return {
    rentalAmount,
    cleaningFee,
    depositAmount,
    platformFee,
    totalAmount: roundMoney(
      new Prisma.Decimal(rentalAmount)
        .plus(cleaningFee)
        .plus(depositAmount)
        .toNumber(),
    ),
  };
}

function earliest(a: Date, b: Date): Date {
  return a < b ? a : b;
}

function latest(a: Date, b: Date): Date {
  return a > b ? a : b;
}

/** Até quando o dono confirma ou recusa: o prazo normal, ou a hora de entrada se chegar antes. */
export function hostResponseDeadline(createdAt: Date, checkInAt: Date): Date {
  return earliest(
    new Date(createdAt.getTime() + STAY_HOST_RESPONSE_HOURS * HOUR_MS),
    checkInAt,
  );
}

/** Até quando a estadia confirmada pode ser paga: o prazo normal, ou a hora de entrada se chegar antes. */
export function stayPaymentDeadline(confirmedAt: Date, checkInAt: Date): Date {
  return earliest(
    new Date(confirmedAt.getTime() + STAY_PAYMENT_WINDOW_HOURS * HOUR_MS),
    checkInAt,
  );
}

/**
 * A partir de quando o pagamento sai sozinho para o dono: um prazo depois da
 * hora de entrada, ou da entrada do dinheiro se esta foi mais tarde.
 */
export function stayAutoReleaseAt(checkInAt: Date, heldAt: Date | null): Date {
  return new Date(
    latest(checkInAt, heldAt ?? checkInAt).getTime() +
      STAY_AUTO_RELEASE_HOURS * HOUR_MS,
  );
}

/**
 * Até quando o dono pode reclamar a caução. A janela conta da hora de saída
 * ou da confirmação das chaves, o que for mais tarde: uma estadia curta,
 * libertada tarde, não chega ao dono com a janela fechada.
 */
export function stayDepositClaimDeadline(stay: {
  checkOutAt: Date;
  checkInConfirmedAt: Date | null;
}): Date {
  const windowStart = latest(
    stay.checkOutAt,
    stay.checkInConfirmedAt ?? stay.checkOutAt,
  );

  return new Date(windowStart.getTime() + DEPOSIT_CLAIM_WINDOW_HOURS * HOUR_MS);
}

/** O cliente cancela a menos do prazo gratuito da hora de entrada. */
export function isLateClientCancellation(
  checkInAt: Date,
  now: Date = new Date(),
): boolean {
  return (
    checkInAt.getTime() - now.getTime() <
    CANCELLATION_FREE_WINDOW_HOURS * HOUR_MS
  );
}

/**
 * O novo dia de saída de quem sai antes do fim: hoje (meia-noite de
 * Moçambique), mas nunca antes da primeira noite. As noites a partir de hoje
 * voltam a estar livres.
 */
export function earlyCheckOutDay(checkIn: Date, now: Date = new Date()): Date {
  const today = startOfDay(now);
  const firstNightEnds = new Date(startOfDay(checkIn).getTime() + DAY_MS);

  return today > firstNightEnds ? today : firstNightEnds;
}

/**
 * A hora de saída de quem sai antes do fim: agora, mas sempre depois da hora
 * de entrada (quem confirmou as chaves cedo pode sair antes dela).
 */
export function earlyCheckOutAt(checkInAt: Date, now: Date = new Date()): Date {
  const justAfterCheckIn = new Date(checkInAt.getTime() + MINUTE_MS);

  return now > justAfterCheckIn ? now : justAfterCheckIn;
}

/**
 * A estadia está a decorrer, para o botão de emergência e para mostrar o
 * telefone do dono ao hóspede: com as chaves confirmadas, ou paga e já no dia
 * de entrada (quem chega e não consegue entrar também precisa dele), até à
 * hora de saída. Quem já saiu mais cedo deixa de estar.
 */
export function isStayUnderway(
  stay: {
    status: BookingStatus;
    checkIn: Date;
    checkOutAt: Date;
    leftEarlyAt?: Date | null;
    paymentHeld: boolean;
  },
  now: Date = new Date(),
): boolean {
  if (stay.leftEarlyAt || now >= stay.checkOutAt) return false;
  if (stay.status === BookingStatus.ACTIVE) return true;

  return (
    stay.status === BookingStatus.CONFIRMED &&
    stay.paymentHeld &&
    now >= startOfDay(stay.checkIn)
  );
}

/** O dia `date` (meia-noite de Moçambique) como YYYY-MM-DD. */
export function businessDateKey(date: Date): string {
  const businessMidnight = startOfDay(date);
  // A meia-noite de Moçambique cai no dia anterior em UTC: somar o desvio
  // devolve o dia certo.
  const shifted = new Date(
    businessMidnight.getTime() + BUSINESS_UTC_OFFSET_HOURS * HOUR_MS,
  );

  return shifted.toISOString().slice(0, 10);
}

/**
 * As noites de `stays` que caem dentro de `range`, como YYYY-MM-DD e sem
 * repetidos. É o que o calendário de um imóvel mostra como ocupado.
 */
export function occupiedNights(
  stays: Array<{ checkIn: Date; checkOut: Date }>,
  range: { from: Date; to: Date },
): string[] {
  const nights = new Set<string>();

  for (const stay of stays) {
    const start = latest(stay.checkIn, range.from).getTime();
    const end = earliest(stay.checkOut, range.to).getTime();

    for (let night = start; night < end; night += DAY_MS) {
      nights.add(businessDateKey(new Date(night)));
    }
  }

  return [...nights].sort();
}
