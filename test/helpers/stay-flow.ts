import { randomUUID } from 'crypto';
import request from 'supertest';

import { businessDateKey } from '../../src/modules/stays/stay-rules';
import { authHeader } from './auth';
import {
  assertStatus,
  BookingFlowActors,
  paymentReceipt,
} from './booking-flow';

/**
 * Imóvel de estadia curta: 3500 MZN por noite, 500 de limpeza e 2000 de
 * caução. Numa estadia de 3 noites o cliente paga 10500 + 500 + 2000 e
 * 1100 de taxa (10% das noites e da limpeza): 14100.
 */
export const PRICE_PER_NIGHT = 3500;
export const CLEANING_FEE = 500;
export const STAY_DEPOSIT = 2000;
export const STAY_NIGHTS = 3;
export const STAY_TOTAL = 14100;

const DAY_MS = 24 * 60 * 60 * 1000;

/** O dia de Moçambique daqui a `days` dias, como YYYY-MM-DD. */
export function dayFromToday(days: number): string {
  return businessDateKey(new Date(Date.now() + days * DAY_MS));
}

export const SHORT_STAY_PROPERTY = {
  title: 'Apartamento T2 E2E',
  description:
    'Apartamento mobilado com varanda, perto da marginal. Água e luz estáveis.',
  type: 'APARTMENT',
  rentalMode: 'SHORT_STAY',
  bedrooms: 2,
  bathrooms: 1,
  furnished: true,
  maxGuests: 4,
  amenities: ['WIFI', 'WATER_TANK'],
  city: 'Maputo',
  neighbourhood: 'Sommerschield',
  address: 'Rua da Resistência, 123, 2.º andar',
  latitude: -25.9653123,
  longitude: 32.5892456,
  pricePerNight: PRICE_PER_NIGHT,
  cleaningFee: CLEANING_FEE,
  stayDeposit: STAY_DEPOSIT,
  checkInTime: '14:00',
  checkOutTime: '11:00',
};

/** O provider publica o imóvel e o admin aprova-o. Devolve o id. */
export async function createApprovedProperty(
  actors: BookingFlowActors,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const created = await request(actors.httpServer)
    .post('/api/v1/properties')
    .set(authHeader(actors.provider.accessToken))
    .send({ ...SHORT_STAY_PROPERTY, ...overrides });
  assertStatus('criar imóvel', created, 201);
  const propertyId = created.body.data.id as string;

  const approved = await request(actors.httpServer)
    .patch(`/api/v1/properties/${propertyId}/approve`)
    .set(authHeader(actors.admin.accessToken))
    .send({});
  assertStatus('aprovar imóvel', approved, 200);

  return propertyId;
}

/** Pede uma estadia de `nights` noites a começar daqui a `inDays` dias. */
export function postStay(
  actors: BookingFlowActors,
  propertyId: string,
  options: { inDays: number; nights?: number; token?: string; guests?: number },
) {
  return request(actors.httpServer)
    .post('/api/v1/stays')
    .set(authHeader(options.token ?? actors.client.accessToken))
    .set('Idempotency-Key', randomUUID())
    .send({
      propertyId,
      checkIn: dayFromToday(options.inDays),
      checkOut: dayFromToday(options.inDays + (options.nights ?? STAY_NIGHTS)),
      guests: options.guests ?? 2,
    });
}

/** O cliente pede a estadia. Devolve o id, em estado PENDING. */
export async function requestStay(
  actors: BookingFlowActors,
  propertyId: string,
  options: { inDays: number; nights?: number; token?: string },
): Promise<string> {
  const response = await postStay(actors, propertyId, options);
  assertStatus('pedir estadia', response, 201);

  return response.body.data.id as string;
}

export async function confirmStay(
  actors: BookingFlowActors,
  stayId: string,
): Promise<void> {
  const response = await request(actors.httpServer)
    .patch(`/api/v1/stays/${stayId}/confirm`)
    .set(authHeader(actors.provider.accessToken))
    .send({});
  assertStatus('confirmar estadia', response, 200);
}

/** O cliente inicia o pagamento e o admin dá-o como recebido. Devolve o id. */
export async function holdStayPayment(
  actors: BookingFlowActors,
  stayId: string,
): Promise<string> {
  const initiated = await request(actors.httpServer)
    .post('/api/v1/payments/initiate')
    .set(authHeader(actors.client.accessToken))
    .send({ stayId });
  assertStatus('iniciar pagamento da estadia', initiated, 201);
  const paymentId = initiated.body.data.id as string;

  const held = await request(actors.httpServer)
    .patch(`/api/v1/payments/${paymentId}/mark-held`)
    .set(authHeader(actors.admin.accessToken))
    .send(await paymentReceipt(paymentId));
  assertStatus('marcar pagamento da estadia como retido', held, 200);

  return paymentId;
}

/** Estadia confirmada e paga, à espera da entrada. */
export async function createHeldStay(
  actors: BookingFlowActors,
  options: { inDays: number; propertyOverrides?: Record<string, unknown> },
): Promise<{ propertyId: string; stayId: string; paymentId: string }> {
  const propertyId = await createApprovedProperty(
    actors,
    options.propertyOverrides,
  );
  const stayId = await requestStay(actors, propertyId, {
    inDays: options.inDays,
  });
  await confirmStay(actors, stayId);
  const paymentId = await holdStayPayment(actors, stayId);

  return { propertyId, stayId, paymentId };
}

/** O cliente confirma as chaves (release): a estadia fica ACTIVE. */
export async function checkIn(
  actors: BookingFlowActors,
  paymentId: string,
): Promise<void> {
  const response = await request(actors.httpServer)
    .patch(`/api/v1/payments/${paymentId}/release`)
    .set(authHeader(actors.client.accessToken))
    .send({});
  assertStatus('confirmar as chaves', response, 200);
}
