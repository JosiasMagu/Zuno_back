import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp } from './helpers/app';
import { authHeader } from './helpers/auth';
import {
  BookingFlowActors,
  confirmBooking,
  createApprovedEquipment,
  createBooking,
  holdPayment,
  resetBookingFlow,
} from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import { readOutflows } from './helpers/escrow-state';
import { expectMoneyReconciles } from './helpers/reconciliation';

// Aluguer de 4500 com depósito de 5000. Com as boas-vindas o cliente paga
// 9275 em vez de 9500; o provider recebe os mesmos 4050 e a Zuno fica com 225.
describe('Welcome offer E2E', () => {
  let app: INestApplication;
  let actors: BookingFlowActors;
  const prisma = () => getTestPrisma();

  beforeAll(async () => {
    process.env.WELCOME_OFFER_ENABLED = 'true';
    app = await createTestApp();
  }, 30000);

  beforeEach(async () => {
    actors = await resetBookingFlow(app);
  });

  afterEach(() => expectMoneyReconciles(app));

  afterAll(async () => {
    process.env.WELCOME_OFFER_ENABLED = 'false';
    await app.close();
    await disconnectTestPrisma();
  });

  const readBooking = (id: string) =>
    prisma().booking.findUniqueOrThrow({ where: { id } });

  async function isEligible(): Promise<boolean> {
    const response = await request(actors.httpServer)
      .get('/api/v1/users/me/welcome-offer')
      .set(authHeader(actors.client.accessToken))
      .expect(200);
    expect(response.body.data).toMatchObject({ percent: 5, maxAmount: 500 });
    return response.body.data.eligible as boolean;
  }

  it('discounts only the first booking, and the supplier is paid in full', async () => {
    const equipmentId = await createApprovedEquipment(actors, { quantity: 3 });
    expect(await isEligible()).toBe(true);

    const firstId = await createBooking(actors, equipmentId, 5);
    const secondId = await createBooking(actors, equipmentId, 5);

    expect(Number((await readBooking(firstId)).discountAmount)).toBe(225);
    expect(Number((await readBooking(firstId)).totalAmount)).toBe(9275);
    expect(Number((await readBooking(secondId)).discountAmount)).toBe(0);
    expect(Number((await readBooking(secondId)).totalAmount)).toBe(9500);
    expect(await isEligible()).toBe(false);

    await confirmBooking(actors, firstId);
    const paymentId = await holdPayment(actors, firstId);
    const payment = await prisma().payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(Number(payment.totalCharged)).toBe(9275);

    await request(actors.httpServer)
      .patch(`/api/v1/payments/${paymentId}/release`)
      .set(authHeader(actors.client.accessToken))
      .send({})
      .expect(200);

    expect(await readOutflows(paymentId)).toEqual([
      'PLATFORM:225',
      'PROVIDER:4050',
    ]);
    const thirdId = await createBooking(actors, equipmentId, 20);
    expect(Number((await readBooking(thirdId)).discountAmount)).toBe(0);
  });

  it('gives the offer back when the discounted booking is cancelled', async () => {
    const equipmentId = await createApprovedEquipment(actors);
    const bookingId = await createBooking(actors, equipmentId, 5);

    await request(actors.httpServer)
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set(authHeader(actors.client.accessToken))
      .send({ reason: 'Mudei de planos.' })
      .expect(200);

    expect(await isEligible()).toBe(true);
  });

  it('tells visitors whether the promotion is on', async () => {
    const response = await request(actors.httpServer)
      .get('/api/v1/users/welcome-offer')
      .expect(200);

    expect(response.body.data).toEqual({
      eligible: true,
      percent: 5,
      maxAmount: 500,
    });
  });
});
