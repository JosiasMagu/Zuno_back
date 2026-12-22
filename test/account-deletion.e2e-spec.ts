import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp } from './helpers/app';
import { authHeader } from './helpers/auth';
import {
  BookingFlowActors,
  createApprovedEquipment,
  createBooking,
  createHeldBooking,
  resetBookingFlow,
} from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import { TEST_PASSWORD } from './helpers/seed-test-data';
import { createServiceQuote } from './helpers/service-flow';
import { createApprovedProperty, dayFromToday } from './helpers/stay-flow';

describe('Account deletion E2E', () => {
  let app: INestApplication;
  let actors: BookingFlowActors;
  const prisma = () => getTestPrisma();

  beforeAll(async () => {
    app = await createTestApp();
  }, 30000);

  beforeEach(async () => {
    actors = await resetBookingFlow(app);
  });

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
  const provider = () => as(actors.provider.accessToken);
  const admin = () => as(actors.admin.accessToken);

  const deleteAs = (who: ReturnType<typeof as>, password = TEST_PASSWORD) =>
    who.post('/users/me/delete', { currentPassword: password });

  it('sem nada em curso: apaga os dados pessoais, termina as sessões e não volta a entrar', async () => {
    const check = await client().get('/users/me/deletion');
    expect(check.status).toBe(200);
    expect(check.body.data).toEqual({ canDelete: true, blockers: [] });

    const wrong = await deleteAs(client(), 'nao-e-esta');
    expect(wrong.status).toBe(400);
    expect(wrong.body.errorCode).toBe('AUTH_WRONG_CURRENT_PASSWORD');

    const res = await deleteAs(client());
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('A sua conta foi eliminada.');

    const user = await prisma().user.findUniqueOrThrow({
      where: { id: actors.client.userId },
    });
    expect(user.name).toBe('Conta eliminada');
    expect(user.phone.startsWith('#eliminado-')).toBe(true);
    expect(user.username.startsWith('#eliminado-')).toBe(true);
    expect(user.email).toBeNull();
    expect(user.avatarUrl).toBeNull();
    expect(user.payoutMsisdn).toBeNull();
    expect(user.pushToken).toBeNull();
    expect(user.isActive).toBe(false);
    expect(user.deletedAt).not.toBeNull();

    // A sessão acabou e o número antigo já não entra.
    expect((await client().get('/users/me')).status).toBe(401);
    const login = await request(actors.httpServer)
      .post('/api/v1/auth/login')
      .send({ phone: actors.seed.client.phone, password: TEST_PASSWORD });
    expect(login.status).toBe(401);

    const audit = await prisma().auditLog.findFirst({
      where: { action: 'USER_DELETED', targetId: actors.client.userId },
    });
    expect(audit).not.toBeNull();
  });

  it('um fornecedor sem reservas abertas: os anúncios saem do ar e os orçamentos pendentes são retirados', async () => {
    const equipmentId = await createApprovedEquipment(actors);
    const propertyId = await createApprovedProperty(actors);
    const { requestId, quoteId } = await createServiceQuote(actors);

    expect((await deleteAs(provider())).status).toBe(200);

    const equipment = await prisma().equipment.findUniqueOrThrow({
      where: { id: equipmentId },
    });
    expect(equipment.status).toBe('DELETED');
    const property = await prisma().property.findUniqueOrThrow({
      where: { id: propertyId },
    });
    expect(property.status).toBe('DELETED');
    const services = await prisma().service.findMany({
      where: { providerId: actors.provider.userId },
    });
    expect(services.every((s) => s.status === 'DELETED')).toBe(true);

    const quote = await prisma().serviceQuote.findUniqueOrThrow({
      where: { id: quoteId },
    });
    expect(quote.status).toBe('WITHDRAWN');
    const serviceRequest = await prisma().serviceRequest.findUniqueOrThrow({
      where: { id: requestId },
    });
    expect(serviceRequest.status).toBe('EXPIRED');

    // O catálogo já não mostra o equipamento.
    const listing = await client().get(`/equipment/${equipmentId}`);
    expect(listing.status).toBe(404);
  });

  it('o pedido de orçamento aberto de um cliente fica cancelado', async () => {
    const { requestId, quoteId } = await createServiceQuote(actors);

    expect((await deleteAs(client())).status).toBe(200);

    const serviceRequest = await prisma().serviceRequest.findUniqueOrThrow({
      where: { id: requestId },
    });
    expect(serviceRequest.status).toBe('CANCELLED');
    const quote = await prisma().serviceQuote.findUniqueOrThrow({
      where: { id: quoteId },
    });
    expect(quote.status).toBe('REJECTED');
  });

  it('com uma reserva pendente, nenhum dos dois lados elimina a conta', async () => {
    const equipmentId = await createApprovedEquipment(actors);
    const bookingId = await createBooking(actors, equipmentId, 5);

    for (const who of [client(), provider()]) {
      const check = await who.get('/users/me/deletion');
      expect(check.body.data.canDelete).toBe(false);
      expect(check.body.data.blockers).toEqual([
        {
          kind: 'BOOKINGS',
          count: 1,
          label: '1 aluguer de equipamento em curso',
        },
      ]);
    }

    const res = await deleteAs(client());
    expect(res.status).toBe(409);
    expect(res.body.errorCode).toBe('ACCOUNT_DELETION_BLOCKED');
    expect(res.body.details.blockers).toHaveLength(1);

    const user = await prisma().user.findUniqueOrThrow({
      where: { id: actors.client.userId },
    });
    expect(user.deletedAt).toBeNull();
    expect(user.isActive).toBe(true);

    // Terminada a reserva, já pode.
    await prisma().booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });
    expect((await deleteAs(client())).status).toBe(200);
  });

  it('com dinheiro retido pela Zuno, a eliminação espera', async () => {
    await createHeldBooking(actors, { startsInDays: 5 });

    const check = await provider().get('/users/me/deletion');
    const kinds = check.body.data.blockers.map((b: { kind: string }) => b.kind);
    expect(kinds).toEqual(['BOOKINGS', 'HELD_PAYMENTS']);
    expect((await deleteAs(provider())).status).toBe(409);
  });

  it('uma visita a uma casa por terminar bloqueia o cliente e o dono', async () => {
    const propertyId = await createApprovedProperty(actors, {
      rentalMode: 'LONG_TERM',
      monthlyRent: 25000,
      advanceMonths: 3,
      pricePerNight: undefined,
      cleaningFee: undefined,
      stayDeposit: undefined,
      maxGuests: undefined,
      checkInTime: undefined,
      checkOutTime: undefined,
    });
    const visit = await client().post('/visits', {
      propertyId,
      scheduledFor: `${dayFromToday(3)}T10:00:00+02:00`,
    });
    expect(visit.status).toBe(201);

    const check = await client().get('/users/me/deletion');
    expect(check.body.data.blockers).toEqual([
      { kind: 'VISITS', count: 1, label: '1 visita a uma casa por terminar' },
    ]);
    expect((await deleteAs(provider())).status).toBe(409);
  });

  it('uma conta de administrador não se elimina pela app', async () => {
    const res = await deleteAs(admin());
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe('ACCOUNT_DELETION_NOT_ALLOWED');
  });

  it('um admin não reactiva uma conta eliminada', async () => {
    expect((await deleteAs(client())).status).toBe(200);

    const res = await admin().patch(
      `/users/${actors.client.userId}/reactivate`,
    );
    expect(res.status).toBe(400);
    const user = await prisma().user.findUniqueOrThrow({
      where: { id: actors.client.userId },
    });
    expect(user.isActive).toBe(false);
  });
});
