import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  PaymentStatus,
  Prisma,
  ReviewAuthorRole,
} from '@prisma/client';

import { ReviewsService } from './reviews.service';
import { PrismaService } from '../../../shared/db/prisma.service';
import { PushService } from '../../../shared/push/push.service';
import { ChatService } from '../../chat/services/chat.service';

// CONSTANTES

const CLIENT_ID = 'client-uuid-001';
const OWNER_ID = 'owner-uuid-001';
const EQUIPMENT_ID = 'equipment-uuid-001';
const BOOKING_ID = 'booking-uuid-001';
const REVIEW_ID = 'review-uuid-001';
const STRANGER_ID = 'stranger-uuid-001';

// FACTORIES

const makeBooking = (overrides: Record<string, unknown> = {}) => ({
  id: BOOKING_ID,
  clientId: CLIENT_ID,
  ownerId: OWNER_ID,
  equipmentId: EQUIPMENT_ID,
  status: BookingStatus.COMPLETED,
  // O dinheiro chegou a entrar no escrow.
  payment: paidAndKept(),
  ...overrides,
});

const SERVICE_BOOKING_ID = 'service-booking-uuid-001';

const makeServiceBooking = (overrides: Record<string, unknown> = {}) => ({
  id: SERVICE_BOOKING_ID,
  clientId: CLIENT_ID,
  providerId: OWNER_ID,
  serviceId: 'service-uuid-001',
  status: 'CANCELLED',
  payment: paidAndKept(),
  ...overrides,
});

const makeReview = (overrides: Record<string, unknown> = {}) => ({
  id: REVIEW_ID,
  bookingId: BOOKING_ID,
  authorId: CLIENT_ID,
  targetId: EQUIPMENT_ID,
  authorRole: ReviewAuthorRole.CLIENT,
  rating: 5,
  comment: 'Excelente equipamento.',
  createdAt: new Date(),
  updatedAt: new Date(),
  author: { id: CLIENT_ID, name: 'Cliente', avatarUrl: null },
  ...overrides,
});

// MOCK DO PRISMA
// Inclui os modelos usados dentro das transaccoes (tx)

/** Um pagamento que entrou no escrow e com que o provider ficou. */
function paidAndKept(status: PaymentStatus = PaymentStatus.RELEASED) {
  return {
    id: 'payment-uuid-001',
    heldAt: new Date('2030-06-01T10:00:00.000Z'),
    status,
  };
}

const makePrismaMock = () => {
  const mock = {
    booking: { findUnique: jest.fn() },
    serviceBooking: { findUnique: jest.fn() },
    equipment: { findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn(), update: jest.fn() },
    // Por omissão o provider não falhou: nem strike, nem disputa perdida.
    providerStrike: { findFirst: jest.fn().mockResolvedValue(null) },
    dispute: { findFirst: jest.fn().mockResolvedValue(null) },
    review: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      aggregate: jest.fn(),
    },
    $transaction: jest.fn(),
    // As linhas cuja nota muda são trancadas antes de se agregar.
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
  return mock;
};

// SUITE PRINCIPAL

const pushMock = { send: jest.fn().mockResolvedValue(undefined) };
const chatMock = { startConversation: jest.fn().mockResolvedValue({}) };

