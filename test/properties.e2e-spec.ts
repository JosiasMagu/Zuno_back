import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp, errorOf } from './helpers/app';
import { authHeader } from './helpers/auth';
import { BookingFlowActors, resetBookingFlow } from './helpers/booking-flow';
import { disconnectTestPrisma, getTestPrisma } from './helpers/db';
import {
  confirmStay,
  createApprovedProperty,
  dayFromToday,
  requestStay,
  SHORT_STAY_PROPERTY,
} from './helpers/stay-flow';

describe('Properties E2E', () => {
  let app: INestApplication;
  let actors: BookingFlowActors;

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

  function search(query: Record<string, unknown> = {}) {
    return request(actors.httpServer).get('/api/v1/properties').query(query);
  }

  async function searchIds(query: Record<string, unknown> = {}) {
    const response = await search(query);
    expect(response.status).toBe(200);
    return (response.body.data as Array<{ id: string }>).map((p) => p.id);
  }

  describe('publicação e revisão', () => {
    it('um imóvel novo espera pela revisão e só depois aparece na pesquisa', async () => {
      const created = await request(actors.httpServer)
        .post('/api/v1/properties')
        .set(authHeader(actors.provider.accessToken))
        .send(SHORT_STAY_PROPERTY);

      expect(created.status).toBe(201);
      expect(created.body.data.status).toBe('PENDING_REVIEW');
      const propertyId = created.body.data.id as string;

      expect(await searchIds()).not.toContain(propertyId);
      // Fora da pesquisa, para quem não o gere, não existe.
      const hidden = await request(actors.httpServer).get(
        `/api/v1/properties/${propertyId}`,
      );
      expect(hidden.status).toBe(404);

      const approved = await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}/approve`)
        .set(authHeader(actors.admin.accessToken))
        .send({});
      expect(approved.status).toBe(200);
      expect(approved.body.data.status).toBe('ACTIVE');

      expect(await searchIds()).toContain(propertyId);
    });

    it('recusa um modo incompleto', async () => {
      const response = await request(actors.httpServer)
        .post('/api/v1/properties')
        .set(authHeader(actors.provider.accessToken))
        .send({ ...SHORT_STAY_PROPERTY, rentalMode: 'BOTH' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        'O modo estadia curta e arrendamento exige monthlyRent, advanceMonths.',
      );
    });

    it('rejeitar guarda o motivo, e corrigir manda de novo para revisão', async () => {
      const propertyId = await createApprovedProperty(actors);

      const rejected = await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}/reject`)
        .set(authHeader(actors.admin.accessToken))
        .send({ reason: 'As fotos não mostram o interior.' });
      expect(rejected.status).toBe(200);
      expect(rejected.body.data.rejectionReason).toBe(
        'As fotos não mostram o interior.',
      );

      const edited = await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}`)
        .set(authHeader(actors.provider.accessToken))
        .send({ pricePerNight: 3000 });
      expect(edited.status).toBe(200);
      expect(edited.body.data.status).toBe('PENDING_REVIEW');
    });

    it('mudar o título de um imóvel pausado manda-o rever e a aprovação devolve-o pausado', async () => {
      const propertyId = await createApprovedProperty(actors);
      await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}/toggle`)
        .set(authHeader(actors.provider.accessToken))
        .expect(200);

      const edited = await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}`)
        .set(authHeader(actors.provider.accessToken))
        .send({ title: 'Outro título qualquer' });
      expect(edited.body.data.status).toBe('PENDING_REVIEW');

      const approved = await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}/approve`)
        .set(authHeader(actors.admin.accessToken))
        .send({});
      expect(approved.body.data.status).toBe('PAUSED');
    });

    it('gravar o formulário sem mudar nada não manda o imóvel rever', async () => {
      const propertyId = await createApprovedProperty(actors);

      const edited = await request(actors.httpServer)
        .patch(`/api/v1/properties/${propertyId}`)
        .set(authHeader(actors.provider.accessToken))
        .send(SHORT_STAY_PROPERTY);

      expect(edited.status).toBe(200);
      expect(edited.body.data.status).toBe('ACTIVE');
    });
  });

  describe('pesquisa', () => {
    it('filtra por modo, preço, comodidades e tipo', async () => {
      const propertyId = await createApprovedProperty(actors);

      expect(await searchIds({ mode: 'SHORT_STAY' })).toContain(propertyId);
      expect(await searchIds({ mode: 'LONG_TERM' })).not.toContain(propertyId);
      expect(
        await searchIds({ mode: 'SHORT_STAY', maxPrice: 3000 }),
      ).not.toContain(propertyId);
      expect(
        await searchIds({ mode: 'SHORT_STAY', minPrice: 3000, maxPrice: 4000 }),
      ).toContain(propertyId);
      expect(await searchIds({ amenities: 'WIFI' })).toContain(propertyId);
      expect(await searchIds({ amenities: 'WIFI,POOL' })).not.toContain(
        propertyId,
      );
      expect(await searchIds({ type: 'HOUSE' })).not.toContain(propertyId);
      expect(await searchIds({ city: 'maputo', bedrooms: 2 })).toContain(
        propertyId,
      );
      expect(await searchIds({ guests: 5 })).not.toContain(propertyId);
    });

    it('filtrar por preço exige o modo', async () => {
      const response = await search({ maxPrice: 4000 });

      expect(response.status).toBe(400);
    });

    it('com datas, só mostra imóveis livres nessas noites; a saída de uma estadia pode ser a entrada da seguinte', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, { inDays: 10 });

      // Um pedido por confirmar não ocupa as noites.
      expect(
        await searchIds({
          checkIn: dayFromToday(11),
          checkOut: dayFromToday(12),
        }),
      ).toContain(propertyId);

      await confirmStay(actors, stayId);

      expect(
        await searchIds({
          checkIn: dayFromToday(11),
          checkOut: dayFromToday(12),
        }),
      ).not.toContain(propertyId);
      expect(
        await searchIds({
          checkIn: dayFromToday(13),
          checkOut: dayFromToday(15),
        }),
      ).toContain(propertyId);
    });
  });

  describe('privacidade', () => {
    it('a morada e as coordenadas exactas não saem no detalhe público', async () => {
      const propertyId = await createApprovedProperty(actors);

      const publicView = await request(actors.httpServer).get(
        `/api/v1/properties/${propertyId}`,
      );
      expect(publicView.status).toBe(200);
      expect(publicView.body.data.address).toBeNull();
      expect(publicView.body.data.latitude).toBe(-25.97);

      const ownerView = await request(actors.httpServer)
        .get(`/api/v1/properties/${propertyId}`)
        .set(authHeader(actors.provider.accessToken));
      expect(ownerView.body.data.address).toBe(SHORT_STAY_PROPERTY.address);
      expect(ownerView.body.data.latitude).toBe(-25.9653123);
    });

    it('o cliente vê a morada a partir da confirmação da estadia', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, { inDays: 5 });

      const detail = () =>
        request(actors.httpServer)
          .get(`/api/v1/properties/${propertyId}`)
          .set(authHeader(actors.client.accessToken));

      expect((await detail()).body.data.address).toBeNull();

      await confirmStay(actors, stayId);

      expect((await detail()).body.data.address).toBe(
        SHORT_STAY_PROPERTY.address,
      );
    });
  });

  describe('disponibilidade e remoção', () => {
    it('o calendário mostra as noites das estadias confirmadas', async () => {
      const propertyId = await createApprovedProperty(actors);
      const stayId = await requestStay(actors, propertyId, {
        inDays: 3,
        nights: 2,
      });
      await confirmStay(actors, stayId);

      const response = await request(actors.httpServer)
        .get(`/api/v1/properties/${propertyId}/availability`)
        .query({ from: dayFromToday(0), to: dayFromToday(10) });

      expect(response.status).toBe(200);
      expect(response.body.data.occupiedNights).toEqual([
        dayFromToday(3),
        dayFromToday(4),
      ]);
    });

    it('pausar tira o imóvel da pesquisa; um dono suspenso não o reactiva', async () => {
      const propertyId = await createApprovedProperty(actors);
      const toggle = () =>
        request(actors.httpServer)
          .patch(`/api/v1/properties/${propertyId}/toggle`)
          .set(authHeader(actors.provider.accessToken));

      expect((await toggle()).body.data.status).toBe('PAUSED');
      expect(await searchIds()).not.toContain(propertyId);

      await getTestPrisma().user.update({
        where: { id: actors.provider.userId },
        data: { listingsSuspendedUntil: new Date(Date.now() + 86_400_000) },
      });

      expect((await toggle()).status).toBe(403);
    });

    it('não se remove um imóvel com estadias por terminar', async () => {
      const propertyId = await createApprovedProperty(actors);
      await requestStay(actors, propertyId, { inDays: 5 });

      const response = await request(actors.httpServer)
        .delete(`/api/v1/properties/${propertyId}`)
        .set(authHeader(actors.provider.accessToken));

      expect(errorOf(response).statusCode).toBe(400);
    });

    it('sem estadias, a remoção é um soft delete', async () => {
      const propertyId = await createApprovedProperty(actors);

      await request(actors.httpServer)
        .delete(`/api/v1/properties/${propertyId}`)
        .set(authHeader(actors.provider.accessToken))
        .expect(200);

      const stored = await getTestPrisma().property.findUniqueOrThrow({
        where: { id: propertyId },
      });
      expect(stored.status).toBe('DELETED');
      expect(await searchIds()).not.toContain(propertyId);
    });
  });
});
