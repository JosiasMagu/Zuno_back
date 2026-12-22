import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  BookingStatus,
  PaymentStatus,
  Prisma,
  PropertyStatus,
  UserRole,
} from '@prisma/client';

import { ApiErrors } from '../../../common/exceptions/api.exception';
import { ErrorCode } from '../../../common/exceptions/error-codes';
import {
  AuditService,
  SYSTEM_ACTOR_ID,
} from '../../../shared/audit/audit.service';
import type { CancellingParty } from '../../../shared/bookings/cancelling-party';
import {
  DEPOSIT_CLAIM_WINDOW_HOURS,
  LATE_CANCELLATION_RETENTION_PERCENT,
  percentOf,
  roundMoney,
  STAY_OPEN_REQUESTS_PER_CLIENT,
} from '../../../shared/constants/policy';
import { applyWelcomeOffer } from '../../../shared/promotions/welcome-offer';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  runSerializable,
  writeConflict,
} from '../../../shared/db/serializable-transaction';
import { OPEN_DISPUTES } from '../../../shared/disputes/open-disputes';
import { MetricsService } from '../../../shared/metrics/metrics.service';
import { PushService } from '../../../shared/push/push.service';
import { itemFailureOf } from '../../../shared/scheduling/job-failures';
import { processDue } from '../../../shared/scheduling/process-due';
import { issueProviderStrike } from '../../../shared/strikes/provider-strikes';
import { RENTAL_PAID_OUT_STATUSES } from '../../payments/payment-states';
import {
  CancelledPaymentOutcome,
  EscrowRefundService,
} from '../../payments/services/escrow-refund.service';
import { expiryReason } from '../../payments/unpaid-reservation';
import {
  offersShortStay,
  propertyCarriesOnStays,
} from '../../properties/property-rules';
import { CreateStayDto } from '../dto/create-stay.dto';
import { FindStaysQueryDto } from '../dto/find-stays-query.dto';
import { StayQuoteQueryDto } from '../dto/stay-quote-query.dto';
import { StayReasonDto } from '../dto/stay-reason.dto';
import { StayPresenter } from '../presenters/stay.presenter';
import {
  isStayUnderway,
  earlyCheckOutAt,
  earlyCheckOutDay,
  ADDRESS_VISIBLE_STAY_STATUSES,
  atBusinessTime,
  hostResponseDeadline,
  isLateClientCancellation,
  OPEN_STAY_STATUSES,
  priceStay,
  resolveStayNights,
  StayNights,
  StayPrice,
  stayPaymentDeadline,
  staysOccupying,
} from '../stay-rules';

const USER_SELECT = { id: true, name: true, avatarUrl: true } as const;

const PRIMARY_PHOTO = {
  where: { isPrimary: true },
  take: 1,
  select: { url: true },
} as const;

const PROPERTY_SUMMARY_SELECT = {
  id: true,
  title: true,
  city: true,
  neighbourhood: true,
  status: true,
  photos: PRIMARY_PHOTO,
} as const;

const STAY_LIST_INCLUDE = {
  property: { select: PROPERTY_SUMMARY_SELECT },
  client: { select: USER_SELECT },
  owner: { select: USER_SELECT },
} satisfies Prisma.StayInclude;

const STAY_DETAIL_INCLUDE = {
  property: { select: { ...PROPERTY_SUMMARY_SELECT, address: true } },
  client: { select: USER_SELECT },
  // O telefone só sai para o hóspede durante a estadia (ver findOne).
  owner: { select: { ...USER_SELECT, phone: true } },
  emergencies: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      kind: true,
      note: true,
      createdAt: true,
      resolvedAt: true,
    },
  },
  payment: {
    select: {
      id: true,
      status: true,
      totalCharged: true,
      depositStatus: true,
      mpesaReference: true,
      receiptNumber: true,
      heldAt: true,
      releasedAt: true,
      declaredAt: true,
    },
  },
} satisfies Prisma.StayInclude;

/** O que um cancelamento ou uma resposta do dono precisa de saber da estadia. */
const STAY_FOR_DECISION_INCLUDE = {
  property: { select: { id: true, title: true, status: true } },
  client: { select: { id: true, name: true, pushToken: true } },
  owner: { select: { id: true, name: true, pushToken: true } },
  payment: { select: { id: true } },
} satisfies Prisma.StayInclude;

type StayForDecision = Prisma.StayGetPayload<{
  include: typeof STAY_FOR_DECISION_INCLUDE;
}>;

const STAY_CHANGED =
  'A estadia mudou de estado enquanto o pedido era tratado. Actualiza e tenta de novo.';

const NIGHTS_TAKEN = 'Algumas dessas noites já estão reservadas.';

const OTHER_REQUEST_CONFIRMED =
  'O dono confirmou outro pedido para estas noites.';

const HOST_DID_NOT_ANSWER = 'O dono não respondeu ao pedido a tempo.';

/** Quantas estadias cada job trata de cada vez. */
const JOB_BATCH_SIZE = 50;

const HOUR_MS = 60 * 60 * 1000;

/** Uma estadia validada e com preço, pronta a inserir se as noites estiverem livres. */
interface StayPlan extends StayNights, StayPrice {
  checkInAt: Date;
  checkOutAt: Date;
  guests: number;
}

/** O imóvel no que uma estadia precisa dele. */
type BookableProperty = Prisma.PropertyGetPayload<{
  include: {
    owner: { select: { name: true; pushToken: true; isActive: true } };
  };
}>;