describe('ReviewsService', () => {
  let service: ReviewsService;
  let prisma: ReturnType<typeof makePrismaMock>;

  beforeEach(async () => {
    prisma = makePrismaMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PushService, useValue: pushMock },
        { provide: ChatService, useValue: chatMock },
      ],
    }).compile();

    service = module.get<ReviewsService>(ReviewsService);
  });

  afterEach(() => jest.clearAllMocks());

  // create()

  describe('create()', () => {
    const clientDto = {
      bookingId: BOOKING_ID,
      authorRole: ReviewAuthorRole.CLIENT,
      rating: 5,
      comment: 'Excelente.',
    };

    const ownerDto = {
      bookingId: BOOKING_ID,
      authorRole: ReviewAuthorRole.PROVIDER,
      rating: 4,
      comment: 'Cliente pontual.',
    };

    // Configura $transaction para simular o callback com tx completo
    const setupHappyTx = (reviewResult = makeReview()) => {
      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) => {
          // O tx tem os mesmos metodos do prisma mock
          prisma.review.create.mockResolvedValue(reviewResult);
          prisma.review.aggregate.mockResolvedValue({
            _avg: { rating: 4.5 },
            _count: { rating: 2 },
          });
          prisma.equipment.update.mockResolvedValue({});
          prisma.user.update.mockResolvedValue({});
          return callback(prisma);
        },
      );
    };

    it('CLIENT cria avaliação com sucesso — targetId é o equipment', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx();

      const result = await service.create(CLIENT_ID, clientDto);

      expect(result.message).toBe('Avaliação submetida com sucesso.');
      expect(result.data.id).toBe(REVIEW_ID);
    });

    it('o comentário do cliente chega ao dono no chat do equipamento', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx();

      await service.create(CLIENT_ID, {
        ...clientDto,
        comment: 'Tudo impecável.',
      });
      await new Promise((r) => setImmediate(r));

      expect(chatMock.startConversation).toHaveBeenCalledWith(
        CLIENT_ID,
        expect.objectContaining({
          equipmentId: EQUIPMENT_ID,
          firstMessage: expect.stringContaining('Tudo impecável.'),
        }),
      );
    });

    it('sem comentário, ou avaliação do dono, não vai nada para o chat', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx();

      await service.create(CLIENT_ID, { ...clientDto, comment: undefined });
      await new Promise((r) => setImmediate(r));

      expect(chatMock.startConversation).not.toHaveBeenCalled();
    });

    it('OWNER cria avaliação com sucesso — targetId é o clientId', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx(
        makeReview({
          authorId: OWNER_ID,
          targetId: CLIENT_ID,
          authorRole: ReviewAuthorRole.PROVIDER,
          rating: 4,
        }),
      );

      const result = await service.create(OWNER_ID, ownerDto);
      expect(result.message).toBe('Avaliação submetida com sucesso.');
    });

    it('lança NotFoundException se booking não existe', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
        new NotFoundException('Reserva não encontrada.'),
      );
    });

    it('lança BadRequestException se booking está PENDING — não permite avaliação', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.PENDING }),
      );

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
        new BadRequestException(
          'Só é possível avaliar reservas concluídas ou canceladas.',
        ),
      );
    });

    it('lança BadRequestException se booking está CONFIRMED', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.CONFIRMED }),
      );

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('lança BadRequestException se booking está DISPUTED', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.DISPUTED }),
      );

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it.each([
      ['nunca teve pagamento', null],
      ['teve um pagamento que não chegou a entrar', { heldAt: null }],
    ])(
      'recusa avaliar uma reserva cancelada que %s',
      async (_label, payment) => {
        prisma.booking.findUnique.mockResolvedValue(
          makeBooking({ status: BookingStatus.CANCELLED, payment }),
        );

        await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
          'Só é possível avaliar uma reserva que chegou a ser paga.',
        );

        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it('recusa avaliar um serviço cancelado antes de ser pago', async () => {
      prisma.serviceBooking.findUnique.mockResolvedValue(
        makeServiceBooking({ payment: { heldAt: null } }),
      );

      await expect(
        service.create(CLIENT_ID, {
          serviceBookingId: SERVICE_BOOKING_ID,
          authorRole: ReviewAuthorRole.CLIENT,
          rating: 1,
          comment: 'Nunca apareceu.',
        }),
      ).rejects.toThrow(
        'Só é possível avaliar uma reserva que chegou a ser paga.',
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    describe('reserva cancelada', () => {
      const cancelled = (status: PaymentStatus) =>
        makeBooking({
          status: BookingStatus.CANCELLED,
          payment: paidAndKept(status),
        });
      const NOTHING_TO_REVIEW =
        'Esta reserva foi cancelada e o valor foi todo devolvido, por isso não há o que avaliar.';

      it('aceita a avaliação quando o provider ficou com parte do valor', async () => {
        prisma.booking.findUnique.mockResolvedValue(
          cancelled(PaymentStatus.PARTIALLY_REFUNDED),
        );
        prisma.review.findFirst.mockResolvedValue(null);
        setupHappyTx();

        const result = await service.create(CLIENT_ID, clientDto);

        expect(result.message).toBe('Avaliação submetida com sucesso.');
      });

      it('recusa quando o valor voltou todo ao cliente, que é o caso de reservar, pagar e cancelar', async () => {
        prisma.booking.findUnique.mockResolvedValue(
          cancelled(PaymentStatus.REFUNDED),
        );

        await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
          NOTHING_TO_REVIEW,
        );
      });

      it('aceita a do cliente quando o valor voltou por o provider ter levado strike', async () => {
        prisma.booking.findUnique.mockResolvedValue(
          cancelled(PaymentStatus.REFUNDED),
        );
        prisma.providerStrike.findFirst.mockResolvedValue({ id: 'strike-1' });
        prisma.review.findFirst.mockResolvedValue(null);
        setupHappyTx();

        const result = await service.create(CLIENT_ID, clientDto);

        expect(result.message).toBe('Avaliação submetida com sucesso.');
        expect(prisma.providerStrike.findFirst).toHaveBeenCalledWith({
          where: { bookingId: BOOKING_ID },
          select: { id: true },
        });
      });

      it('aceita a do cliente quando ganhou a disputa por inteiro', async () => {
        prisma.booking.findUnique.mockResolvedValue(
          cancelled(PaymentStatus.REFUNDED),
        );
        prisma.dispute.findFirst.mockResolvedValue({ id: 'dispute-1' });
        prisma.review.findFirst.mockResolvedValue(null);
        setupHappyTx();

        await expect(
          service.create(CLIENT_ID, clientDto),
        ).resolves.toBeDefined();
      });

      it('recusa a do provider que falhou e viu o valor voltar ao cliente', async () => {
        prisma.booking.findUnique.mockResolvedValue(
          cancelled(PaymentStatus.REFUNDED),
        );
        prisma.providerStrike.findFirst.mockResolvedValue({ id: 'strike-1' });

        await expect(
          service.create(OWNER_ID, {
            ...clientDto,
            authorRole: ReviewAuthorRole.PROVIDER,
          }),
        ).rejects.toThrow(NOTHING_TO_REVIEW);
      });
    });

    it('lança ForbiddenException se utilizador não é parte da booking', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());

      await expect(service.create(STRANGER_ID, clientDto)).rejects.toThrow(
        new ForbiddenException('Não tens permissão para avaliar esta reserva.'),
      );
    });

    it('lança ForbiddenException se OWNER tenta avaliar com papel CLIENT', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());

      // OWNER a tentar usar papel CLIENT
      await expect(service.create(OWNER_ID, clientDto)).rejects.toThrow(
        new ForbiddenException(
          'Só o cliente pode submeter uma avaliação com o papel CLIENT.',
        ),
      );
    });

    it('lança ForbiddenException se CLIENT tenta avaliar com papel OWNER', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());

      // CLIENT a tentar usar papel OWNER
      await expect(service.create(CLIENT_ID, ownerDto)).rejects.toThrow(
        new ForbiddenException(
          'Só o proprietário pode submeter uma avaliação com o papel OWNER.',
        ),
      );
    });

    it('lança BadRequestException se já existe avaliação do mesmo utilizador na mesma booking', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(makeReview()); // já existe

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
        new BadRequestException(
          'Já submeteste uma avaliação para esta reserva.',
        ),
      );
    });

    it('CLIENT: targetId é o equipmentId', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx();

      await service.create(CLIENT_ID, clientDto);

      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ targetId: EQUIPMENT_ID }),
        }),
      );
    });

    it('OWNER: targetId é o clientId', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx(makeReview({ authorId: OWNER_ID, targetId: CLIENT_ID }));

      await service.create(OWNER_ID, ownerDto);

      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ targetId: CLIENT_ID }),
        }),
      );
    });

    it('CLIENT: recalcula rating do equipment E do owner após avaliação', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);

      const aggregateMock = jest.fn().mockResolvedValue({
        _avg: { rating: 4.5 },
        _count: { rating: 2 },
      });

      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) => {
          prisma.review.create.mockResolvedValue(makeReview());
          prisma.review.aggregate = aggregateMock;
          prisma.equipment.update.mockResolvedValue({});
          prisma.user.update.mockResolvedValue({});
          return callback(prisma);
        },
      );

      await service.create(CLIENT_ID, clientDto);

      // aggregate chamado 2 vezes: 1 para equipment, 1 para owner
      expect(aggregateMock).toHaveBeenCalledTimes(2);
      // equipment.update e user.update cada um chamado 1 vez
      expect(prisma.equipment.update).toHaveBeenCalledTimes(1);
      expect(prisma.user.update).toHaveBeenCalledTimes(1);
    });

    it('OWNER: recalcula apenas rating do cliente (não do equipment)', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);

      const aggregateMock = jest.fn().mockResolvedValue({
        _avg: { rating: 4.0 },
        _count: { rating: 1 },
      });

      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) => {
          prisma.review.create.mockResolvedValue(
            makeReview({
              authorId: OWNER_ID,
              targetId: CLIENT_ID,
              authorRole: ReviewAuthorRole.PROVIDER,
            }),
          );
          prisma.review.aggregate = aggregateMock;
          prisma.user.update.mockResolvedValue({});
          return callback(prisma);
        },
      );

      await service.create(OWNER_ID, ownerDto);

      // aggregate chamado apenas 1 vez (so para o cliente)
      expect(aggregateMock).toHaveBeenCalledTimes(1);
      // equipment.update nunca e chamado quando OWNER avalia
      expect(prisma.equipment.update).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledTimes(1);
    });

    it('usa $transaction — create directo no prisma nunca é chamado fora da transacção', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
      setupHappyTx();

      await service.create(CLIENT_ID, clientDto);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });

  // findByEquipment()

  describe('findByEquipment()', () => {
    it('lança NotFoundException se equipment não existe', async () => {
      prisma.equipment.findUnique.mockResolvedValue(null);

      await expect(
        service.findByEquipment(EQUIPMENT_ID, { page: 1, limit: 10 }),
      ).rejects.toThrow(new NotFoundException('Equipamento não encontrado.'));
    });

    it('filtra apenas avaliações de CLIENT (não de OWNER)', async () => {
      prisma.equipment.findUnique.mockResolvedValue({ id: EQUIPMENT_ID });
      prisma.review.findMany.mockResolvedValue([makeReview()]);
      prisma.review.count.mockResolvedValue(1);

      await service.findByEquipment(EQUIPMENT_ID, { page: 1, limit: 10 });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).toMatchObject({
        targetId: EQUIPMENT_ID,
        authorRole: ReviewAuthorRole.CLIENT,
      });
    });

    it('devolve lista com dados correctos', async () => {
      prisma.equipment.findUnique.mockResolvedValue({ id: EQUIPMENT_ID });
      prisma.review.findMany.mockResolvedValue([makeReview()]);
      prisma.review.count.mockResolvedValue(1);

      const result = await service.findByEquipment(EQUIPMENT_ID, {
        page: 1,
        limit: 10,
      });

      expect(result.message).toBe('Avaliações obtidas com sucesso.');
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe(REVIEW_ID);
    });

    it('devolve meta de paginação correcta', async () => {
      prisma.equipment.findUnique.mockResolvedValue({ id: EQUIPMENT_ID });
      prisma.review.findMany.mockResolvedValue([makeReview()]);
      prisma.review.count.mockResolvedValue(20);

      const result = await service.findByEquipment(EQUIPMENT_ID, {
        page: 2,
        limit: 5,
      });

      expect(result.meta).toMatchObject({
        page: 2,
        limit: 5,
        total: 20,
        totalPages: 4,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('hasPreviousPage = false na primeira página', async () => {
      prisma.equipment.findUnique.mockResolvedValue({ id: EQUIPMENT_ID });
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      const result = await service.findByEquipment(EQUIPMENT_ID, {
        page: 1,
        limit: 10,
      });
      expect(result.meta.hasPreviousPage).toBe(false);
    });
  });

  // findByUser()

  describe('findByUser()', () => {
    it('lança NotFoundException se utilizador não existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.findByUser(OWNER_ID, { page: 1, limit: 10 }),
      ).rejects.toThrow(new NotFoundException('Utilizador não encontrado.'));
    });

    it('junta as avaliações recebidas como provider e como cliente', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: OWNER_ID });
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      await service.findByUser(OWNER_ID, { page: 1, limit: 10 });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).toMatchObject({
        OR: [
          expect.objectContaining({ authorRole: ReviewAuthorRole.CLIENT }),
          { authorRole: ReviewAuthorRole.PROVIDER, targetId: OWNER_ID },
        ],
      });
    });

    it('filtra por authorRole quando fornecido', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: OWNER_ID });
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      await service.findByUser(OWNER_ID, {
        page: 1,
        limit: 10,
        authorRole: ReviewAuthorRole.CLIENT,
      });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).toMatchObject({ authorRole: ReviewAuthorRole.CLIENT });
    });

    it('não filtra por authorRole quando não fornecido', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: OWNER_ID });
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      await service.findByUser(OWNER_ID, { page: 1, limit: 10 });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).not.toHaveProperty('authorRole');
    });

    it('devolve meta de paginação correcta', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: OWNER_ID });
      prisma.review.findMany.mockResolvedValue([makeReview()]);
      prisma.review.count.mockResolvedValue(10);

      const result = await service.findByUser(OWNER_ID, { page: 1, limit: 5 });

      expect(result.meta).toMatchObject({
        page: 1,
        limit: 5,
        total: 10,
        totalPages: 2,
        hasNextPage: true,
        hasPreviousPage: false,
      });
    });
  });

  // findMyReviews()

  describe('findMyReviews()', () => {
    it('filtra por authorId do utilizador autenticado', async () => {
      prisma.review.findMany.mockResolvedValue([makeReview()]);
      prisma.review.count.mockResolvedValue(1);

      await service.findMyReviews(CLIENT_ID, { page: 1, limit: 10 });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).toMatchObject({ authorId: CLIENT_ID });
    });

    it('filtra por bookingId quando fornecido', async () => {
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      await service.findMyReviews(CLIENT_ID, {
        page: 1,
        limit: 10,
        bookingId: BOOKING_ID,
      });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).toMatchObject({ bookingId: BOOKING_ID });
    });

    it('não filtra por bookingId quando não fornecido', async () => {
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      await service.findMyReviews(CLIENT_ID, { page: 1, limit: 10 });

      const where = (
        prisma.review.findMany.mock.calls[0][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(where).not.toHaveProperty('bookingId');
    });

    it('devolve mensagem correcta', async () => {
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);

      const result = await service.findMyReviews(CLIENT_ID, {
        page: 1,
        limit: 10,
      });
      expect(result.message).toBe('As tuas avaliações obtidas com sucesso.');
    });

    it('devolve meta de paginação correcta', async () => {
      prisma.review.findMany.mockResolvedValue([makeReview()]);
      prisma.review.count.mockResolvedValue(7);

      const result = await service.findMyReviews(CLIENT_ID, {
        page: 1,
        limit: 5,
      });

      expect(result.meta).toMatchObject({
        page: 1,
        limit: 5,
        total: 7,
        totalPages: 2,
        hasNextPage: true,
        hasPreviousPage: false,
      });
    });
  });

  // canReview()

  describe('canReview()', () => {
    it('lança NotFoundException se booking não existe', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);

      await expect(service.canReview(CLIENT_ID, BOOKING_ID)).rejects.toThrow(
        new NotFoundException('Reserva não encontrada.'),
      );
    });

    it('devolve canReview=false se utilizador não é participante', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());

      const result = await service.canReview(STRANGER_ID, BOOKING_ID);

      expect(result.data.canReview).toBe(false);
      expect(result.data.reason).toBe('Não és participante desta reserva.');
    });

    it('devolve canReview=false se booking não está num status avaliável (PENDING)', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.PENDING }),
      );

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);

      expect(result.data.canReview).toBe(false);
      expect(result.data.reason).toBe(
        'A reserva ainda não está concluída ou cancelada.',
      );
    });

    it('devolve canReview=false se booking está CONFIRMED', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.CONFIRMED }),
      );

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);
      expect(result.data.canReview).toBe(false);
    });

    it('devolve canReview=false se utilizador já avaliou', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(makeReview()); // já existe

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);

      expect(result.data.canReview).toBe(false);
      expect(result.data.reason).toBe('Já avaliaste esta reserva.');
    });

    it('CLIENT pode avaliar — devolve canReview=true e role=CLIENT', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);

      expect(result.data.canReview).toBe(true);
      expect(result.data.role).toBe(ReviewAuthorRole.CLIENT);
    });

    it('OWNER pode avaliar — devolve canReview=true e role=OWNER', async () => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);

      const result = await service.canReview(OWNER_ID, BOOKING_ID);

      expect(result.data.canReview).toBe(true);
      expect(result.data.role).toBe(ReviewAuthorRole.PROVIDER);
    });

    it('diz que não se pode avaliar uma reserva que não chegou a ser paga', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.CANCELLED, payment: null }),
      );

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);

      expect(result.data).toEqual({
        canReview: false,
        reason: 'A reserva não chegou a ser paga.',
      });
    });

    it('diz o mesmo de um serviço cancelado antes de ser pago', async () => {
      prisma.serviceBooking.findUnique.mockResolvedValue(
        makeServiceBooking({ payment: { heldAt: null } }),
      );

      const result = await service.canReviewServiceBooking(
        CLIENT_ID,
        SERVICE_BOOKING_ID,
      );

      expect(result.data).toEqual({
        canReview: false,
        reason: 'A reserva não chegou a ser paga.',
      });
    });

    it('deixa avaliar um serviço cancelado em que o provider ficou com o valor', async () => {
      prisma.serviceBooking.findUnique.mockResolvedValue(makeServiceBooking());
      prisma.review.findFirst.mockResolvedValue(null);

      const result = await service.canReviewServiceBooking(
        CLIENT_ID,
        SERVICE_BOOKING_ID,
      );

      expect(result.data.canReview).toBe(true);
    });

    it('reserva cancelada com retenção também se avalia', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({
          status: BookingStatus.CANCELLED,
          payment: paidAndKept(PaymentStatus.PARTIALLY_REFUNDED),
        }),
      );
      prisma.review.findFirst.mockResolvedValue(null);

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);
      expect(result.data.canReview).toBe(true);
    });

    it('reserva cancelada com o valor todo devolvido não se avalia', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({
          status: BookingStatus.CANCELLED,
          payment: paidAndKept(PaymentStatus.REFUNDED),
        }),
      );

      const result = await service.canReview(CLIENT_ID, BOOKING_ID);

      expect(result.data).toEqual({
        canReview: false,
        reason:
          'Esta reserva foi cancelada e o valor foi todo devolvido, por isso não há o que avaliar.',
      });
    });
  });

  // As duas notas de uma conta e as avaliações em simultâneo

  describe('notas da conta e concorrência', () => {
    const clientDto = {
      bookingId: BOOKING_ID,
      authorRole: ReviewAuthorRole.CLIENT,
      rating: 5,
    };
    const providerDto = {
      bookingId: BOOKING_ID,
      authorRole: ReviewAuthorRole.PROVIDER,
      rating: 2,
    };

    const runInTransaction = () => {
      prisma.$transaction.mockImplementation(
        (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
      );
      prisma.review.create.mockResolvedValue(makeReview());
      prisma.review.aggregate.mockResolvedValue({
        _avg: { rating: 4.5 },
        _count: { rating: 2 },
      });
    };

    beforeEach(() => {
      prisma.booking.findUnique.mockResolvedValue(makeBooking());
      prisma.review.findFirst.mockResolvedValue(null);
    });

    it('a avaliação do cliente entra na nota do provider, e não na de cliente dele', async () => {
      runInTransaction();

      await service.create(CLIENT_ID, clientDto);

      expect(prisma.user.update).toHaveBeenCalledTimes(1);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: OWNER_ID },
        data: { providerRating: 4.5, providerReviews: 2 },
      });
    });

    it('a avaliação do provider entra na nota de cliente, e não mexe na de provider', async () => {
      runInTransaction();

      await service.create(OWNER_ID, providerDto);

      expect(prisma.user.update).toHaveBeenCalledTimes(1);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: CLIENT_ID },
        data: { clientRating: 4.5, clientReviews: 2 },
      });
    });

    it('a nota do provider conta só o que os clientes disseram dos anúncios dele', async () => {
      runInTransaction();

      await service.create(CLIENT_ID, clientDto);

      expect(prisma.review.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            authorRole: ReviewAuthorRole.CLIENT,
            OR: [
              { booking: { is: { ownerId: OWNER_ID } } },
              { serviceBooking: { is: { providerId: OWNER_ID } } },
              { stay: { is: { ownerId: OWNER_ID } } },
            ],
          },
        }),
      );
    });

    it('tranca o anúncio e a conta antes de gravar e de agregar', async () => {
      runInTransaction();

      await service.create(CLIENT_ID, clientDto);

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
      const lastLock = Math.max(...prisma.$queryRaw.mock.invocationCallOrder);
      expect(lastLock).toBeLessThan(
        prisma.review.create.mock.invocationCallOrder[0],
      );
      expect(lastLock).toBeLessThan(
        prisma.review.aggregate.mock.invocationCallOrder[0],
      );
    });

    it('responde 400 quando a base recusa a segunda avaliação da mesma reserva', async () => {
      prisma.$transaction.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toThrow(
        new BadRequestException(
          'Já submeteste uma avaliação para esta reserva.',
        ),
      );
    });

    it('deixa passar os outros erros da base como estão', async () => {
      const failure = new Error('ligação perdida');
      prisma.$transaction.mockRejectedValue(failure);

      await expect(service.create(CLIENT_ID, clientDto)).rejects.toBe(failure);
    });
  });

  describe('avaliações recebidas por uma conta', () => {
    const whereOf = () =>
      (prisma.review.findMany.mock.calls[0][0] as { where: unknown }).where;

    const asProvider = {
      authorRole: ReviewAuthorRole.CLIENT,
      OR: [
        { booking: { is: { ownerId: OWNER_ID } } },
        { serviceBooking: { is: { providerId: OWNER_ID } } },
        { stay: { is: { ownerId: OWNER_ID } } },
      ],
    };
    const asClient = {
      authorRole: ReviewAuthorRole.PROVIDER,
      targetId: OWNER_ID,
    };

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue({ id: OWNER_ID });
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.count.mockResolvedValue(0);
    });

    it('sem filtro, traz as que recebeu como provider e como cliente', async () => {
      await service.findByUser(OWNER_ID, {});

      expect(whereOf()).toEqual({ OR: [asProvider, asClient] });
    });

    it('authorRole=CLIENT traz as que os clientes deixaram aos anúncios dela', async () => {
      await service.findByUser(OWNER_ID, {
        authorRole: ReviewAuthorRole.CLIENT,
      });

      expect(whereOf()).toEqual(asProvider);
    });

    it('authorRole=PROVIDER traz as que os providers lhe deixaram como cliente', async () => {
      await service.findByUser(OWNER_ID, {
        authorRole: ReviewAuthorRole.PROVIDER,
      });

      expect(whereOf()).toEqual(asClient);
    });
  });

  describe('reply()', () => {
    const reviewFor = (overrides: Record<string, unknown> = {}) =>
      makeReview({
        authorRole: ReviewAuthorRole.CLIENT,
        author: {
          id: CLIENT_ID,
          name: 'Cliente',
          avatarUrl: null,
          pushToken: 'push-client',
        },
        booking: { ownerId: OWNER_ID, clientId: CLIENT_ID },
        serviceBooking: null,
        stay: null,
        ...overrides,
      });

    it('o dono responde à avaliação do cliente, e o cliente é avisado', async () => {
      prisma.review.findUnique.mockResolvedValue(reviewFor());
      prisma.review.update.mockResolvedValue(
        makeReview({ reply: 'Obrigado!', repliedAt: new Date() }),
      );

      const result = await service.reply(OWNER_ID, REVIEW_ID, {
        reply: 'Obrigado!',
      });

      expect(prisma.review.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ reply: 'Obrigado!' }),
        }),
      );
      expect(result.data.reply).toBe('Obrigado!');
      expect(pushMock.send).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'push-client' }),
      );
    });

    it('recusa quem não foi avaliado (o próprio autor ou outra pessoa)', async () => {
      prisma.review.findUnique.mockResolvedValue(reviewFor());

      await expect(
        service.reply(CLIENT_ID, REVIEW_ID, { reply: 'Eu mesmo' }),
      ).rejects.toThrow(
        'Só quem foi avaliado pode responder a esta avaliação.',
      );
      expect(prisma.review.update).not.toHaveBeenCalled();
    });
  });
});
