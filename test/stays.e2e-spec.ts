import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { PaymentsService } from '../src/modules/payments/services/payments.service';
import { StaysService } from '../src/modules/stays/services/stays.service';
import { createTestApp, errorOf } from './helpers/app';
import { authHeader, loginAsOutsider } from './helpers/auth';
import {
  BookingFlowActors,
  respondToDispute,
  resetBookingFlow,
} from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import { readOutflows, readPayouts } from './helpers/escrow-state';
import { expectMoneyReconciles } from './helpers/reconciliation';
import {
  checkIn,
  confirmStay,
  createApprovedProperty,
  createHeldStay,
  dayFromToday,
  postStay,
  requestStay,
  STAY_TOTAL,
} from './helpers/stay-flow';

// 3 noites a 3500, limpeza 500, caução 2000: o cliente paga 13000. Os 1100 da Zuno saem da parte do dono.
// Na entrada o dono recebe noites + limpeza - taxa (9900) e a plataforma fica
// com 2200, como no aluguer de equipamento; a caução continua retida.
const CHECK_IN_OUTFLOWS = ['PLATFORM:1100', 'PROVIDER:9900'];

const HOUR_MS = 60 * 60 * 1000;

describe('Stays E2E', () => {
  let app: INestApplication;
  let actors: BookingFlowActors;
  const prisma = () => getTestPrisma();

  beforeAll(async () => {
    app = await createTestApp();
  }, 30000);

  beforeEach(async () => {
    actors = await resetBookingFlow(app);
  });

  // No fim de cada teste, o dinheiro tem de bater certo.
  afterEach(() => expectMoneyReconciles(app));

  afterAll(async () => {
    await app.close();
    await disconnectTestPrisma();
  });

  const readStay = (stayId: string) =>
    prisma().stay.findUniqueOrThrow({ where: { id: stayId } });
  const readPayment = (paymentId: string) =>
    prisma().payment.findUniqueOrThrow({ where: { id: paymentId } });

  it('ciclo completo: pedido, confirmação, pagamento, entrada, saída, caução e avaliações', async () => {
    const propertyId = await createApprovedProperty(actors);

    const quote = await request(actors.httpServer)
      .get('/api/v1/stays/quote')
      .query({
        propertyId,
        checkIn: dayFromToday(5),
        checkOut: dayFromToday(8),
        guests: 2,
      });
    expect(quote.body.data).toMatchObject({
      nights: 3,
      rentalAmount: 10500,
      cleaningFee: 500,
      depositAmount: 2000,
      totalAmount: STAY_TOTAL,
      available: true,
    });
    // A comissão é entre a Zuno e o dono: o cliente não a vê.
    expect(quote.body.data).not.toHaveProperty('platformFee');

    const stayId = await requestStay(actors, propertyId, { inDays: 5 });
    const pending = await readStay(stayId);
    expect(pending.status).toBe('PENDING');
    expect(Number(pending.totalAmount)).toBe(STAY_TOTAL);

    await confirmStay(actors, stayId);

    const initiated = await request(actors.httpServer)
      .post('/api/v1/payments/initiate')
      .set(authHeader(actors.client.accessToken))
      .send({ stayId });
    expect(initiated.status).toBe(201);
    expect(initiated.body.data).toMatchObject({
      stayId,
      rentalAmount: 11000,
      depositAmount: 2000,
      platformFee: 1100,
      totalCharged: STAY_TOTAL,
      ownerPayout: 9900,
    });
    const paymentId = initiated.body.data.id as string;

    await request(actors.httpServer)
      .patch(`/api/v1/payments/${paymentId}/mark-held`)
      .set(authHeader(actors.admin.accessToken))
      .send({
        mpesaReference: 'E2ESTAY0001',
        receivedAmount: STAY_TOTAL,
        payerMsisdn: '+258840000902',
      })
      .expect(200);
    expect((await readStay(stayId)).expiresAt).toBeNull();

    await checkIn(actors, paymentId);

    const active = await readStay(stayId);
    expect(active.status).toBe('ACTIVE');
    expect(active.checkInConfirmedAt).not.toBeNull();
    expect(await readOutflows(paymentId)).toEqual(CHECK_IN_OUTFLOWS);
    expect((await readPayment(paymentId)).depositStatus).toBe('HELD');

    const checkout = await request(actors.httpServer)
      .patch(`/api/v1/stays/${stayId}/confirm-checkout`)
      .set(authHeader(actors.provider.accessToken));
    expect(checkout.status).toBe(200);
    expect(checkout.body.data.status).toBe('COMPLETED');

    expect((await readPayment(paymentId)).depositStatus).toBe('RETURNED');
    expect(await readPayouts(paymentId)).toEqual([
      'DEPOSIT_RETURN:2000:PENDING',
      'PROVIDER_PAYOUT:9900:PENDING',
    ]);

    const canReview = await request(actors.httpServer)
      .get(`/api/v1/stays/${stayId}/can-review`)
      .set(authHeader(actors.client.accessToken));
    expect(canReview.body.data).toEqual({ canReview: true, role: 'CLIENT' });

    await request(actors.httpServer)
      .post('/api/v1/reviews')
      .set(authHeader(actors.client.accessToken))
      .send({
        stayId,
        authorRole: 'CLIENT',
        rating: 5,
        comment: 'Casa óptima.',
      })
      .expect(201);
    await request(actors.httpServer)
      .post('/api/v1/reviews')
      .set(authHeader(actors.provider.accessToken))
      .send({ stayId, authorRole: 'PROVIDER', rating: 4 })
      .expect(201);

    const property = await prisma().property.findUniqueOrThrow({
      where: { id: propertyId },
    });
    expect(Number(property.totalRating)).toBe(5);
    expect(property.totalReviews).toBe(1);

    const owner = await prisma().user.findUniqueOrThrow({
      where: { id: actors.provider.userId },
    });
    expect(Number(owner.providerRating)).toBe(5);

    const reviews = await request(actors.httpServer).get(
      `/api/v1/properties/${propertyId}/reviews`,
    );
    expect(reviews.body.data).toHaveLength(1);

    const detail = await request(actors.httpServer).get(
      `/api/v1/properties/${propertyId}`,
    );
    expect(detail.body.data.totalStays).toBe(1);
  });

  describe('pedidos e noites', () => {
    it('exige Idempotency-Key, como as reservas', async () => {
      const propertyId = await createApprovedProperty(actors);

      const response = await request(actors.httpServer)
        .post('/api/v1/stays')
        .set(authHeader(actors.client.accessToken))
        .send({
          propertyId,
          checkIn: dayFromToday(5),
          checkOut: dayFromToday(8),
          guests: 2,
        });

      expect(response.status).toBe(400);
    });

    it('recusa mais hóspedes do que o imóvel recebe e menos noites do que o mínimo', async () => {
      const propertyId = await createApprovedProperty(actors, {
        minNights: 2,
      });

      expect(
        (await postStay(actors, propertyId, { inDays: 5, guests: 5 })).status,
      ).toBe(400);
      expect(
        (await postStay(actors, propertyId, { inDays: 5, nights: 1 })).status,
      ).toBe(400);
    });

    it('o dono não reserva o próprio imóvel', async () => {
      const propertyId = await createApprovedProperty(actors);

      const response = await postStay(actors, propertyId, {
        inDays: 5,
        token: actors.provider.accessToken,
      });

      expect(response.status).toBe(400);
    });

    it('confirmar um pedido recusa os outros para as mesmas noites, e as noites ficam ocupadas', async () => {
      const propertyId = await createApprovedProperty(actors);
      const other = await loginAsOutsider(app);

      const first = await requestStay(actors, propertyId, { inDays: 5 });
      const second = await requestStay(actors, propertyId, {
        inDays: 6,
        token: other.accessToken,
      });

      await confirmStay(actors, first);

      const declined = await readStay(second);
      expect(declined.status).toBe('CANCELLED');
      expect(declined.cancellationReason).toBe(
        'O dono confirmou outro pedido para estas noites.',
      );

      const again = await postStay(actors, propertyId, {
        inDays: 6,
        token: other.accessToken,
      });
      expect(errorOf(again)).toMatchObject({
        statusCode: 400,
        errorCode: 'STAY_NIGHTS_UNAVAILABLE',
      });

      // A saída da primeira (dia 8) pode ser a entrada da seguinte.
      const adjacent = await postStay(actors, propertyId, {
        inDays: 8,
        token: other.accessToken,
      });
      expect(adjacent.status).toBe(201);
    });

    it('o dono recusa um pedido', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, { inDays: 5 });

      const response = await request(actors.httpServer)
        .patch(`/api/v1/stays/${stayId}/decline`)
        .set(authHeader(actors.provider.accessToken))
        .send({ reason: 'A casa está em obras.' });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe('CANCELLED');
      expect(response.body.data.cancellationReason).toBe(
        'A casa está em obras.',
      );
    });

    it('só o dono confirma', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, { inDays: 5 });

      await request(actors.httpServer)
        .patch(`/api/v1/stays/${stayId}/confirm`)
        .set(authHeader(actors.client.accessToken))
        .expect(403);
    });
  });

  describe('cancelamento', () => {
    it('o cliente cancela a tempo: reembolso total', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 5 });

      await request(actors.httpServer)
        .patch(`/api/v1/stays/${stayId}/cancel`)
        .set(authHeader(actors.client.accessToken))
        .send({})
        .expect(200);

      expect((await readPayment(paymentId)).status).toBe('REFUNDED');
      expect(await readOutflows(paymentId)).toEqual([`CLIENT:${STAY_TOTAL}`]);
    });

    it('o cliente cancela a menos de 48 horas: 30% das noites ficam com o dono', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 1 });

      await request(actors.httpServer)
        .patch(`/api/v1/stays/${stayId}/cancel`)
        .set(authHeader(actors.client.accessToken))
        .send({ reason: 'Mudança de planos.' })
        .expect(200);

      const payment = await readPayment(paymentId);
      expect(payment.status).toBe('PARTIALLY_REFUNDED');
      expect(payment.depositStatus).toBe('RETURNED');
      // 30% de 10500 = 3150: 2835 ao dono, 315 de taxa; o resto volta.
      expect(await readOutflows(paymentId)).toEqual([
        'CLIENT:9850',
        'PLATFORM:315',
        'PROVIDER:2835',
      ]);
    });

    it('o dono cancela uma estadia confirmada: reembolso total e strike', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 5 });

      await request(actors.httpServer)
        .patch(`/api/v1/stays/${stayId}/cancel`)
        .set(authHeader(actors.provider.accessToken))
        .send({})
        .expect(200);

      expect((await readPayment(paymentId)).status).toBe('REFUNDED');
      const strikes = await prisma().providerStrike.findMany({
        where: { userId: actors.provider.userId },
      });
      expect(strikes).toHaveLength(1);
      expect(strikes[0].stayId).toBe(stayId);
    });

    it('depois da hora de entrada, com o dinheiro retido, o cliente já não cancela', async () => {
      const { stayId } = await createHeldStay(actors, { inDays: 5 });
      await prisma().stay.update({
        where: { id: stayId },
        data: { checkInAt: new Date(Date.now() - HOUR_MS) },
      });

      const response = await request(actors.httpServer)
        .patch(`/api/v1/stays/${stayId}/cancel`)
        .set(authHeader(actors.client.accessToken))
        .send({});

      expect(errorOf(response)).toMatchObject({
        statusCode: 400,
        errorCode: 'STAY_CHECK_IN_PASSED',
      });
    });
  });

  describe('disputas', () => {
    it('a casa não corresponde ao anúncio: o cliente ganha e recebe tudo de volta', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 5 });

      const opened = await request(actors.httpServer)
        .post('/api/v1/disputes')
        .set(authHeader(actors.client.accessToken))
        .send({
          stayId,
          paymentId,
          reason: 'DIFFERENT_FROM_AD',
          description: 'A casa não tem a varanda das fotos.',
        });
      expect(opened.status).toBe(201);
      expect(opened.body.data.stayId).toBe(stayId);
      expect((await readStay(stayId)).status).toBe('DISPUTED');

      const disputeId = opened.body.data.id as string;
      await respondToDispute(actors, disputeId, 'provider');

      await request(actors.httpServer)
        .patch(`/api/v1/disputes/${disputeId}/resolve-client`)
        .set(authHeader(actors.admin.accessToken))
        .expect(200);

      expect((await readStay(stayId)).status).toBe('CANCELLED');
      expect((await readPayment(paymentId)).status).toBe('REFUNDED');
    });

    it('o dono reclama a caução por dano e ganha', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 5 });
      await checkIn(actors, paymentId);

      const claim = await request(actors.httpServer)
        .post('/api/v1/disputes/deposit-claim')
        .set(authHeader(actors.provider.accessToken))
        .send({
          stayId,
          description: 'O sofá da sala ficou rasgado e a porta partida.',
        });
      expect(claim.status).toBe(201);
      expect(claim.body.data.type).toBe('DEPOSIT');

      const disputeId = claim.body.data.id as string;
      await respondToDispute(actors, disputeId, 'client');

      await request(actors.httpServer)
        .patch(`/api/v1/disputes/${disputeId}/resolve-owner`)
        .set(authHeader(actors.admin.accessToken))
        .expect(200);

      expect((await readStay(stayId)).status).toBe('COMPLETED');
      expect((await readPayment(paymentId)).depositStatus).toBe('CLAIMED');
      expect(await readPayouts(paymentId)).toContain(
        'DEPOSIT_CLAIM:2000:PENDING',
      );
    });
  });

  describe('chat', () => {
    it('o cliente escreve ao dono sobre o imóvel, e o dono responde a quem pediu estadia', async () => {
      const propertyId = await createApprovedProperty(actors);

      const started = await request(actors.httpServer)
        .post('/api/v1/chat/conversations')
        .set(authHeader(actors.client.accessToken))
        .send({ propertyId, firstMessage: 'A casa tem estacionamento?' });
      expect(started.status).toBe(201);
      expect(started.body.data.conversation.propertyId).toBe(propertyId);

      const other = await loginAsOutsider(app);
      const refused = await request(actors.httpServer)
        .post('/api/v1/chat/conversations')
        .set(authHeader(actors.provider.accessToken))
        .send({
          propertyId,
          clientId: other.userId,
          firstMessage: 'Olá!',
        });
      expect(refused.status).toBe(403);
    });
  });

  describe('prazos automáticos', () => {
    it('o pedido sem resposta do dono expira', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, { inDays: 5 });
      await prisma().stay.update({
        where: { id: stayId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      expect(await app.get(StaysService).expireDue()).toBe(1);

      const expired = await readStay(stayId);
      expect(expired.status).toBe('EXPIRED');
      expect(expired.cancellationReason).toBe(
        'O dono não respondeu ao pedido a tempo.',
      );
    });

    it('a estadia confirmada e não paga expira, e o pagamento por entrar falha', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, { inDays: 5 });
      await confirmStay(actors, stayId);
      const initiated = await request(actors.httpServer)
        .post('/api/v1/payments/initiate')
        .set(authHeader(actors.client.accessToken))
        .send({ stayId })
        .expect(201);
      await prisma().stay.update({
        where: { id: stayId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await app.get(StaysService).expireDue();

      expect((await readStay(stayId)).status).toBe('EXPIRED');
      expect((await readPayment(initiated.body.data.id as string)).status).toBe(
        'FAILED',
      );
    });

    it('sem confirmação das chaves nem disputa, o pagamento sai sozinho 24 horas depois da entrada', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 5 });
      const longAgo = new Date(Date.now() - 25 * HOUR_MS);
      await prisma().stay.update({
        where: { id: stayId },
        data: { checkInAt: longAgo },
      });
      await prisma().payment.update({
        where: { id: paymentId },
        data: { heldAt: longAgo },
      });

      expect(await app.get(PaymentsService).autoReleaseDue()).toBe(1);

      expect((await readStay(stayId)).status).toBe('ACTIVE');
      expect(await readOutflows(paymentId)).toEqual(CHECK_IN_OUTFLOWS);
    });

    it('fechada a janela da caução sem o dono responder, a caução volta sozinha', async () => {
      const { stayId, paymentId } = await createHeldStay(actors, { inDays: 5 });
      await checkIn(actors, paymentId);
      const longAgo = new Date(Date.now() - 49 * HOUR_MS);
      await prisma().stay.update({
        where: { id: stayId },
        data: {
          checkInAt: new Date(longAgo.getTime() - 72 * HOUR_MS),
          checkOutAt: longAgo,
          checkInConfirmedAt: longAgo,
        },
      });

      expect(await app.get(StaysService).autoReturnDepositsDue()).toBe(1);

      expect((await readStay(stayId)).status).toBe('COMPLETED');
      expect((await readPayment(paymentId)).depositStatus).toBe('RETURNED');
    });

    it('lembra a entrada na véspera, uma vez só', async () => {
      const { stayId } = await createHeldStay(actors, { inDays: 5 });
      await prisma().stay.update({
        where: { id: stayId },
        data: { checkInAt: new Date(Date.now() + 20 * HOUR_MS) },
      });

      const stays = app.get(StaysService);
      expect(await stays.remindCheckInsDue()).toBe(1);
      expect(await stays.remindCheckInsDue()).toBe(0);
      expect((await readStay(stayId)).checkInReminderAt).not.toBeNull();
    });
  });
});