/** O que se sabe sobre um cancelamento antes de o aplicar na transacção. */
interface StayCancellation {
  actorId: string;
  reason: string | null;
  cancelledBy: CancellingParty;
  /** O cliente cancela a menos do prazo gratuito da hora de entrada. */
  isLateClientCancellation: boolean;
  /** O dono cancela uma estadia que ele próprio tinha confirmado. */
  issuesProviderStrike: boolean;
}

/** O que o cancelamento fez ao dinheiro. É o que fica em auditoria. */
interface CancellationMoney {
  paymentOutcome: CancelledPaymentOutcome;
  clientRefund?: number;
  providerCompensation?: number;
  platformCut?: number;
}

@Injectable()
export class StaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly push: PushService,
    private readonly metrics: MetricsService,
    private readonly escrowRefunds: EscrowRefundService,
  ) {}

  /** O preço de uma estadia, sem criar nada, e se as noites estão livres. */
  async quote(query: StayQuoteQueryDto) {
    const property = await this.loadBookable(query.propertyId);
    this.assertBookable(property, null);

    const plan = this.planStay(property, {
      checkIn: query.checkIn,
      checkOut: query.checkOut,
      guests: query.guests ?? 1,
    });

    const taken = await this.prisma.stay.count({
      where: { propertyId: property.id, ...staysOccupying(plan) },
    });

    return {
      message: 'Orçamento calculado com sucesso.',
      data: {
        nights: plan.nights,
        rentalAmount: plan.rentalAmount,
        cleaningFee: plan.cleaningFee,
        depositAmount: plan.depositAmount,
        totalAmount: plan.totalAmount,
        checkInAt: plan.checkInAt,
        checkOutAt: plan.checkOutAt,
        available: taken === 0,
      },
    };
  }

  /**
   * O cliente pede uma estadia. O pedido não ocupa as noites: fica à espera
   * do dono, que tem um prazo para confirmar ou recusar.
   */
  async create(clientId: string, dto: CreateStayDto) {
    const property = await this.loadBookable(dto.propertyId);
    this.assertBookable(property, clientId);

    const plan = this.planStay(property, dto);

    const stay = await runSerializable(
      this.prisma,
      (tx) =>
        this.insertIfNightsFree(tx, {
          clientId,
          property,
          plan,
          note: dto.note ?? null,
        }),
      writeConflict(
        'Outro pedido para este imóvel entrou ao mesmo tempo. Tenta de novo.',
      ),
    );

    await this.audit.record({
      action: AuditAction.STAY_CREATED,
      actorId: clientId,
      targetType: 'Stay',
      targetId: stay.id,
      amount: stay.totalAmount,
      metadata: { propertyId: property.id, nights: plan.nights },
    });

    this.metrics.businessEvents.inc({ event: 'stay_requested' });

    this.notify(property.owner.pushToken, {
      title: '🏠 Novo pedido de estadia',
      body: `${stay.client.name} quer ficar em "${property.title}" ${plan.nights} noite(s). Tens até ${this.formatDeadline(stay.expiresAt)} para responder.`,
      data: { type: 'stay_request', stayId: stay.id },
    });

    return {
      message: 'Pedido de estadia enviado. O dono tem 24 horas para responder.',
      data: StayPresenter.toListItem(stay),
    };
  }

  /** As estadias do cliente. O admin vê todas. */
  async findMine(userId: string, query: FindStaysQueryDto) {
    const viewer = await this.viewerOrThrow(userId);

    return this.paginate(
      {
        ...(viewer.role === UserRole.ADMIN ? {} : { clientId: userId }),
        ...(query.status ? { status: query.status } : {}),
      },
      query,
      'Estadias obtidas com sucesso.',
    );
  }

  /** As estadias nos imóveis do dono. O admin vê todas. */
  async findHosting(userId: string, query: FindStaysQueryDto) {
    const viewer = await this.viewerOrThrow(userId);

    return this.paginate(
      {
        ...(viewer.role === UserRole.ADMIN ? {} : { ownerId: userId }),
        ...(query.status ? { status: query.status } : {}),
      },
      query,
      'Estadias dos teus imóveis obtidas com sucesso.',
    );
  }

  async findOne(userId: string, id: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id },
      include: STAY_DETAIL_INCLUDE,
    });

    if (!stay) throw new NotFoundException('Estadia não encontrada.');

    const viewer = await this.viewerOrThrow(userId);
    const isAdmin = viewer.role === UserRole.ADMIN;

    if (!isAdmin && stay.clientId !== userId && stay.ownerId !== userId) {
      throw new ForbiddenException('Não tens permissão para ver esta estadia.');
    }

    const seesAddress =
      isAdmin ||
      stay.ownerId === userId ||
      ADDRESS_VISIBLE_STAY_STATUSES.includes(stay.status);
    // Para ligar ao dono numa emergência, só enquanto a estadia decorre.
    const seesOwnerPhone =
      stay.clientId === userId &&
      isStayUnderway({
        ...stay,
        paymentHeld: stay.payment?.status === PaymentStatus.HELD,
      });

    return {
      message: 'Estadia obtida com sucesso.',
      data: StayPresenter.toDetails(stay, { seesAddress, seesOwnerPhone }),
    };
  }

  /**
   * O dono confirma o pedido. As noites passam a estar ocupadas e o cliente
   * tem prazo para pagar. Os outros pedidos para as mesmas noites deixam de
   * poder ser confirmados, por isso ficam recusados e os clientes avisados.
   */
  async confirm(userId: string, id: string) {
    const stay = await this.loadForDecision(id);
    await this.assertHost(userId, stay, 'confirmar');

    if (stay.status !== BookingStatus.PENDING) {
      throw new BadRequestException(
        'Apenas pedidos pendentes podem ser confirmados.',
      );
    }
    this.assertBeforeCheckIn(stay);

    const { confirmed, declined } = await runSerializable(
      this.prisma,
      (tx) => this.applyConfirmation(tx, stay, userId),
      writeConflict(STAY_CHANGED),
    );

    this.metrics.businessEvents.inc({ event: 'stay_confirmed' });

    this.notify(stay.client.pushToken, {
      title: '✅ Estadia confirmada',
      body: `${stay.owner.name} confirmou a tua estadia em "${stay.property.title}". Paga até ${this.formatDeadline(confirmed.expiresAt)} para a garantir.`,
      data: { type: 'stay', stayId: id },
    });

    for (const other of declined) {
      this.notify(other.client.pushToken, {
        title: 'Pedido de estadia recusado',
        body: `As noites que pediste em "${stay.property.title}" já foram reservadas.`,
        data: { type: 'stay', stayId: other.id },
      });
    }

    return {
      message: 'Estadia confirmada. O cliente já pode pagar.',
      data: StayPresenter.toListItem(confirmed),
    };
  }

  /** O dono recusa o pedido. Ainda não há dinheiro, por isso não há strike. */
  async decline(userId: string, id: string, dto: StayReasonDto) {
    const stay = await this.loadForDecision(id);
    await this.assertHost(userId, stay, 'recusar');

    if (stay.status !== BookingStatus.PENDING) {
      throw new BadRequestException(
        'Apenas pedidos pendentes podem ser recusados.',
      );
    }

    const reason = dto.reason ?? 'Pedido recusado pelo dono.';

    // A condição repete-se na escrita: se o pedido mudou entretanto, nada muda.
    const { count } = await this.prisma.stay.updateMany({
      where: { id, status: BookingStatus.PENDING },
      data: {
        status: BookingStatus.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: reason,
        expiresAt: null,
      },
    });

    if (count === 0) {
      throw ApiErrors.conflict(ErrorCode.CONFLICT, STAY_CHANGED);
    }

    await this.audit.record({
      action: AuditAction.STAY_DECLINED,
      actorId: userId,
      targetType: 'Stay',
      targetId: id,
      metadata: { reason },
    });

    this.notify(stay.client.pushToken, {
      title: 'Pedido de estadia recusado',
      body: `${stay.owner.name} recusou o teu pedido para "${stay.property.title}".`,
      data: { type: 'stay', stayId: id },
    });

    const declined = await this.prisma.stay.findUniqueOrThrow({
      where: { id },
      include: STAY_LIST_INCLUDE,
    });

    return {
      message: 'Pedido recusado.',
      data: StayPresenter.toListItem(declined),
    };
  }

  /**
   * Cancela uma estadia pendente ou confirmada, com a política do aluguer:
   * o cliente cancela de graça até 48 horas antes da entrada e, depois disso,
   * perde 30% das noites para o dono; o dono que cancela uma estadia
   * confirmada devolve tudo e leva um strike. Com a entrada já passada e o
   * dinheiro retido, o cliente já não cancela: confirma as chaves ou abre
   * uma disputa.
   */
  async cancel(userId: string, id: string, dto: StayReasonDto) {
    const stay = await this.loadForDecision(id);
    const viewer = await this.viewerOrThrow(userId);

    const isAdmin = viewer.role === UserRole.ADMIN;
    const byClient = stay.clientId === userId;
    const byOwner = stay.ownerId === userId;

    if (!isAdmin && !byClient && !byOwner) {
      throw new ForbiddenException(
        'Não tens permissão para cancelar esta estadia.',
      );
    }

    this.assertCancellable(stay.status);

    const cancellation: StayCancellation = {
      actorId: userId,
      reason: dto.reason ?? null,
      cancelledBy: byClient ? 'CLIENT' : byOwner ? 'PROVIDER' : 'ADMIN',
      isLateClientCancellation:
        byClient && isLateClientCancellation(stay.checkInAt),
      issuesProviderStrike:
        byOwner && !isAdmin && stay.status === BookingStatus.CONFIRMED,
    };

    const cancelled = await runSerializable(
      this.prisma,
      (tx) => this.applyCancellation(tx, stay, cancellation),
      writeConflict(STAY_CHANGED),
      8000,
    );

    const recipient = byClient ? stay.owner : stay.client;
    this.notify(recipient.pushToken, {
      title: '❌ Estadia cancelada',
      body: byClient
        ? `${stay.client.name} cancelou a estadia em "${stay.property.title}".`
        : `A tua estadia em "${stay.property.title}" foi cancelada.`,
      data: { type: 'stay', stayId: id },
    });

    return {
      message: 'Estadia cancelada com sucesso.',
      data: StayPresenter.toListItem(cancelled),
    };
  }

  /**
   * Segundo checkpoint do escrow: depois da saída, o dono confirma que a casa
   * ficou em ordem. A estadia conclui e a caução volta ao cliente. Para
   * reclamar a caução por dano, o dono abre antes uma reclamação
   * (POST /disputes/deposit-claim com stayId).
   */
  async confirmCheckout(userId: string, id: string) {
    const stay = await this.loadForDecision(id);
    await this.assertHost(userId, stay, 'concluir');

    if (stay.status !== BookingStatus.ACTIVE) {
      throw new BadRequestException(
        'Só se conclui uma estadia a decorrer (com as chaves entregues).',
      );
    }

    const completed = await runSerializable(
      this.prisma,
      (tx) => this.applyCheckout(tx, stay, userId),
      writeConflict(STAY_CHANGED),
      8000,
    );

    await this.audit.record({
      action: AuditAction.STAY_CHECKOUT_CONFIRMED,
      actorId: userId,
      targetType: 'Stay',
      targetId: id,
      metadata: { depositReturned: completed.depositReturned },
    });

    this.notifyStayCompleted(stay);

    return {
      message: 'Saída confirmada e estadia concluída.',
      data: StayPresenter.toListItem(completed.stay),
    };
  }

  /**
   * O cliente sai antes do fim. A estadia continua a decorrer até o dono
   * confirmar que a casa ficou em ordem (e devolver a caução), mas a saída
   * passa a ser agora: as noites que sobravam voltam a estar livres no
   * calendário. As noites já pagas não se devolvem.
   */
  async leaveEarly(userId: string, id: string) {
    const stay = await this.loadForDecision(id);

    if (stay.clientId !== userId) {
      throw new ForbiddenException(
        'Só o hóspede pode terminar a estadia mais cedo.',
      );
    }
    if (stay.status !== BookingStatus.ACTIVE || stay.leftEarlyAt) {
      throw new BadRequestException(
        'Só se sai mais cedo de uma estadia a decorrer (com as chaves entregues).',
      );
    }

    const now = new Date();
    if (stay.checkOutAt.getTime() <= now.getTime()) {
      throw new BadRequestException(
        'A estadia já chegou ao fim: falta o dono confirmar a saída.',
      );
    }

    const newCheckOut = earlyCheckOutDay(stay.checkIn, now);
    const updated = await this.prisma.stay.updateMany({
      where: { id, status: BookingStatus.ACTIVE, leftEarlyAt: null },
      data: {
        checkOut: newCheckOut,
        checkOutAt: earlyCheckOutAt(stay.checkInAt, now),
        leftEarlyAt: now,
      },
    });
    if (updated.count !== 1) {
      throw ApiErrors.conflict(ErrorCode.CONFLICT, STAY_CHANGED);
    }

    await this.audit.record({
      action: AuditAction.STAY_LEFT_EARLY,
      actorId: userId,
      targetType: 'Stay',
      targetId: id,
      metadata: {
        plannedCheckOut: stay.checkOut.toISOString(),
        newCheckOut: newCheckOut.toISOString(),
      },
    });

    this.notify(stay.owner.pushToken, {
      title: '🚪 Saída antecipada',
      body: `${stay.client.name} saiu mais cedo de "${stay.property.title}". Confirma que a casa ficou em ordem para devolver a caução.`,
      data: { type: 'stay', stayId: id },
    });

    return {
      message:
        'Saída registada. O dono vai confirmar que a casa ficou em ordem.',
      data: (await this.findOne(userId, id)).data,
    };
  }

  /**
   * Expira os pedidos a que o dono não respondeu e as estadias confirmadas
   * que não foram pagas a tempo. Deixam de ocupar as noites. Chamado pelo
   * StaysScheduler.
   */
  async expireDue(): Promise<number> {
    const now = new Date();

    return processDue({
      fetchBatch: (seenIds) =>
        this.prisma.stay.findMany({
          where: { id: { notIn: seenIds }, ...this.pastDeadline(now) },
          select: { id: true },
          orderBy: { expiresAt: 'asc' },
          take: JOB_BATCH_SIZE,
        }),
      handle: (stay) => this.expireStay(stay.id, now),
      onFailure: itemFailureOf('stays-expire'),
    });
  }

  /**
   * Devolve a caução das estadias cuja janela de reclamação fechou sem o dono
   * confirmar a saída nem reclamar. Chamado pelo StaysScheduler.
   */
  async autoReturnDepositsDue(): Promise<number> {
    const windowClosedBefore = new Date(
      Date.now() - DEPOSIT_CLAIM_WINDOW_HOURS * HOUR_MS,
    );

    return processDue({
      fetchBatch: (seenIds) =>
        this.prisma.stay.findMany({
          where: {
            id: { notIn: seenIds },
            status: BookingStatus.ACTIVE,
            checkOutAt: { lte: windowClosedBefore },
            OR: [
              { checkInConfirmedAt: null },
              { checkInConfirmedAt: { lte: windowClosedBefore } },
            ],
            disputes: { none: OPEN_DISPUTES },
            payment: { status: { in: RENTAL_PAID_OUT_STATUSES } },
          },
          select: { id: true },
          orderBy: { checkOutAt: 'asc' },
          take: JOB_BATCH_SIZE,
        }),
      handle: (stay) => this.returnDepositAutomatically(stay.id),
      onFailure: itemFailureOf('stays-deposit-auto-return'),
    });
  }

  /**
   * Lembra o cliente e o dono, na véspera, da entrada numa estadia paga. Sai
   * uma vez por estadia. Chamado pelo StaysScheduler de hora a hora.
   */
  async remindCheckInsDue(): Promise<number> {
    const now = new Date();
    const horizon = new Date(now.getTime() + 24 * HOUR_MS);

    return processDue({
      fetchBatch: (seenIds) =>
        this.prisma.stay.findMany({
          where: {
            id: { notIn: seenIds },
            status: BookingStatus.CONFIRMED,
            checkInReminderAt: null,
            checkInAt: { gt: now, lte: horizon },
            payment: { status: PaymentStatus.HELD },
          },
          select: { id: true },
          orderBy: { checkInAt: 'asc' },
          take: JOB_BATCH_SIZE,
        }),
      handle: (stay) => this.remindCheckIn(stay.id),
      onFailure: itemFailureOf('stays-check-in-reminders'),
    });
  }

  // Ajudas privadas

  private async loadBookable(propertyId: string): Promise<BookableProperty> {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      include: {
        owner: { select: { name: true, pushToken: true, isActive: true } },
      },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException('Imóvel não encontrado.');
    }

    return property;
  }

  /** O imóvel aceita estadias, e não é do próprio cliente. */
  private assertBookable(property: BookableProperty, clientId: string | null) {
    if (property.status !== PropertyStatus.ACTIVE || !property.owner.isActive) {
      throw ApiErrors.badRequest(
        ErrorCode.PROPERTY_NOT_AVAILABLE,
        'Este imóvel não está disponível para estadias.',
      );
    }

    if (
      !offersShortStay(property.rentalMode) ||
      property.pricePerNight === null ||
      property.maxGuests === null
    ) {
      throw ApiErrors.badRequest(
        ErrorCode.PROPERTY_NOT_AVAILABLE,
        'Este imóvel não aceita estadias curtas.',
      );
    }

    if (clientId !== null && property.ownerId === clientId) {
      throw new BadRequestException(
        'Não podes reservar uma estadia no teu próprio imóvel.',
      );
    }
  }

  /**
   * Valida o pedido contra as regras do imóvel e calcula o preço. As horas
   * de entrada e saída ficam as do imóvel neste momento: editar o imóvel
   * depois não muda a estadia.
   */
  private planStay(
    property: BookableProperty,
    request: { checkIn: string; checkOut: string; guests: number },
  ): StayPlan {
    const now = new Date();
    const nights = resolveStayNights(request.checkIn, request.checkOut, now);

    if (nights.nights < property.minNights) {
      throw new BadRequestException(
        `Este imóvel exige pelo menos ${property.minNights} noite(s).`,
      );
    }

    if (request.guests > (property.maxGuests ?? 0)) {
      throw new BadRequestException(
        `Este imóvel recebe no máximo ${property.maxGuests} hóspede(s).`,
      );
    }

    const checkInAt = atBusinessTime(nights.checkIn, property.checkInTime);
    const checkOutAt = atBusinessTime(nights.checkOut, property.checkOutTime);

    if (checkInAt <= now) {
      throw new BadRequestException(
        `A hora de entrada desse dia (${property.checkInTime}) já passou.`,
      );
    }

    return {
      ...nights,
      ...priceStay(
        {
          pricePerNight: property.pricePerNight ?? 0,
          cleaningFee: property.cleaningFee,
          stayDeposit: property.stayDeposit,
        },
        nights.nights,
      ),
      checkInAt,
      checkOutAt,
      guests: request.guests,
    };
  }

  /**
   * Só insere o pedido se as noites ainda estiverem livres. Relê o imóvel,
   * que pode ter sido pausado desde a leitura de fora, e aplica o tecto de
   * pedidos em aberto por cliente.
   */
  private async insertIfNightsFree(
    tx: Prisma.TransactionClient,
    request: {
      clientId: string;
      property: BookableProperty;
      plan: StayPlan;
      note: string | null;
    },
  ) {
    const { clientId, property, plan } = request;

    const current = await tx.property.findUnique({
      where: { id: property.id },
      select: { status: true },
    });
    if (current?.status !== PropertyStatus.ACTIVE) {
      throw ApiErrors.badRequest(
        ErrorCode.PROPERTY_NOT_AVAILABLE,
        'Este imóvel não está disponível para estadias.',
      );
    }

    const open = await tx.stay.findMany({
      where: {
        clientId,
        status: { in: OPEN_STAY_STATUSES },
        expiresAt: { not: null },
      },
      select: { propertyId: true, checkIn: true, checkOut: true },
    });

    if (open.length >= STAY_OPEN_REQUESTS_PER_CLIENT) {
      throw ApiErrors.badRequest(
        ErrorCode.STAY_TOO_MANY_OPEN,
        `Tens ${open.length} pedidos de estadia em aberto. Espera pela resposta, paga ou cancela algum antes de fazeres outro.`,
      );
    }

    const repeated = open.some(
      (other) =>
        other.propertyId === property.id &&
        other.checkIn < plan.checkOut &&
        other.checkOut > plan.checkIn,
    );
    if (repeated) {
      throw new BadRequestException(
        'Já tens um pedido para este imóvel nessas noites.',
      );
    }

    const taken = await tx.stay.count({
      where: { propertyId: property.id, ...staysOccupying(plan) },
    });
    if (taken > 0) {
      throw ApiErrors.badRequest(
        ErrorCode.STAY_NIGHTS_UNAVAILABLE,
        NIGHTS_TAKEN,
      );
    }

    const { discountAmount, totalAmount } = await applyWelcomeOffer(
      tx,
      clientId,
      {
        amount: roundMoney(plan.rentalAmount + plan.cleaningFee),
        totalAmount: plan.totalAmount,
      },
    );

    return tx.stay.create({
      data: {
        propertyId: property.id,
        clientId,
        ownerId: property.ownerId,
        checkIn: plan.checkIn,
        checkOut: plan.checkOut,
        checkInAt: plan.checkInAt,
        checkOutAt: plan.checkOutAt,
        nights: plan.nights,
        guests: plan.guests,
        rentalAmount: plan.rentalAmount,
        cleaningFee: plan.cleaningFee,
        depositAmount: plan.depositAmount,
        platformFee: plan.platformFee,
        discountAmount,
        totalAmount,
        clientNote: request.note,
        status: BookingStatus.PENDING,
        expiresAt: hostResponseDeadline(new Date(), plan.checkInAt),
      },
      include: STAY_LIST_INCLUDE,
    });
  }

  private async applyConfirmation(
    tx: Prisma.TransactionClient,
    stay: StayForDecision,
    actorId: string,
  ) {
    const fresh = await tx.stay.findUnique({
      where: { id: stay.id },
      select: { status: true, property: { select: { status: true } } },
    });

    if (fresh?.status !== BookingStatus.PENDING) {
      throw new BadRequestException(
        'Apenas pedidos pendentes podem ser confirmados.',
      );
    }

    if (!propertyCarriesOnStays(fresh.property.status)) {
      throw ApiErrors.badRequest(
        ErrorCode.PROPERTY_NOT_AVAILABLE,
        'Não é possível confirmar uma estadia num imóvel que já não está disponível.',
      );
    }

    const taken = await tx.stay.count({
      where: {
        propertyId: stay.propertyId,
        id: { not: stay.id },
        ...staysOccupying(stay),
      },
    });
    if (taken > 0) {
      throw ApiErrors.badRequest(
        ErrorCode.STAY_NIGHTS_UNAVAILABLE,
        NIGHTS_TAKEN,
      );
    }

    const now = new Date();

    const confirmed = await tx.stay.update({
      where: { id: stay.id },
      data: {
        status: BookingStatus.CONFIRMED,
        confirmedAt: now,
        // O cliente só paga depois da confirmação, por isso o prazo volta a
        // contar daqui. Até agora era o prazo do dono para responder.
        expiresAt: stayPaymentDeadline(now, stay.checkInAt),
      },
      include: STAY_LIST_INCLUDE,
    });

    const declined = await tx.stay.findMany({
      where: {
        propertyId: stay.propertyId,
        id: { not: stay.id },
        status: BookingStatus.PENDING,
        checkIn: { lt: stay.checkOut },
        checkOut: { gt: stay.checkIn },
      },
      select: { id: true, client: { select: { pushToken: true } } },
    });

    if (declined.length > 0) {
      await tx.stay.updateMany({
        where: {
          id: { in: declined.map((other) => other.id) },
          status: BookingStatus.PENDING,
        },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancellationReason: OTHER_REQUEST_CONFIRMED,
          expiresAt: null,
        },
      });

      for (const other of declined) {
        await this.audit.record(
          {
            action: AuditAction.STAY_DECLINED,
            actorId,
            targetType: 'Stay',
            targetId: other.id,
            metadata: { reason: 'nights_taken', confirmedStayId: stay.id },
          },
          tx,
        );
      }
    }

    await this.audit.record(
      {
        action: AuditAction.STAY_CONFIRMED,
        actorId,
        targetType: 'Stay',
        targetId: stay.id,
        metadata: { declinedOverlapping: declined.length },
      },
      tx,
    );

    return { confirmed, declined };
  }

  private assertCancellable(status: BookingStatus | undefined) {
    if (
      status !== BookingStatus.PENDING &&
      status !== BookingStatus.CONFIRMED
    ) {
      throw new BadRequestException(
        'Apenas estadias pendentes ou confirmadas podem ser canceladas.',
      );
    }
  }

  private async applyCancellation(
    tx: Prisma.TransactionClient,
    stay: StayForDecision,
    cancellation: StayCancellation,
  ) {
    const fresh = await tx.stay.findUnique({
      where: { id: stay.id },
      select: { status: true },
    });
    this.assertCancellable(fresh?.status);
    await this.assertClientMayStillCancel(tx, stay, cancellation);

    const cancelled = await tx.stay.update({
      where: { id: stay.id },
      data: {
        status: BookingStatus.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: cancellation.reason,
        expiresAt: null,
      },
      include: STAY_LIST_INCLUDE,
    });

    const { clientRefund, ...money } = stay.payment
      ? await this.settleCancelledPayment(tx, stay, cancellation)
      : {
          paymentOutcome: CancelledPaymentOutcome.NOTHING_TO_SETTLE,
          clientRefund: undefined,
        };

    await this.audit.record(
      {
        action: AuditAction.STAY_CANCELLED,
        actorId: cancellation.actorId,
        targetType: 'Stay',
        targetId: stay.id,
        amount: clientRefund,
        metadata: {
          reason: cancellation.reason,
          cancelledBy: cancellation.cancelledBy,
          ...money,
        },
      },
      tx,
    );

    if (cancellation.issuesProviderStrike) {
      await issueProviderStrike(tx, this.audit, {
        providerId: stay.ownerId,
        actorId: cancellation.actorId,
        stayId: stay.id,
        reason: 'Cancelamento de estadia confirmada.',
      });
    }

    return cancelled;
  }

  /**
   * Passada a hora de entrada com o dinheiro retido, o cliente pode já estar
   * na casa. Deixa de poder cancelar: confirma as chaves ou abre uma disputa.
   */
  private async assertClientMayStillCancel(
    tx: Prisma.TransactionClient,
    stay: StayForDecision,
    cancellation: StayCancellation,
  ) {
    if (
      cancellation.cancelledBy !== 'CLIENT' ||
      !stay.payment ||
      stay.checkInAt > new Date()
    ) {
      return;
    }

    const payment = await tx.payment.findUnique({
      where: { id: stay.payment.id },
      select: { status: true },
    });

    if (payment?.status === PaymentStatus.HELD) {
      throw ApiErrors.badRequest(
        ErrorCode.STAY_CHECK_IN_PASSED,
        'A hora de entrada já passou e a estadia já não pode ser cancelada. Se houve um problema com a casa ou as chaves, abre uma disputa.',
      );
    }
  }

  /**
   * Um pagamento que ainda não entrou fica FAILED. Um pagamento retido volta
   * ao cliente: todo, ou com 30% das noites para o dono se o cliente cancelou
   * tarde. A limpeza e a caução nunca ficam retidas.
   */
  private async settleCancelledPayment(
    tx: Prisma.TransactionClient,
    stay: StayForDecision,
    cancellation: StayCancellation,
  ): Promise<CancellationMoney> {
    const payment = await tx.payment.findUnique({
      where: { stayId: stay.id },
      select: {
        id: true,
        status: true,
        totalCharged: true,
        depositStatus: true,
        clientId: true,
        ownerId: true,
      },
    });

    if (payment?.status === PaymentStatus.PENDING) {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });
      return { paymentOutcome: CancelledPaymentOutcome.VOIDED };
    }

    if (payment?.status !== PaymentStatus.HELD) {
      return { paymentOutcome: CancelledPaymentOutcome.NOTHING_TO_SETTLE };
    }

    if (cancellation.isLateClientCancellation) {
      const split = await this.escrowRefunds.refundWithRetention(tx, payment, {
        actorId: cancellation.actorId,
        retained: percentOf(
          Number(stay.rentalAmount),
          LATE_CANCELLATION_RETENTION_PERCENT,
        ),
        reason: 'Compensação ao dono por cancelamento tardio do cliente.',
        clientReason: `Reembolso de cancelamento tardio (retenção de ${LATE_CANCELLATION_RETENTION_PERCENT}% das noites).`,
      });

      return {
        paymentOutcome: CancelledPaymentOutcome.REFUNDED_WITH_RETENTION,
        ...split,
      };
    }

    // Sem penalização (cliente a tempo, dono ou admin), tudo volta ao
    // cliente, incluindo a taxa da plataforma.
    await this.escrowRefunds.refundInFull(tx, payment, {
      actorId: cancellation.actorId,
      reason: 'Reembolso total por cancelamento da estadia.',
    });

    return {
      paymentOutcome: CancelledPaymentOutcome.REFUNDED,
      clientRefund: Number(payment.totalCharged),
    };
  }

  /**
   * Conclui a estadia dentro da transacção e devolve a caução, se ainda
   * estiver retida. `actorId` é null quando é o sistema a concluir.
   */
  private async applyCheckout(
    tx: Prisma.TransactionClient,
    stay: { id: string },
    actorId: string | null,
  ) {
    const fresh = await tx.stay.findUnique({
      where: { id: stay.id },
      select: { status: true, payment: { select: { id: true } } },
    });

    if (fresh?.status !== BookingStatus.ACTIVE) {
      throw new BadRequestException(
        'Só se conclui uma estadia a decorrer (com as chaves entregues).',
      );
    }

    const completed = await tx.stay.update({
      where: { id: stay.id },
      data: {
        status: BookingStatus.COMPLETED,
        checkOutConfirmedAt: new Date(),
      },
      include: STAY_LIST_INCLUDE,
    });

    const depositReturned = fresh.payment
      ? await this.escrowRefunds.returnHeldDeposit(tx, fresh.payment.id, {
          actorId,
          reason: actorId
            ? 'Caução devolvida ao cliente depois de o dono confirmar a saída.'
            : 'Caução devolvida ao cliente: a janela de reclamação fechou.',
        })
      : false;

    return { stay: completed, depositReturned };
  }

  private async returnDepositAutomatically(stayId: string): Promise<void> {
    const stay = await this.loadForDecision(stayId);

    // Se alguém mexeu na estadia ao mesmo tempo, fica para a hora seguinte.
    await runSerializable(
      this.prisma,
      (tx) => this.applyCheckout(tx, stay, null),
      writeConflict(STAY_CHANGED),
      8000,
    );

    await this.audit.record({
      action: AuditAction.DEPOSIT_AUTO_RETURNED,
      actorId: SYSTEM_ACTOR_ID,
      targetType: 'Stay',
      targetId: stayId,
      metadata: { reason: 'deposit_claim_window_expired' },
    });

    this.notifyStayCompleted(stay);
  }

  /** Pedidos sem resposta e estadias confirmadas sem dinheiro no escrow, com o prazo vencido. */
  private pastDeadline(now: Date): Prisma.StayWhereInput {
    return {
      expiresAt: { lte: now },
      OR: [
        { status: BookingStatus.PENDING },
        {
          status: BookingStatus.CONFIRMED,
          OR: [
            { payment: null },
            {
              payment: {
                status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
              },
            },
          ],
        },
      ],
    };
  }

  private async expireStay(stayId: string, now: Date): Promise<void> {
    const expired = await this.prisma.$transaction(async (tx) => {
      const stay = await tx.stay.findUnique({
        where: { id: stayId },
        select: {
          status: true,
          payment: { select: { declaredAt: true, declaredReference: true } },
        },
      });
      if (!stay) return null;

      const wasPending = stay.status === BookingStatus.PENDING;

      // O filtro repete-se na escrita: se o pagamento entrou entretanto, a
      // estadia já não tem prazo e deixa de ser apanhada.
      const { count } = await tx.stay.updateMany({
        where: { id: stayId, ...this.pastDeadline(now) },
        data: {
          status: BookingStatus.EXPIRED,
          cancelledAt: now,
          cancellationReason: wasPending
            ? HOST_DID_NOT_ANSWER
            : expiryReason(stay.payment),
        },
      });
      if (count === 0) return null;

      await tx.payment.updateMany({
        where: { stayId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED },
      });

      return {
        wasPending,
        declaredReference: stay.payment?.declaredReference ?? null,
      };
    });

    if (!expired) return;

    await this.audit.record({
      action: AuditAction.STAY_EXPIRED,
      actorId: SYSTEM_ACTOR_ID,
      targetType: 'Stay',
      targetId: stayId,
      // Com pagamento declarado, a referência fica aqui para o admin
      // reconciliar com o extracto e devolver o dinheiro, se tiver entrado.
      metadata: {
        stage: expired.wasPending ? 'host_response' : 'payment',
        declaredReference: expired.declaredReference,
      },
    });

    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      select: {
        client: { select: { pushToken: true } },
        property: { select: { title: true } },
      },
    });
    if (!stay) return;

    const title = stay.property.title;
    this.notify(stay.client.pushToken, {
      title: 'Estadia expirada',
      body: expired.wasPending
        ? `O dono de "${title}" não respondeu a tempo e o pedido expirou.`
        : expired.declaredReference
          ? `Não foi possível confirmar o pagamento da estadia em "${title}" e ela expirou. Se pagaste, contacta o suporte com a referência M-Pesa.`
          : `A tua estadia em "${title}" expirou porque o pagamento não foi feito a tempo.`,
      data: { type: 'stay', stayId },
    });
  }

  private async remindCheckIn(stayId: string): Promise<void> {
    // A condição repete-se na escrita: o lembrete sai uma vez só.
    const { count } = await this.prisma.stay.updateMany({
      where: { id: stayId, checkInReminderAt: null },
      data: { checkInReminderAt: new Date() },
    });
    if (count === 0) return;

    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      select: {
        checkInAt: true,
        client: { select: { pushToken: true } },
        owner: { select: { pushToken: true } },
        property: { select: { title: true } },
      },
    });
    if (!stay) return;

    const when = this.formatDeadline(stay.checkInAt);
    this.notify(stay.client.pushToken, {
      title: '🏠 A tua estadia é amanhã',
      body: `A entrada em "${stay.property.title}" é ${when}. Quando receberes as chaves, confirma na app.`,
      data: { type: 'stay', stayId },
    });
    this.notify(stay.owner.pushToken, {
      title: '🏠 Hóspede amanhã',
      body: `A entrada em "${stay.property.title}" é ${when}. Prepara a casa e as chaves.`,
      data: { type: 'stay', stayId },
    });
  }

  private assertBeforeCheckIn(stay: { checkInAt: Date }) {
    if (stay.checkInAt <= new Date()) {
      throw new BadRequestException(
        'A hora de entrada já passou. Este pedido já não pode ser confirmado.',
      );
    }
  }

  private async loadForDecision(id: string): Promise<StayForDecision> {
    const stay = await this.prisma.stay.findUnique({
      where: { id },
      include: STAY_FOR_DECISION_INCLUDE,
    });

    if (!stay) throw new NotFoundException('Estadia não encontrada.');

    return stay;
  }

  /** O dono do imóvel ou um admin. */
  private async assertHost(
    userId: string,
    stay: { ownerId: string },
    action: string,
  ) {
    const viewer = await this.viewerOrThrow(userId);

    if (viewer.role !== UserRole.ADMIN && stay.ownerId !== userId) {
      throw new ForbiddenException(
        `Só o dono do imóvel pode ${action} esta estadia.`,
      );
    }
  }

  private async viewerOrThrow(userId: string) {
    const viewer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!viewer) throw new NotFoundException('Utilizador não encontrado.');

    return viewer;
  }

  private async paginate(
    where: Prisma.StayWhereInput,
    query: FindStaysQueryDto,
    message: string,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const [items, total] = await Promise.all([
      this.prisma.stay.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: STAY_LIST_INCLUDE,
      }),
      this.prisma.stay.count({ where }),
    ]);

    return {
      message,
      data: items.map((item) => StayPresenter.toListItem(item)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  private notifyStayCompleted(stay: {
    id: string;
    client: { pushToken: string | null };
    property: { title: string };
  }) {
    this.notify(stay.client.pushToken, {
      title: '🎉 Estadia concluída',
      body: `A tua estadia em "${stay.property.title}" foi concluída e a caução, se houver, vai ser devolvida. Deixa a tua avaliação!`,
      data: { type: 'stay', stayId: stay.id },
    });
  }

  private formatDeadline(date: Date | null): string {
    if (!date) return '';

    return date.toLocaleString('pt-PT', {
      timeZone: 'Africa/Maputo',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private notify(
    pushToken: string | null,
    message: { title: string; body: string; data: Record<string, unknown> },
  ) {
    if (!pushToken) return;
    this.push.send({ to: pushToken, ...message }).catch(() => {});
  }
}
