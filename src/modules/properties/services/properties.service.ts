import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  BookingStatus,
  Prisma,
  PropertyRentalMode,
  PropertyStatus,
  UserRole,
} from '@prisma/client';

import { AuditService } from '../../../shared/audit/audit.service';
import { AVAILABILITY_MAX_RANGE_DAYS } from '../../../shared/constants/policy';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  runSerializable,
  writeConflict,
} from '../../../shared/db/serializable-transaction';
import { MetricsService } from '../../../shared/metrics/metrics.service';
import { changedFields } from '../../../shared/moderation/listing-moderation';
import { PushService } from '../../../shared/push/push.service';
import { startOfDay } from '../../bookings/booking-occupancy';
import {
  ADDRESS_VISIBLE_STAY_STATUSES,
  businessDateKey,
  occupiedNights,
  resolveStayNights,
  staysOccupying,
} from '../../stays/stay-rules';
import { ADDRESS_VISIBLE_VISIT_STATUSES } from '../../visits/visit-rules';
import { AvailabilityQueryDto } from '../dto/availability-query.dto';
import { CreatePropertyDto } from '../dto/create-property.dto';
import { FindMyPropertiesQueryDto } from '../dto/find-my-properties-query.dto';
import { FindPropertiesQueryDto } from '../dto/find-properties-query.dto';
import { UpdatePropertyDto } from '../dto/update-property.dto';
import { PropertyPresenter } from '../presenters/property.presenter';
import {
  assertTermsComplete,
  MODERATED_PROPERTY_FIELDS,
  offersShortStay,
  propertyReturnsToReview,
  rentalModesFor,
  statusToRestoreAfterReview,
  toggledStatus,
} from '../property-rules';

const OWNER_SELECT = { id: true, name: true, avatarUrl: true } as const;

const OWNER_DETAIL_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
  bio: true,
  providerRating: true,
  providerReviews: true,
} as const;

const PHOTOS_ORDER = [
  { isPrimary: 'desc' as const },
  { order: 'asc' as const },
];

/** Estadias concluídas: contam-se nas estadias, não num contador. */
const COMPLETED_STAYS = {
  select: { stays: { where: { status: BookingStatus.COMPLETED } } },
} satisfies Prisma.PropertyInclude['_count'];

const LISTING_INCLUDE = {
  owner: { select: OWNER_SELECT },
  photos: { orderBy: PHOTOS_ORDER },
  _count: COMPLETED_STAYS,
} satisfies Prisma.PropertyInclude;

const DETAIL_INCLUDE = {
  owner: { select: OWNER_DETAIL_SELECT },
  photos: { orderBy: PHOTOS_ORDER },
  _count: COMPLETED_STAYS,
} satisfies Prisma.PropertyInclude;

/** Estadias que impedem a remoção do imóvel: pedidas, por começar, a decorrer ou em disputa. */
const LIVE_STAY_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.ACTIVE,
  BookingStatus.DISPUTED,
];

const NOT_FOUND = 'Imóvel não encontrado.';
const SENT_TO_REVIEW =
  'Alterações guardadas. Como mudou o que tinha sido aprovado, o imóvel volta à revisão antes de ficar público.';
const RESUBMITTED =
  'Alterações guardadas. O imóvel foi enviado de novo para revisão.';
const SUSPENDED =
  'A tua conta está temporariamente suspensa de publicar anúncios devido a cancelamentos de reservas confirmadas.';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_CALENDAR_DAYS = 90;

