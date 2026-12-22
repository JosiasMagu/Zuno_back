import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { VisitsService } from '../src/modules/visits/services/visits.service';
import { createTestApp, errorOf } from './helpers/app';
import { authHeader } from './helpers/auth';
import { BookingFlowActors, resetBookingFlow } from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import { readOutflows, readPayouts } from './helpers/escrow-state';
import { expectMoneyReconciles } from './helpers/reconciliation';
import { createApprovedProperty, dayFromToday } from './helpers/stay-flow';

const HOUR_MS = 60 * 60 * 1000;

/** Casa só para arrendar: sem estadias curtas. */
const LONG_TERM = {
  rentalMode: 'LONG_TERM',
  monthlyRent: 25000,
  advanceMonths: 3,
  pricePerNight: undefined,
  cleaningFee: undefined,
  stayDeposit: undefined,
  maxGuests: undefined,
  checkInTime: undefined,
  checkOutTime: undefined,
};

/** Às 10h de Moçambique, daqui a `days` dias. */
const at10 = (days: number) => `${dayFromToday(days)}T10:00:00+02:00`;

describe('Visits E2E', () => {
  let app: INestApplication;
  let actors: BookingFlowActors;
  let propertyId: string;
  const prisma = () => getTestPrisma();

  beforeAll(async () => {
    app = await createTestApp();
  }, 30000);

  beforeEach(async () => {
    actors = await resetBookingFlow(app);
    propertyId = await createApprovedProperty(actors, LONG_TERM);
  });

  afterEach(() => expectMoneyReconciles(app));

  afterAll(async () => {
    await app.close();
    await disconnectTestPrisma();
  });

  const as = (token: string) => ({
    get: (url: string) =>
      request(actors.httpServer).get(`/api/v1${url}`).set(authHeader(token)),
    post: (url: string, body: object = {}) =>
      request(actors.httpServer)
        .post(`/api/v1${url}`)
        .set(authHeader(token))
        .send(body),
    patch: (url: string, body: object = {}) =>
      request(actors.httpServer)
        .patch(`/api/v1${url}`)
        .set(authHeader(token))
        .send(body),
  });
  const client = () => as(actors.client.accessToken);
  const owner = () => as(actors.provider.accessToken);
  const admin = () => as(actors.admin.accessToken);

  const readVisit = (id: string) =>
    prisma().propertyVisit.findUniqueOrThrow({
      where: { id },
      include: { payment: true },
    });

  async function requestVisit(days = 2): Promise<string> {
    const res = await client().post('/visits', {
      propertyId,
      scheduledFor: at10(days),
      message: 'Posso ir ao fim da manhã?',
    });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  async function paidVisit(days = 2): Promise<string> {
    const id = await requestVisit(days);
    const paid = await client().post(`/payments/visit/${id}/mock-pay`);
    expect(paid.status).toBe(201);
    return id;
  }

  async function confirmedVisit(days = 2): Promise<string> {
    const id = await paidVisit(days);
    const res = await owner().patch(`/visits/${id}/confirm`);
    expect(res.status).toBe(200);
    return id;
  }

  /** Põe a hora da visita no passado. */
  const moveToPast = (id: string, hoursAgo: number) =>
    prisma().propertyVisit.update({
      where: { id },
      data: { scheduledFor: new Date(Date.now() - hoursAgo * HOUR_MS) },
    });

  it('ciclo completo: pedido, taxa paga, confirmação, morada e telefone, visita feita', async () => {
    const id = await requestVisit();

    let visit = await readVisit(id);
    expect(visit.status).toBe('AWAITING_PAYMENT');
    expect(Number(visit.payment!.totalCharged)).toBe(50);
    expect(Number(visit.payment!.ownerPayout)).toBe(0);
    expect(visit.expiresAt).not.toBeNull();

    // O dono ainda não vê um pedido por pagar.
    let hosting = await owner().get('/visits/hosting');
    expect(hosting.body.data).toHaveLength(0);

    await client().post(`/payments/visit/${id}/mock-pay`).expect(201);
    visit = await readVisit(id);
    expect(visit.status).toBe('REQUESTED');
    expect(visit.payment!.status).toBe('HELD');
    expect(visit.expiresAt).toBeNull();

    hosting = await owner().get('/visits/hosting');
    expect(hosting.body.data.map((v: { id: string }) => v.id)).toEqual([id]);

    // Antes da confirmação, nem morada nem telefone.
    let mine = await client().get(`/visits/${id}`);
    expect(mine.body.data.property.address).toBeNull();
    expect(mine.body.data.owner.phone).toBeNull();
    let house = await client().get(`/properties/${propertyId}`);
    expect(house.body.data.address).toBeNull();

    // Só o dono confirma.
    expect((await client().patch(`/visits/${id}/confirm`)).status).toBe(403);
    await owner().patch(`/visits/${id}/confirm`).expect(200);

    mine = await client().get(`/visits/${id}`);
    expect(mine.body.data.status).toBe('CONFIRMED');
    expect(mine.body.data.property.address).toContain('Rua da Resistência');
    expect(mine.body.data.owner.phone).toBeTruthy();
    expect(mine.body.data.reportDeadline).not.toBeNull();
    house = await client().get(`/properties/${propertyId}`);
    expect(house.body.data.address).toContain('Rua da Resistência');

    const ownersView = await owner().get(`/visits/${id}`);
    expect(ownersView.body.data.client.phone).toBeTruthy();

    // Antes da hora, a visita ainda não se dá por feita.
    expect((await client().patch(`/visits/${id}/complete`)).status).toBe(400);

    await moveToPast(id, 1);
    await client().patch(`/visits/${id}/complete`).expect(200);

    visit = await readVisit(id);
    expect(visit.status).toBe('COMPLETED');
    expect(visit.payment!.status).toBe('RELEASED');
    expect(await readOutflows(visit.payment!.id)).toEqual(['PLATFORM:50']);
    expect(await readPayouts(visit.payment!.id)).toEqual([]);
  });

  it('o dono recusa: a taxa volta toda ao cliente', async () => {
    const id = await paidVisit();

    const res = await owner().patch(`/visits/${id}/decline`, {
      reason: 'Já está arrendada.',
    });
    expect(res.status).toBe(200);

    const visit = await readVisit(id);
    expect(visit.status).toBe('DECLINED');
    expect(visit.declineReason).toBe('Já está arrendada.');
    expect(visit.payment!.status).toBe('REFUNDED');
    expect(await readOutflows(visit.payment!.id)).toEqual(['CLIENT:50']);
    expect(await readPayouts(visit.payment!.id)).toEqual([
      'CLIENT_REFUND:50:PENDING',
    ]);
  });

  describe('cancelar', () => {
    it('o cliente cancela antes de pagar: nada a devolver', async () => {
      const id = await requestVisit();
      await client().patch(`/visits/${id}/cancel`).expect(200);

      const visit = await readVisit(id);
      expect(visit.status).toBe('CANCELLED');
      expect(visit.payment!.status).toBe('FAILED');
    });

    it('o cliente cancela antes de o dono confirmar: a taxa volta', async () => {
      const id = await paidVisit();
      await client().patch(`/visits/${id}/cancel`).expect(200);

      const visit = await readVisit(id);
      expect(visit.status).toBe('CANCELLED');
      expect(visit.payment!.status).toBe('REFUNDED');
      expect(await readOutflows(visit.payment!.id)).toEqual(['CLIENT:50']);
    });

    it('o cliente cancela uma visita confirmada: a taxa fica para a Zuno', async () => {
      const id = await confirmedVisit();
      const res = await client().patch(`/visits/${id}/cancel`);
      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/não é devolvida/);

      const visit = await readVisit(id);
      expect(visit.status).toBe('CANCELLED');
      expect(visit.payment!.status).toBe('RELEASED');
      expect(await readOutflows(visit.payment!.id)).toEqual(['PLATFORM:50']);
    });

    it('o dono cancela uma visita confirmada: a taxa volta e o dono leva uma falta', async () => {
      const id = await confirmedVisit();
      await owner().patch(`/visits/${id}/cancel`).expect(200);

      const visit = await readVisit(id);
      expect(visit.status).toBe('CANCELLED');
      expect(visit.payment!.status).toBe('REFUNDED');
      expect(
        await prisma().providerStrike.count({
          where: { userId: actors.provider.userId },
        }),
      ).toBe(1);
    });

    it('ninguém de fora cancela', async () => {
      const id = await paidVisit();
      expect((await admin().patch(`/visits/${id}/cancel`)).status).toBe(403);
    });
  });

  describe('regras do pedido', () => {
    it('uma visita em aberto por cliente e casa', async () => {
      await requestVisit(2);
      const again = await client().post('/visits', {
        propertyId,
        scheduledFor: at10(3),
      });
      expect(again.status).toBe(409);
      expect(errorOf(again).errorCode).toBe('VISIT_ALREADY_OPEN');
    });

    it('recusa uma hora fora do horário de visitas', async () => {
      const res = await client().post('/visits', {
        propertyId,
        scheduledFor: `${dayFromToday(2)}T22:00:00+02:00`,
      });
      expect(res.status).toBe(400);
      expect(errorOf(res).errorCode).toBe('VISIT_TIME_INVALID');
    });

    it('o dono não pede visita à própria casa', async () => {
      const res = await owner().post('/visits', {
        propertyId,
        scheduledFor: at10(2),
      });
      expect(res.status).toBe(400);
    });

    it('uma casa só de estadias curtas não recebe visitas', async () => {
      const shortStay = await createApprovedProperty(actors, {
        title: 'Só estadias',
      });
      const res = await client().post('/visits', {
        propertyId: shortStay,
        scheduledFor: at10(2),
      });
      expect(res.status).toBe(400);
      expect(errorOf(res).errorCode).toBe('VISIT_NOT_OFFERED');
    });

    it('a taxa não se liberta ao dono pelo caminho dos pagamentos', async () => {
      const id = await paidVisit();
      const { payment } = await readVisit(id);
      const res = await admin().patch(`/payments/${payment!.id}/release`);
      expect(res.status).toBe(400);
    });
  });

  describe('relógio', () => {
    const visits = () => app.get(VisitsService);

    it('expira a visita não paga a tempo', async () => {
      const id = await requestVisit();
      await prisma().propertyVisit.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      expect(await visits().expireDue()).toBe(1);
      const visit = await readVisit(id);
      expect(visit.status).toBe('EXPIRED');
      expect(visit.payment!.status).toBe('FAILED');
    });

    it('expira a visita paga que o dono não confirmou antes da hora, com reembolso', async () => {
      const id = await paidVisit();
      await moveToPast(id, 1);

      expect(await visits().expireDue()).toBe(1);
      const visit = await readVisit(id);
      expect(visit.status).toBe('EXPIRED');
      expect(visit.payment!.status).toBe('REFUNDED');
      expect(await readOutflows(visit.payment!.id)).toEqual(['CLIENT:50']);
    });

    it('dá por feita a visita confirmada, 24 horas depois, e a taxa fica para a Zuno', async () => {
      const recent = await confirmedVisit(2);
      await moveToPast(recent, 2);

      const other = await createApprovedProperty(actors, {
        ...LONG_TERM,
        title: 'Outra casa',
      });
      const old = (
        await client().post('/visits', {
          propertyId: other,
          scheduledFor: at10(3),
        })
      ).body.data.id as string;
      await client().post(`/payments/visit/${old}/mock-pay`).expect(201);
      await owner().patch(`/visits/${old}/confirm`).expect(200);
      await moveToPast(old, 25);

      expect(await visits().completeDue()).toBe(1);
      expect((await readVisit(recent)).status).toBe('CONFIRMED');
      const done = await readVisit(old);
      expect(done.status).toBe('COMPLETED');
      expect(await readOutflows(done.payment!.id)).toEqual(['PLATFORM:50']);
    });
  });

  describe('o dono não apareceu', () => {
    async function reported(): Promise<string> {
      const id = await confirmedVisit();
      await moveToPast(id, 2);
      const res = await client().patch(`/visits/${id}/report-no-show`, {
        note: 'Ninguém abriu o portão.',
      });
      expect(res.status).toBe(200);
      return id;
    }

    it('só depois da hora e dentro de 24 horas', async () => {
      const id = await confirmedVisit();
      expect(
        (await client().patch(`/visits/${id}/report-no-show`)).status,
      ).toBe(400);
      await moveToPast(id, 30);
      expect(
        (await client().patch(`/visits/${id}/report-no-show`)).status,
      ).toBe(400);
    });

    it('confirmada pelo admin: a taxa volta e o dono leva uma falta', async () => {
      const id = await reported();

      const queue = await admin().get('/visits/admin/reported');
      expect(queue.body.data.map((v: { id: string }) => v.id)).toEqual([id]);
      expect(queue.body.data[0].noShowNote).toBe('Ninguém abriu o portão.');

      // Um relatório em aberto não se dá por feito sozinho.
      await moveToPast(id, 30);
      expect(await app.get(VisitsService).completeDue()).toBe(0);

      await admin()
        .patch(`/visits/${id}/resolve-no-show`, { ownerMissed: true })
        .expect(200);

      const visit = await readVisit(id);
      expect(visit.status).toBe('CANCELLED');
      expect(visit.payment!.status).toBe('REFUNDED');
      expect(
        await prisma().providerStrike.count({
          where: { userId: actors.provider.userId },
        }),
      ).toBe(1);
    });

    it('não confirmada: a taxa fica para a Zuno', async () => {
      const id = await reported();
      await admin()
        .patch(`/visits/${id}/resolve-no-show`, { ownerMissed: false })
        .expect(200);

      const visit = await readVisit(id);
      expect(visit.status).toBe('COMPLETED');
      expect(await readOutflows(visit.payment!.id)).toEqual(['PLATFORM:50']);
    });

    it('só um admin decide', async () => {
      const id = await reported();
      expect(
        (
          await client().patch(`/visits/${id}/resolve-no-show`, {
            ownerMissed: true,
          })
        ).status,
      ).toBe(403);
    });
  });
});
