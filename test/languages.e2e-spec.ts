import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { EN } from '../src/shared/i18n/en';
import { createTestApp } from './helpers/app';
import { authHeader } from './helpers/auth';
import {
  BookingFlowActors,
  createApprovedEquipment,
  createBooking,
  resetBookingFlow,
} from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import { TEST_PASSWORD } from './helpers/seed-test-data';

describe('Languages E2E', () => {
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

  const login = (password: string, language?: string) => {
    const req = request(actors.httpServer).post('/api/v1/auth/login');
    if (language) req.set('Accept-Language', language);
    return req.send({ phone: actors.seed.client.phone, password });
  };

  const languageOf = async (userId: string) =>
    (
      await prisma().user.findUniqueOrThrow({
        where: { id: userId },
        select: { language: true },
      })
    ).language;

  /** The language is saved next to the request, not inside it. */
  async function waitForLanguage(userId: string, expected: string) {
    for (let i = 0; i < 40 && (await languageOf(userId)) !== expected; i++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return languageOf(userId);
  }

  it('answers in Portuguese unless the app asks for English', async () => {
    const portuguese = await login(TEST_PASSWORD);
    expect(portuguese.body.message).toBe('Sessão iniciada.');

    const english = await login(TEST_PASSWORD, 'en');
    expect(english.body.message).toBe(EN['Sessão iniciada.']);
  });

  it('writes errors, validation ones included, in English', async () => {
    const wrong = await login('NotThePassword@1', 'en');
    expect(wrong.status).toBe(401);
    expect(wrong.body.message).toBe(EN['Credenciais inválidas.']);

    const badPhone = await request(actors.httpServer)
      .post('/api/v1/auth/register')
      .set('Accept-Language', 'en-GB,en;q=0.9')
      .send({ name: 'Nova Conta', phone: '123', password: 'Qualquer@2026!' });
    expect(badPhone.status).toBe(400);
    expect(badPhone.body.message).toContain(
      EN[
        'Indique um número de telemóvel moçambicano válido, por exemplo 841234567.'
      ],
    );
  });

  it('translates the texts inside an answer, with their numbers', async () => {
    const equipmentId = await createApprovedEquipment(actors);
    await createBooking(actors, equipmentId, 5);

    const check = await request(actors.httpServer)
      .get('/api/v1/users/me/deletion')
      .set(authHeader(actors.client.accessToken))
      .set('Accept-Language', 'en');

    expect(check.body.data.blockers).toEqual([
      { kind: 'BOOKINGS', count: 1, label: '1 equipment rental under way' },
    ]);
  });

  it('names categories in English when they have an English name', async () => {
    // The category the test listings are created in.
    const category = await prisma().category.findUniqueOrThrow({
      where: { id: actors.seed.categories.construcao.id },
    });
    await prisma().category.update({
      where: { id: category.id },
      data: { nameEn: 'Heavy machinery' },
    });
    const equipmentId = await createApprovedEquipment(actors);

    const list = (language?: string) => {
      const req = request(actors.httpServer).get('/api/v1/categories');
      if (language) req.set('Accept-Language', language);
      return req;
    };
    const names = (res: request.Response) =>
      (res.body.data as { id: string; name: string }[]).find(
        (c) => c.id === category.id,
      )?.name;

    expect(names(await list())).toBe(category.name);
    expect(names(await list('en'))).toBe('Heavy machinery');

    const listing = await request(actors.httpServer)
      .get(`/api/v1/equipment/${equipmentId}`)
      .set('Accept-Language', 'en');
    expect(listing.body.data.category).toMatchObject({
      id: category.id,
      name: 'Heavy machinery',
    });
  });

  it('lets an admin set and clear the English name, seeing names as stored', async () => {
    const id = actors.seed.categories.construcao.id;
    const admin = (method: 'get' | 'patch', url: string) =>
      request(actors.httpServer)
        [method](`/api/v1${url}`)
        .set(authHeader(actors.admin.accessToken))
        .set('Accept-Language', 'en');
    const stored = await prisma().category.findUniqueOrThrow({ where: { id } });

    const set = await admin('patch', `/categories/${id}`).send({
      nameEn: '  Building  ',
    });
    expect(set.status).toBe(200);
    expect(set.body.data).toMatchObject({
      name: stored.name,
      nameEn: 'Building',
    });

    const all = await admin('get', '/categories/admin/all');
    expect(
      (all.body.data as { id: string }[]).find((c) => c.id === id),
    ).toMatchObject({ name: stored.name, nameEn: 'Building' });

    const cleared = await admin('patch', `/categories/${id}`).send({
      nameEn: null,
    });
    expect(cleared.body.data).toMatchObject({
      name: stored.name,
      nameEn: null,
    });

    const tooShort = await admin('patch', `/categories/${id}`).send({
      nameEn: 'B',
    });
    expect(tooShort.status).toBe(400);
  });

  it('remembers the app language on the account, for notifications', async () => {
    const { userId, accessToken } = actors.client;
    const me = (language?: string) => {
      const req = request(actors.httpServer)
        .get('/api/v1/auth/me')
        .set(authHeader(accessToken));
      if (language) req.set('Accept-Language', language);
      return req;
    };

    expect(await languageOf(userId)).toBe('pt');

    expect((await me('en')).status).toBe(200);
    expect(await waitForLanguage(userId, 'en')).toBe('en');

    // A request that names no language leaves it as it was.
    await me();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await languageOf(userId)).toBe('en');

    await me('pt');
    expect(await waitForLanguage(userId, 'pt')).toBe('pt');
  });
});