/** Quem pede, pelo que pode fazer a um imóvel. */
interface Viewer {
  id: string;
  role: UserRole;
}

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly push: PushService,
    private readonly metrics: MetricsService,
  ) {}

  async create(ownerId: string, dto: CreatePropertyDto) {
    const owner = await this.prisma.user.findUnique({
      where: { id: ownerId },
      select: { role: true, listingsSuspendedUntil: true },
    });

    if (!owner) {
      throw new NotFoundException('Utilizador não encontrado.');
    }

    if (
      owner.listingsSuspendedUntil &&
      owner.listingsSuspendedUntil > new Date()
    ) {
      throw new ForbiddenException(SUSPENDED);
    }

    assertTermsComplete(dto);

    // Quem publica passa a PROVIDER, como no equipamento. Só depois de o
    // pedido estar validado: um anúncio recusado não muda a conta.
    if (owner.role === UserRole.CLIENT) {
      await this.prisma.user.update({
        where: { id: ownerId },
        data: { role: UserRole.PROVIDER },
      });
    }

    const property = await this.prisma.property.create({
      data: {
        ownerId,
        title: dto.title,
        description: dto.description,
        type: dto.type,
        rentalMode: dto.rentalMode,
        bedrooms: dto.bedrooms,
        bathrooms: dto.bathrooms,
        areaM2: dto.areaM2,
        furnished: dto.furnished ?? false,
        maxGuests: dto.maxGuests,
        amenities: dto.amenities ?? [],
        city: dto.city,
        neighbourhood: dto.neighbourhood,
        address: dto.address,
        latitude: dto.latitude,
        longitude: dto.longitude,
        pricePerNight: dto.pricePerNight,
        cleaningFee: dto.cleaningFee,
        stayDeposit: dto.stayDeposit ?? 0,
        minNights: dto.minNights,
        checkInTime: dto.checkInTime,
        checkOutTime: dto.checkOutTime,
        monthlyRent: dto.monthlyRent,
        depositMonths: dto.depositMonths,
        advanceMonths: dto.advanceMonths,
        minLeaseMonths: dto.minLeaseMonths,
        utilitiesIncluded: dto.utilitiesIncluded ?? false,
        availableFrom: dto.availableFrom
          ? startOfDay(new Date(dto.availableFrom))
          : undefined,
        status: PropertyStatus.PENDING_REVIEW,
      },
      include: DETAIL_INCLUDE,
    });

    this.metrics.businessEvents.inc({ event: 'property_created' });

    return {
      message: 'Imóvel criado com sucesso. Aguarda aprovação do administrador.',
      data: PropertyPresenter.toDetails(property, {
        seesAddress: true,
        manages: true,
      }),
    };
  }

  /** Pesquisa pública: só imóveis activos de contas activas. */
  async findAll(query: FindPropertiesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where = this.searchFilter(query);

    const [items, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: LISTING_INCLUDE,
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      message: 'Imóveis obtidos com sucesso.',
      data: items.map((item) => PropertyPresenter.toListItem(item)),
      meta: this.pageMeta(page, limit, total),
    };
  }

  /**
   * Detalhe. Um imóvel fora da pesquisa (em revisão, pausado, rejeitado…) só
   * o dono e o admin o vêem; para os outros não existe. A morada sai ao dono,
   * ao admin e ao cliente com uma estadia confirmada neste imóvel.
   */
  async findOne(id: string, viewerId?: string) {
    const property = await this.prisma.property.findUnique({
      where: { id },
      include: {
        ...DETAIL_INCLUDE,
        owner: { select: { ...OWNER_DETAIL_SELECT, isActive: true } },
      },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const viewer = viewerId ? await this.viewerOf(viewerId) : null;
    const manages = this.manages(viewer, property.ownerId);
    const isPublic =
      property.status === PropertyStatus.ACTIVE && property.owner.isActive;

    if (!isPublic && !manages) {
      throw new NotFoundException(NOT_FOUND);
    }

    const seesAddress =
      manages ||
      (viewer !== null &&
        ((await this.hasConfirmedStay(viewer.id, id)) ||
          (await this.hasConfirmedVisit(viewer.id, id))));

    return {
      message: 'Imóvel obtido com sucesso.',
      data: PropertyPresenter.toDetails(property, { seesAddress, manages }),
    };
  }

  /**
   * As noites ocupadas do imóvel entre `from` e `to`, para o calendário. Só
   * contam as estadias confirmadas: um pedido por confirmar não ocupa nada.
   */
  async availability(
    id: string,
    query: AvailabilityQueryDto,
    viewerId?: string,
  ) {
    const property = await this.prisma.property.findUnique({
      where: { id },
      select: {
        id: true,
        ownerId: true,
        status: true,
        rentalMode: true,
        minNights: true,
        checkInTime: true,
        checkOutTime: true,
        owner: { select: { isActive: true } },
      },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const viewer = viewerId ? await this.viewerOf(viewerId) : null;
    const isPublic =
      property.status === PropertyStatus.ACTIVE && property.owner.isActive;
    if (!isPublic && !this.manages(viewer, property.ownerId)) {
      throw new NotFoundException(NOT_FOUND);
    }

    const range = this.calendarRange(query);
    const stays = await this.prisma.stay.findMany({
      where: {
        propertyId: id,
        ...staysOccupying({ checkIn: range.from, checkOut: range.to }),
      },
      select: { checkIn: true, checkOut: true },
    });

    return {
      message: 'Disponibilidade obtida com sucesso.',
      data: {
        propertyId: id,
        from: businessDateKey(range.from),
        to: businessDateKey(range.to),
        acceptsStays: offersShortStay(property.rentalMode),
        minNights: property.minNights,
        checkInTime: property.checkInTime,
        checkOutTime: property.checkOutTime,
        occupiedNights: occupiedNights(stays, range),
      },
    };
  }

  /** Os imóveis do dono, em todos os estados menos removido. O admin vê todos. */
  async findMine(userId: string, query: FindMyPropertiesQueryDto) {
    const viewer = await this.viewerOrThrow(userId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const where: Prisma.PropertyWhereInput = {
      status: { not: PropertyStatus.DELETED },
      ...(viewer.role === UserRole.ADMIN ? {} : { ownerId: userId }),
    };

    const [items, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: LISTING_INCLUDE,
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      message: 'Imóveis obtidos com sucesso.',
      data: items.map((item) => PropertyPresenter.toOwnerListItem(item)),
      meta: this.pageMeta(page, limit, total),
    };
  }

  /** Fila de revisão do admin, do mais antigo para o mais recente. */
  async findPending(adminId: string, query: FindMyPropertiesQueryDto) {
    await this.assertAdmin(adminId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const where: Prisma.PropertyWhereInput = {
      status: PropertyStatus.PENDING_REVIEW,
    };

    const [items, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: 'asc' },
        include: LISTING_INCLUDE,
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      message: 'Imóveis pendentes de revisão obtidos com sucesso.',
      data: items.map((item) => PropertyPresenter.toOwnerListItem(item)),
      meta: this.pageMeta(page, limit, total),
    };
  }

  /**
   * Edita um imóvel. Só conta o que muda de facto, e mudar os termos não mexe
   * nas estadias já pedidas: cada uma guardou o preço e as horas do momento
   * em que foi pedida.
   */
  async update(userId: string, id: string, dto: UpdatePropertyDto) {
    const existing = await this.prisma.property.findUnique({ where: { id } });

    if (!existing || existing.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const viewer = await this.assertManager(
      userId,
      existing.ownerId,
      'Não tens permissão para editar este imóvel.',
    );

    const patch = this.withoutSameListsAndDates(existing, this.toPatch(dto));
    const changed = changedFields(
      existing as unknown as Record<string, unknown>,
      patch,
    );

    // O modo que fica tem de continuar completo depois da edição.
    assertTermsComplete({
      rentalMode: patch.rentalMode ?? existing.rentalMode,
      pricePerNight: patch.pricePerNight ?? existing.pricePerNight,
      maxGuests: patch.maxGuests ?? existing.maxGuests,
      monthlyRent: patch.monthlyRent ?? existing.monthlyRent,
      advanceMonths: patch.advanceMonths ?? existing.advanceMonths,
    });

    const backToReview = propertyReturnsToReview({
      status: existing.status,
      byAdmin: viewer.role === UserRole.ADMIN,
      changed: changed.length > 0,
      moderatedContentChanged: changed.some((field) =>
        MODERATED_PROPERTY_FIELDS.includes(field),
      ),
    });

    const updated = await this.prisma.property.update({
      where: { id },
      data: {
        ...patch,
        ...(backToReview ? this.sendToReview(existing.status) : {}),
      },
      include: DETAIL_INCLUDE,
    });

    if (backToReview) {
      await this.audit.record({
        action: AuditAction.PROPERTY_SENT_TO_REVIEW,
        actorId: userId,
        targetType: 'Property',
        targetId: id,
        metadata: { previousStatus: existing.status, changed },
      });
    }

    return {
      message: !backToReview
        ? 'Imóvel atualizado com sucesso.'
        : existing.status === PropertyStatus.REJECTED
          ? RESUBMITTED
          : SENT_TO_REVIEW,
      data: PropertyPresenter.toDetails(updated, {
        seesAddress: true,
        manages: true,
      }),
    };
  }

  /**
   * As fotos mudaram. Uma foto nova é conteúdo que nenhum admin viu, por isso
   * conta como mudar o que foi aprovado. Devolve true se voltou à revisão.
   */
  async reviewAfterPhotoChange(change: {
    actorId: string;
    actorRole: UserRole;
    property: { id: string; status: PropertyStatus };
    addedPhotos: boolean;
  }): Promise<boolean> {
    const { property } = change;
    const backToReview = propertyReturnsToReview({
      status: property.status,
      byAdmin: change.actorRole === UserRole.ADMIN,
      changed: true,
      moderatedContentChanged: change.addedPhotos,
    });

    if (!backToReview) {
      return false;
    }

    await this.prisma.property.update({
      where: { id: property.id },
      data: this.sendToReview(property.status),
    });

    await this.audit.record({
      action: AuditAction.PROPERTY_SENT_TO_REVIEW,
      actorId: change.actorId,
      targetType: 'Property',
      targetId: property.id,
      metadata: { previousStatus: property.status, changed: ['photos'] },
    });

    return true;
  }

  /**
   * O interruptor do dono: activo pausa, pausado volta a activo, e arrendado
   * volta a estar disponível quando a casa fica livre. Um dono suspenso por
   * strikes não reabre; o admin pode fazê-lo por ele.
   */
  async toggle(userId: string, id: string) {
    const property = await this.prisma.property.findUnique({
      where: { id },
      select: { id: true, ownerId: true, status: true },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const viewer = await this.assertManager(
      userId,
      property.ownerId,
      'Não tens permissão para alterar este imóvel.',
    );

    const next = toggledStatus(property.status);
    if (!next) {
      throw new BadRequestException(
        'Só um imóvel activo, pausado ou arrendado muda de disponibilidade.',
      );
    }

    if (next === PropertyStatus.ACTIVE && viewer.role !== UserRole.ADMIN) {
      await this.assertOwnerMayReopen(property.ownerId);
    }

    const updated = await this.prisma.property.update({
      where: { id },
      data: { status: next },
      include: DETAIL_INCLUDE,
    });

    await this.audit.record({
      action: AuditAction.PROPERTY_AVAILABILITY_TOGGLED,
      actorId: userId,
      targetType: 'Property',
      targetId: id,
      metadata: { from: property.status, to: next, actorRole: viewer.role },
    });

    return {
      message:
        next === PropertyStatus.ACTIVE
          ? 'Imóvel disponível na pesquisa.'
          : 'Imóvel pausado. Deixa de aparecer na pesquisa.',
      data: PropertyPresenter.toDetails(updated, {
        seesAddress: true,
        manages: true,
      }),
    };
  }

  /**
   * Remoção (soft delete). Recusada enquanto houver estadias pedidas, por
   * começar, a decorrer ou em disputa: o dono pausa o imóvel, recusa os
   * pedidos e remove-o quando as estadias acabarem.
   */
  async remove(userId: string, id: string) {
    const property = await this.prisma.property.findUnique({
      where: { id },
      select: { id: true, ownerId: true, status: true },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const viewer = await this.assertManager(
      userId,
      property.ownerId,
      'Não tens permissão para remover este imóvel.',
    );

    // Dentro da transacção, para não se cruzar com uma estadia pedida ao mesmo tempo.
    await runSerializable(
      this.prisma,
      async (tx) => {
        const live = await tx.stay.count({
          where: { propertyId: id, status: { in: LIVE_STAY_STATUSES } },
        });

        if (live > 0) {
          throw new BadRequestException(
            'Este imóvel tem estadias pedidas ou por terminar. Pausa-o para não receber mais pedidos e remove-o quando elas acabarem.',
          );
        }

        await tx.property.update({
          where: { id },
          data: { status: PropertyStatus.DELETED },
        });
      },
      writeConflict(
        'Entrou um pedido de estadia enquanto removias o imóvel. Actualiza e tenta de novo.',
      ),
    );

    await this.audit.record({
      action: AuditAction.PROPERTY_REMOVED,
      actorId: userId,
      targetType: 'Property',
      targetId: id,
      metadata: {
        actorRole: viewer.role,
        ownerWasSelf: property.ownerId === userId,
      },
    });

    return { message: 'Imóvel removido com sucesso.' };
  }

  /**
   * Aprovação do admin. O imóvel volta ao estado em que o dono o tinha antes
   * da revisão (pausado ou arrendado), ou fica activo. A aprovação não
   * desfaz uma suspensão por strikes: fica aprovado, mas pausado.
   */
  async approve(adminId: string, id: string) {
    await this.assertAdmin(adminId);

    const property = await this.prisma.property.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        statusBeforeReview: true,
        owner: { select: { listingsSuspendedUntil: true } },
      },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    if (
      property.status !== PropertyStatus.PENDING_REVIEW &&
      property.status !== PropertyStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Só se aprova um imóvel em revisão ou rejeitado.',
      );
    }

    const suspendedUntil = property.owner.listingsSuspendedUntil;
    const ownerIsSuspended = !!suspendedUntil && suspendedUntil > new Date();
    const restored = property.statusBeforeReview ?? PropertyStatus.ACTIVE;
    const status =
      restored === PropertyStatus.ACTIVE && ownerIsSuspended
        ? PropertyStatus.PAUSED
        : restored;

    const updated = await this.prisma.property.update({
      where: { id },
      data: {
        status,
        statusBeforeReview: null,
        rejectionReason: null,
        rejectedAt: null,
      },
      include: {
        ...DETAIL_INCLUDE,
        owner: { select: { ...OWNER_DETAIL_SELECT, pushToken: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.PROPERTY_APPROVED,
      actorId: adminId,
      targetType: 'Property',
      targetId: id,
      metadata: {
        previousStatus: property.status,
        status,
        title: updated.title,
      },
    });

    this.metrics.businessEvents.inc({ event: 'property_approved' });

    this.notify(updated.owner.pushToken, {
      title: '✅ Imóvel aprovado',
      body: `"${updated.title}" foi aprovado.`,
      data: { type: 'property_approved', propertyId: id },
    });

    return {
      message: 'Imóvel aprovado com sucesso.',
      data: PropertyPresenter.toDetails(updated, {
        seesAddress: true,
        manages: true,
      }),
    };
  }

  async reject(adminId: string, id: string, reason?: string) {
    await this.assertAdmin(adminId);

    const property = await this.prisma.property.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    if (property.status === PropertyStatus.REJECTED) {
      throw new BadRequestException('Este imóvel já foi rejeitado.');
    }

    const rejectionReason = reason?.trim() || null;

    const updated = await this.prisma.property.update({
      where: { id },
      data: {
        status: PropertyStatus.REJECTED,
        statusBeforeReview: null,
        rejectionReason,
        rejectedAt: new Date(),
      },
      include: {
        ...DETAIL_INCLUDE,
        owner: { select: { ...OWNER_DETAIL_SELECT, pushToken: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.PROPERTY_REJECTED,
      actorId: adminId,
      targetType: 'Property',
      targetId: id,
      metadata: {
        previousStatus: property.status,
        title: updated.title,
        reason: rejectionReason,
      },
    });

    this.notify(updated.owner.pushToken, {
      title: 'Imóvel rejeitado',
      body: rejectionReason
        ? `"${updated.title}" não foi aprovado. Motivo: ${rejectionReason.replace(/\.+$/, '')}. Corrige o anúncio e guarda para pedir nova revisão.`
        : `"${updated.title}" não foi aprovado. Corrige o anúncio e guarda para pedir nova revisão.`,
      data: { type: 'property_rejected', propertyId: id },
    });

    return {
      message: rejectionReason
        ? `Imóvel rejeitado. Motivo: ${rejectionReason}`
        : 'Imóvel rejeitado.',
      data: PropertyPresenter.toDetails(updated, {
        seesAddress: true,
        manages: true,
      }),
    };
  }

  /**
   * Confirma que quem pede é o dono do imóvel ou um admin. Usado também pelas
   * fotos.
   */
  async assertManager(
    userId: string,
    ownerId: string,
    forbiddenMessage: string,
  ): Promise<Viewer> {
    const viewer = await this.viewerOrThrow(userId);

    if (!this.manages(viewer, ownerId)) {
      throw new ForbiddenException(forbiddenMessage);
    }

    return viewer;
  }

  // Ajudas privadas

  private searchFilter(
    query: FindPropertiesQueryDto,
  ): Prisma.PropertyWhereInput {
    const where: Prisma.PropertyWhereInput = {
      status: PropertyStatus.ACTIVE,
      // Os anúncios de uma conta suspensa saem da pesquisa enquanto durar.
      owner: { isActive: true },
    };
    const and: Prisma.PropertyWhereInput[] = [];

    const hasPrice =
      query.minPrice !== undefined || query.maxPrice !== undefined;
    const hasDates = Boolean(query.checkIn || query.checkOut);

    if (hasPrice) {
      if (
        query.mode !== PropertyRentalMode.SHORT_STAY &&
        query.mode !== PropertyRentalMode.LONG_TERM
      ) {
        throw new BadRequestException(
          'Para filtrar por preço indica mode=SHORT_STAY (preço por noite) ou mode=LONG_TERM (renda mensal).',
        );
      }
      if (
        query.minPrice !== undefined &&
        query.maxPrice !== undefined &&
        query.minPrice > query.maxPrice
      ) {
        throw new BadRequestException(
          'O preço mínimo não pode ser maior que o preço máximo.',
        );
      }

      const range = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
      if (query.mode === PropertyRentalMode.SHORT_STAY) {
        where.pricePerNight = range;
      } else {
        where.monthlyRent = range;
      }
    }

    // Procurar por noites é procurar estadias, mesmo sem `mode`.
    const mode =
      query.mode ?? (hasDates ? PropertyRentalMode.SHORT_STAY : undefined);
    if (mode) {
      if (hasDates && !offersShortStay(mode)) {
        throw new BadRequestException(
          'As datas de entrada e saída só servem para procurar estadias (mode=SHORT_STAY).',
        );
      }
      where.rentalMode = { in: rentalModesFor(mode) };
    }

    if (query.type) where.type = query.type;
    if (query.furnished !== undefined) where.furnished = query.furnished;
    if (query.ownerId) where.ownerId = query.ownerId;
    if (query.bedrooms !== undefined) where.bedrooms = { gte: query.bedrooms };
    if (query.amenities?.length)
      where.amenities = { hasEvery: query.amenities };

    if (query.city) {
      where.city = { equals: query.city, mode: 'insensitive' };
    }
    if (query.neighbourhood) {
      where.neighbourhood = {
        contains: query.neighbourhood,
        mode: 'insensitive',
      };
    }

    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      and.push({
        OR: [
          { title: contains },
          { description: contains },
          { city: contains },
          { neighbourhood: contains },
        ],
      });
    }

    if (hasDates) {
      if (!query.checkIn || !query.checkOut) {
        throw new BadRequestException(
          'checkIn e checkOut devem ser fornecidos juntos.',
        );
      }

      // As mesmas regras da criação da estadia: o que aparece livre aqui é
      // o que o pedido aceita.
      const nights = resolveStayNights(query.checkIn, query.checkOut);
      and.push(
        { minNights: { lte: nights.nights } },
        { stays: { none: staysOccupying(nights) } },
      );
    }

    if (query.guests !== undefined) {
      and.push({ maxGuests: { gte: query.guests } });
    }

    if (and.length > 0) {
      where.AND = and;
    }

    return where;
  }

  /**
   * O intervalo do calendário, em dias de Moçambique: de `from` (hoje, por
   * omissão) até `to`, que já não conta.
   */
  private calendarRange(query: AvailabilityQueryDto): { from: Date; to: Date } {
    const from = startOfDay(query.from ? new Date(query.from) : new Date());
    const to = query.to
      ? startOfDay(new Date(query.to))
      : new Date(from.getTime() + DEFAULT_CALENDAR_DAYS * DAY_MS);

    if (to <= from) {
      throw new BadRequestException('`to` deve ser posterior a `from`.');
    }

    if (to.getTime() - from.getTime() > AVAILABILITY_MAX_RANGE_DAYS * DAY_MS) {
      throw new BadRequestException(
        `O calendário mostra no máximo ${AVAILABILITY_MAX_RANGE_DAYS} dias de cada vez.`,
      );
    }

    return { from, to };
  }

  /** O cliente tem neste imóvel uma estadia que já lhe dá direito à morada. */
  private async hasConfirmedStay(
    clientId: string,
    propertyId: string,
  ): Promise<boolean> {
    const stay = await this.prisma.stay.findFirst({
      where: {
        propertyId,
        clientId,
        status: { in: ADDRESS_VISIBLE_STAY_STATUSES },
      },
      select: { id: true },
    });

    return stay !== null;
  }

  /** O dono confirmou uma visita deste cliente à casa. */
  private async hasConfirmedVisit(
    clientId: string,
    propertyId: string,
  ): Promise<boolean> {
    const visit = await this.prisma.propertyVisit.findFirst({
      where: {
        propertyId,
        clientId,
        status: { in: ADDRESS_VISIBLE_VISIT_STATUSES },
      },
      select: { id: true },
    });

    return visit !== null;
  }

  /**
   * Os campos a gravar, quando a edição os envia. Os valores em dinheiro e as
   * datas seguem o formato que a base guarda.
   */
  private toPatch(dto: UpdatePropertyDto) {
    return {
      title: dto.title,
      description: dto.description,
      type: dto.type,
      rentalMode: dto.rentalMode,
      bedrooms: dto.bedrooms,
      bathrooms: dto.bathrooms,
      areaM2: dto.areaM2,
      furnished: dto.furnished,
      maxGuests: dto.maxGuests,
      amenities: dto.amenities,
      city: dto.city,
      neighbourhood: dto.neighbourhood,
      address: dto.address,
      latitude: dto.latitude,
      longitude: dto.longitude,
      pricePerNight: dto.pricePerNight,
      cleaningFee: dto.cleaningFee,
      stayDeposit: dto.stayDeposit,
      minNights: dto.minNights,
      checkInTime: dto.checkInTime,
      checkOutTime: dto.checkOutTime,
      monthlyRent: dto.monthlyRent,
      depositMonths: dto.depositMonths,
      advanceMonths: dto.advanceMonths,
      minLeaseMonths: dto.minLeaseMonths,
      utilitiesIncluded: dto.utilitiesIncluded,
      availableFrom: dto.availableFrom
        ? startOfDay(new Date(dto.availableFrom))
        : undefined,
    };
  }

  /**
   * A app envia o formulário inteiro. Uma lista ou uma data igual à guardada
   * não é uma mudança, mas compará-las por referência dizia sempre que era.
   */
  private withoutSameListsAndDates<
    T extends { amenities?: string[]; availableFrom?: Date },
  >(
    existing: { amenities: string[]; availableFrom: Date | null },
    patch: T,
  ): T {
    const sameAmenities =
      patch.amenities !== undefined &&
      patch.amenities.length === existing.amenities.length &&
      patch.amenities.every((amenity) => existing.amenities.includes(amenity));
    const sameAvailableFrom =
      patch.availableFrom !== undefined &&
      existing.availableFrom?.getTime() === patch.availableFrom.getTime();

    return {
      ...patch,
      ...(sameAmenities ? { amenities: undefined } : {}),
      ...(sameAvailableFrom ? { availableFrom: undefined } : {}),
    };
  }

  /** Volta à revisão, guardando o estado a repor depois da aprovação. */
  private sendToReview(current: PropertyStatus) {
    return {
      status: PropertyStatus.PENDING_REVIEW,
      statusBeforeReview: statusToRestoreAfterReview(current),
    };
  }

  private async assertOwnerMayReopen(ownerId: string) {
    const owner = await this.prisma.user.findUnique({
      where: { id: ownerId },
      select: { listingsSuspendedUntil: true },
    });

    if (
      owner?.listingsSuspendedUntil &&
      owner.listingsSuspendedUntil > new Date()
    ) {
      throw new ForbiddenException(
        'Os teus anúncios estão suspensos por cancelamentos de reservas confirmadas e ainda não podem voltar a aceitar reservas.',
      );
    }
  }

  private manages(viewer: Viewer | null, ownerId: string): boolean {
    return (
      viewer !== null &&
      (viewer.role === UserRole.ADMIN || viewer.id === ownerId)
    );
  }

  private async viewerOf(userId: string): Promise<Viewer | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });
  }

  private async viewerOrThrow(userId: string): Promise<Viewer> {
    const viewer = await this.viewerOf(userId);
    if (!viewer) {
      throw new NotFoundException('Utilizador não encontrado.');
    }
    return viewer;
  }

  private async assertAdmin(userId: string) {
    const viewer = await this.viewerOf(userId);
    if (viewer?.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Não tens permissão para executar esta operação.',
      );
    }
  }

  private notify(
    pushToken: string | null,
    message: { title: string; body: string; data: Record<string, unknown> },
  ) {
    if (!pushToken) return;
    this.push.send({ to: pushToken, ...message }).catch(() => {});
  }

  private pageMeta(page: number, limit: number, total: number) {
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    return {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
  }
}
