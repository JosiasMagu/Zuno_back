import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp, errorOf } from './helpers/app';
import { authHeader, loginAsOutsider } from './helpers/auth';
import {
  BookingFlowActors,
  createApprovedEquipment,
  createHeldBooking,
  openPaymentDispute,
  resetBookingFlow,
} from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import { checkIn, createHeldStay } from './helpers/stay-flow';

const REASON = 'Analisar o caso aberto sobre esta betoneira.';

/**
 * Um admin só lê uma conversa com um caso em aberto, escreve o motivo, e cada
 * leitura fica em auditoria.
 */
describe('Chat moderation E2E', () => {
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
    get: (path: string) =>
      request(actors.httpServer).get(`/api/v1${path}`).set(authHeader(token)),
    post: (path: string, body: object = {}) =>
      request(actors.httpServer)
        .post(`/api/v1${path}`)
        .set(authHeader(token))
        .send(body),
    patch: (path: string, body: object = {}) =>
      request(actors.httpServer)
        .patch(`/api/v1${path}`)
        .set(authHeader(token))
        .send(body),
  });

  const client = () => as(actors.client.accessToken);
  const provider = () => as(actors.provider.accessToken);
  const admin = () => as(actors.admin.accessToken);

  async function openConversation(equipmentId: string): Promise<string> {
    const response = await client()
      .post('/chat/conversations', {
        equipmentId,
        firstMessage: 'Bom dia, a betoneira está livre na próxima semana?',
      })
      .expect(201);

    return response.body.data.conversation.id as string;
  }

  const open = (conversationId: string, reason = REASON) =>
    admin().post(`/chat/admin/conversations/${conversationId}/open`, {
      reason,
    });

  const report = (conversationId: string) =>
    client().post(`/chat/conversations/${conversationId}/report`, {
      reason: 'OUTSIDE_PAYMENT',
      note: 'Pediu-me para pagar para outro número.',
    });

  /** A auditoria não se limpa entre testes: só conta a desta conversa. */
  const openings = (conversationId: string) =>
    prisma().auditLog.findMany({
      where: { action: 'CHAT_OPENED_BY_ADMIN', targetId: conversationId },
    });

  it('keeps a conversation private while it has no open case', async () => {
    const conversationId = await openConversation(
      await createApprovedEquipment(actors),
    );

    const response = await open(conversationId);

    expect(response.status).toBe(403);
    expect(errorOf(response).message).toContain('não pode ser lida');
    expect(await openings(conversationId)).toHaveLength(0);
    const cases = await admin().get('/chat/admin/cases').expect(200);
    expect(cases.body.data).toEqual([]);
  });

  it('opens a reported conversation, writes the audit and closes it again', async () => {
    const conversationId = await openConversation(
      await createApprovedEquipment(actors),
    );
    const reported = await report(conversationId).expect(201);
    const reportId = reported.body.data.id as string;

    const cases = await admin().get('/chat/admin/cases').expect(200);
    expect(cases.body.data).toEqual([
      expect.objectContaining({
        conversationId,
        grounds: [expect.objectContaining({ kind: 'REPORT', id: reportId })],
      }),
    ]);
    expect(JSON.stringify(cases.body)).not.toContain('Bom dia, a betoneira');

    const opened = await open(conversationId).expect(201);
    expect(opened.body.data.messages).toEqual([
      expect.objectContaining({
        content: 'Bom dia, a betoneira está livre na próxima semana?',
      }),
    ]);

    const [entry, ...others] = await openings(conversationId);
    expect(others).toEqual([]);
    expect(entry).toMatchObject({
      actorId: actors.admin.userId,
      targetType: 'Conversation',
      targetId: conversationId,
      metadata: { reason: REASON, grounds: [`REPORT:${reportId}`] },
    });

    // Ler como admin não marca a mensagem como lida pelo dono.
    const unread = await provider().get('/chat/unread-count').expect(200);
    expect(unread.body.data.unreadCount).toBe(1);

    await admin()
      .patch(`/chat/admin/reports/${reportId}/resolve`, {
        resolution: 'Avisámos o fornecedor.',
      })
      .expect(200);
    await open(conversationId).expect(403);
  });

  it('opens the conversation of a reservation in dispute', async () => {
    const { equipmentId, bookingId, paymentId } = await createHeldBooking(
      actors,
      { startsInDays: 2 },
    );
    const conversationId = await openConversation(equipmentId);
    await open(conversationId).expect(403);

    const disputeId = await openPaymentDispute(actors, {
      bookingId,
      paymentId,
    });

    const opened = await open(conversationId).expect(201);
    expect(opened.body.data.grounds).toEqual([
      expect.objectContaining({ kind: 'DISPUTE', id: disputeId }),
    ]);
  });

  it('opens the conversation of a stay with an open emergency', async () => {
    const { propertyId, stayId, paymentId } = await createHeldStay(actors, {
      inDays: 2,
    });
    const started = await client()
      .post('/chat/conversations', {
        propertyId,
        firstMessage: 'Bom dia, já cheguei à casa.',
      })
      .expect(201);
    const conversationId = started.body.data.conversation.id as string;
    // Só o primeiro dia deixa confirmar as chaves.
    await prisma().stay.update({
      where: { id: stayId },
      data: { checkIn: new Date(Date.now() - 3_600_000) },
    });
    await checkIn(actors, paymentId);
    await open(conversationId).expect(403);

    await client()
      .post(`/stays/${stayId}/emergency`, { kind: 'WATER' })
      .expect(201);

    const opened = await open(conversationId).expect(201);
    expect(opened.body.data.grounds).toEqual([
      expect.objectContaining({ kind: 'EMERGENCY' }),
    ]);

    const emergencyId = (
      await prisma().stayEmergency.findFirstOrThrow({ where: { stayId } })
    ).id;
    await provider()
      .patch(`/stays/emergencies/${emergencyId}/resolve`)
      .expect(200);
    await open(conversationId).expect(403);
  });

  it('does not open another conversation because of that dispute', async () => {
    const { equipmentId, bookingId, paymentId } = await createHeldBooking(
      actors,
      { startsInDays: 2 },
    );
    await openPaymentDispute(actors, { bookingId, paymentId });

    const outsider = await loginAsOutsider(app);
    const other = await as(outsider.accessToken)
      .post('/chat/conversations', {
        equipmentId,
        firstMessage: 'Boa tarde, ainda está disponível?',
      })
      .expect(201);

    await open(other.body.data.conversation.id as string).expect(403);
  });

  it('keeps one open report per person', async () => {
    const conversationId = await openConversation(
      await createApprovedEquipment(actors),
    );

    const first = await report(conversationId).expect(201);
    const second = await report(conversationId).expect(201);

    expect(second.body.data.id).toBe(first.body.data.id);
    expect(await prisma().conversationReport.count()).toBe(1);
  });

  it('asks the admin for a real reason', async () => {
    const conversationId = await openConversation(
      await createApprovedEquipment(actors),
    );
    await report(conversationId).expect(201);

    await open(conversationId, 'ver').expect(400);
    expect(await openings(conversationId)).toHaveLength(0);
  });

  it('refuses everyone who is not an admin or not in the conversation', async () => {
    const conversationId = await openConversation(
      await createApprovedEquipment(actors),
    );
    const outsider = await loginAsOutsider(app);

    await as(outsider.accessToken)
      .post(`/chat/conversations/${conversationId}/report`, { reason: 'SCAM' })
      .expect(403);
    await client().get('/chat/admin/cases').expect(403);
    await client()
      .post(`/chat/admin/conversations/${conversationId}/open`, {
        reason: REASON,
      })
      .expect(403);
  });
});
