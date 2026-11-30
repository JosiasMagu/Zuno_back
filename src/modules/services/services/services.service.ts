import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  CategoryKind,
  Prisma,
  ServiceBookingStatus,
  ServicePricingType,
  ServiceStatus,
  UserRole,
} from '@prisma/client';

import { assertAdmin } from '../../../shared/access/assert-admin';
import { AuditService } from '../../../shared/audit/audit.service';
import { categoryScope } from '../../../shared/categories/category-scope';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  runSerializable,
  writeConflict,
} from '../../../shared/db/serializable-transaction';
import { hideFromOutsiders } from '../../../shared/moderation/hide-from-outsiders';
import {
  assertMayReopenListings,
  editorOf,
  managerRoleOf,
  promoteToProvider,
  publisherOf,
  publishesWithoutReview,
} from '../../../shared/moderation/listing-access';
import {
  changedFields,
  changesModeratedContent,
  returnsToReview,
} from '../../../shared/moderation/listing-moderation';
import {
  approvalNoticeBody,
  editOutcomeMessage,
  notifyOwner,
  rejectionNoticeBody,
} from '../../../shared/moderation/listing-notices';
import { PushService } from '../../../shared/push/push.service';
import { listingsSuspended } from '../../../shared/strikes/provider-strikes';
import { VerificationsService } from '../../verifications/services/verifications.service';
import { CreateServiceDto } from '../dto/create-service.dto';
import {
  FindServicesQueryDto,
  ServiceSortBy,
} from '../dto/find-services-query.dto';
import { UpdateServiceDto } from '../dto/update-service.dto';
import { ServicePresenter } from '../presenters/service.presenter';

const PROVIDER_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
} as const;

const PROVIDER_DETAIL_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
  bio: true,
  providerRating: true,
  providerReviews: true,
} as const;

const CATEGORY_SELECT = {
  id: true,
  name: true,
  slug: true,
} as const;

const PHOTOS_ORDER = [
  { isPrimary: 'desc' as const },
  { order: 'asc' as const },
];

/**
 * Quantos trabalhos do serviço chegaram ao fim. Conta-se nas reservas em vez
 * de se guardar num contador, que ninguém mantinha e mostrava sempre zero.
 */
const COMPLETED_JOBS = {
  select: { bookings: { where: { status: ServiceBookingStatus.COMPLETED } } },
} satisfies Prisma.ServiceInclude['_count'];

/** O anúncio como sai nas listas, públicas e do provider. */
const LISTING_INCLUDE = {
  provider: { select: PROVIDER_SELECT },
  category: { select: CATEGORY_SELECT },
  photos: { orderBy: PHOTOS_ORDER },
  _count: COMPLETED_JOBS,
} satisfies Prisma.ServiceInclude;

/** O anúncio depois da decisão de um admin, com o destino do aviso ao provider. */
const DECIDED_INCLUDE = {
  ...LISTING_INCLUDE,
  provider: { select: { ...PROVIDER_SELECT, pushToken: true } },
} satisfies Prisma.ServiceInclude;

/** O que uma edição precisa de saber do anúncio para ver o que muda. */
const EDITABLE_SELECT = {
  id: true,
  providerId: true,
  status: true,
  title: true,
  description: true,
  categoryId: true,
  basePrice: true,
  pricingType: true,
  estimatedHours: true,
  location: true,
  latitude: true,
  longitude: true,
  acceptsUrgent: true,
  urgentSurcharge: true,
} satisfies Prisma.ServiceSelect;

/** Reservas em que o serviço ainda tem trabalho ou dinheiro por fechar. */
const BOOKINGS_IN_PROGRESS: ServiceBookingStatus[] = [
  ServiceBookingStatus.PENDING,
  ServiceBookingStatus.IN_PROGRESS,
  ServiceBookingStatus.DISPUTED,
];

const NOT_FOUND = 'Serviço não encontrado.';
const UPDATED = 'Serviço atualizado com sucesso.';
const REMOVAL_BLOCKED =
  'Este serviço tem reservas em curso. Pausa o anúncio para não receber mais pedidos e remove-o quando elas terminarem.';
const REOPENING_SUSPENDED =
  'Os teus anúncios estão suspensos por cancelamentos de reservas e ainda não podem voltar a aceitar pedidos.';

/** Quantos anúncios por página nas listas do provider e do admin, por omissão. */
const DEFAULT_LISTINGS_PAGE_SIZE = 50;

interface ListingsPage {
  page?: number;
  limit?: number;
}

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly push: PushService,
    private readonly verifications: VerificationsService,
  ) {}

  async create(providerId: string, dto: CreateServiceDto) {
    const categoryId = dto.categoryId.trim();
    const provider = await publisherOf(this.prisma, providerId);

    await this.assertServiceCategory(categoryId);

    const pricingType = dto.pricingType ?? ServicePricingType.FIXED;

    if (pricingType === ServicePricingType.HOURLY && !dto.estimatedHours) {
      throw new BadRequestException('Pricing por hora requer estimatedHours.');
    }

    if (dto.acceptsUrgent && dto.urgentSurcharge === undefined) {
      throw new BadRequestException(
        'urgentSurcharge é obrigatório se acceptsUrgent=true.',
      );
    }

    if (!dto.acceptsUrgent && dto.urgentSurcharge !== undefined) {
      throw new BadRequestException(
        'urgentSurcharge só pode ser definido se acceptsUrgent=true.',
      );
    }

    const autoApprove = await publishesWithoutReview(
      this.verifications,
      'service',
      providerId,
    );

    // Só depois de o pedido estar validado: um anúncio recusado não muda a conta.
    await promoteToProvider(this.prisma, providerId, provider);

    const service = await this.prisma.service.create({
      data: {
        providerId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        categoryId,
        basePrice: dto.basePrice,
        pricingType,
        estimatedHours: dto.estimatedHours,
        location: dto.location.trim(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        acceptsUrgent: dto.acceptsUrgent ?? false,
        urgentSurcharge: dto.urgentSurcharge,
        status: autoApprove
          ? ServiceStatus.ACTIVE
          : ServiceStatus.PENDING_REVIEW,
        isActive: autoApprove,
      },
      include: LISTING_INCLUDE,
    });

    return {
      message: autoApprove
        ? 'Serviço criado e publicado com sucesso.'
        : 'Serviço criado com sucesso. Aguarda aprovação do administrador.',
      data: ServicePresenter.toProviderListingItem(service),
    };
  }

  async findAll(query: FindServicesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException(
        'O preço mínimo não pode ser maior que o preço máximo.',
      );
    }

    const where: Prisma.ServiceWhereInput = {
      status: ServiceStatus.ACTIVE,
      isActive: true,
      // Os anúncios de uma conta suspensa saem do catálogo enquanto durar.
      provider: { isActive: true },
    };

    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
        {
          category: { is: { name: { contains: search, mode: 'insensitive' } } },
        },
      ];
    }

    // A categoria pedida e as que estão debaixo dela.
    const categoryIds = await categoryScope(this.prisma, query);
    if (categoryIds) {
      where.categoryId = { in: categoryIds };
    }

    if (query.location?.trim()) {
      where.location = { contains: query.location.trim(), mode: 'insensitive' };
    }

    if (query.isUrgent !== undefined) {
      where.acceptsUrgent = query.isUrgent;
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.basePrice = {};
      if (query.minPrice !== undefined) where.basePrice.gte = query.minPrice;
      if (query.maxPrice !== undefined) where.basePrice.lte = query.maxPrice;
    }

    const orderBy = this.buildOrderBy(query.sortBy);

    const [items, total] = await Promise.all([
      this.prisma.service.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: LISTING_INCLUDE,
      }),
      this.prisma.service.count({ where }),
    ]);

    return {
      message: 'Serviços obtidos com sucesso.',
      data: items.map((item) => ServicePresenter.toListItem(item)),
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

  /**
   * Detalhe público: só anúncios activos. Quem gere o anúncio também o recebe
   * fora do catálogo, como em `findMine`: a app abre-o por esta rota.
   */
  async findOne(id: string, viewerId?: string) {
    const service = await this.prisma.service.findFirst({
      where: {
        id,
        status: ServiceStatus.ACTIVE,
        provider: { isActive: true },
      },
      include: {
        provider: { select: PROVIDER_DETAIL_SELECT },
        category: { select: CATEGORY_SELECT },
        photos: { orderBy: PHOTOS_ORDER },
        _count: COMPLETED_JOBS,
      },
    });

    if (!service) {
      if (!viewerId) throw new NotFoundException(NOT_FOUND);
      return hideFromOutsiders(() => this.findMine(viewerId, id), NOT_FOUND);
    }

    return {
      message: 'Serviço obtido com sucesso.',
      data: ServicePresenter.toDetails(service),
    };
  }

  /**
   * O anúncio como o provider o vê, em qualquer estado menos removido. O
   * detalhe público só mostra anúncios activos, por isso é daqui que a app
   * lê um anúncio em revisão ou rejeitado para o editar.
   */
  async findMine(userId: string, id: string) {
    const service = await this.prisma.service.findUnique({
      where: { id },
      include: {
        provider: { select: PROVIDER_DETAIL_SELECT },
        category: { select: CATEGORY_SELECT },
        photos: { orderBy: PHOTOS_ORDER },
        _count: COMPLETED_JOBS,
      },
    });

    if (!service || service.status === ServiceStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    await managerRoleOf(
      this.prisma,
      userId,
      service.providerId,
      'Não tens permissão para ver este anúncio.',
    );

    return {
      message: 'Serviço obtido com sucesso.',
      data: ServicePresenter.toProviderDetails(service),
    };
  }

  async findMyListings(userId: string, query: ListingsPage = {}) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!user) {
      throw new NotFoundException('Utilizador não encontrado.');
    }

    // Um anúncio removido deixa de aparecer, como nos equipamentos.
    const where: Prisma.ServiceWhereInput =
      user.role === UserRole.ADMIN
        ? { status: { not: ServiceStatus.DELETED } }
        : { providerId: userId, status: { not: ServiceStatus.DELETED } };

    return {
      message: 'Serviços obtidos com sucesso.',
      ...(await this.listingsPage(where, { createdAt: 'desc' }, query)),
    };
  }

  async findPending(adminId: string, query: ListingsPage = {}) {
    await assertAdmin(this.prisma, adminId);

    return {
      message: 'Serviços pendentes de revisão obtidos com sucesso.',
      ...(await this.listingsPage(
        { status: ServiceStatus.PENDING_REVIEW },
        { createdAt: 'asc' },
        query,
      )),
    };
  }

  async approve(adminId: string, serviceId: string) {
    await assertAdmin(this.prisma, adminId);

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: {
        id: true,
        status: true,
        provider: { select: { listingsSuspendedUntil: true } },
      },
    });

    if (!service) {
      throw new NotFoundException(NOT_FOUND);
    }

    if (service.status === ServiceStatus.ACTIVE) {
      throw new BadRequestException('Este serviço já está activo.');
    }

    if (service.status === ServiceStatus.DELETED) {
      throw new BadRequestException(
        'Não é possível aprovar um serviço removido.',
      );
    }

    const updated = await this.prisma.service.update({
      where: { id: serviceId },
      data: {
        status: ServiceStatus.ACTIVE,
        // A aprovação não desfaz uma suspensão por strikes: o anúncio fica
        // aprovado, mas pausado até a suspensão acabar.
        isActive: !listingsSuspended(service.provider?.listingsSuspendedUntil),
        rejectionReason: null,
        rejectedAt: null,
      },
      include: DECIDED_INCLUDE,
    });

    notifyOwner(this.push, updated.provider?.pushToken, {
      title: 'Serviço aprovado',
      body: approvalNoticeBody(updated.title),
      data: { type: 'service_approved', serviceId },
    });

    await this.audit.record({
      action: AuditAction.SERVICE_APPROVED,
      actorId: adminId,
      targetType: 'Service',
      targetId: serviceId,
      metadata: { previousStatus: service.status, title: updated.title },
    });

    return {
      message: 'Serviço aprovado com sucesso.',
      data: ServicePresenter.toProviderListingItem(updated),
    };
  }

  async reject(adminId: string, serviceId: string, reason?: string) {
    await assertAdmin(this.prisma, adminId);

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, status: true },
    });

    if (!service) {
      throw new NotFoundException(NOT_FOUND);
    }

    if (service.status === ServiceStatus.REJECTED) {
      throw new BadRequestException('Este serviço já foi rejeitado.');
    }

    if (service.status === ServiceStatus.DELETED) {
      throw new BadRequestException(
        'Não é possível rejeitar um serviço removido.',
      );
    }

    const rejectionReason = reason?.trim() || null;

    const updated = await this.prisma.service.update({
      where: { id: serviceId },
      data: {
        status: ServiceStatus.REJECTED,
        isActive: false,
        // Fica no anúncio para o provider saber o que corrigir.
        rejectionReason,
        rejectedAt: new Date(),
      },
      include: DECIDED_INCLUDE,
    });

    notifyOwner(this.push, updated.provider?.pushToken, {
      title: 'Anúncio rejeitado',
      body: rejectionNoticeBody(updated.title, rejectionReason),
      data: { type: 'service_rejected', serviceId },
    });

    await this.audit.record({
      action: AuditAction.SERVICE_REJECTED,
      actorId: adminId,
      targetType: 'Service',
      targetId: serviceId,
      metadata: {
        previousStatus: service.status,
        title: updated.title,
        reason: rejectionReason,
      },
    });

    return {
      message: rejectionReason
        ? `Serviço rejeitado. Motivo: ${rejectionReason}`
        : 'Serviço rejeitado.',
      data: ServicePresenter.toProviderListingItem(updated),
    };
  }

  async toggleAvailability(userId: string, serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, providerId: true, status: true, isActive: true },
    });

    if (!service) {
      throw new NotFoundException(NOT_FOUND);
    }

    const actorRole = await managerRoleOf(
      this.prisma,
      userId,
      service.providerId,
      'Não tens permissão para alterar este serviço.',
    );

    if (service.status !== ServiceStatus.ACTIVE) {
      throw new BadRequestException(
        'Apenas serviços activos podem ter a disponibilidade alterada.',
      );
    }

    if (!service.isActive) {
      await assertMayReopenListings(
        this.prisma,
        service.providerId,
        actorRole,
        REOPENING_SUSPENDED,
      );
    }

    const updated = await this.prisma.service.update({
      where: { id: serviceId },
      data: { isActive: !service.isActive },
      include: LISTING_INCLUDE,
    });

    await this.audit.record({
      action: AuditAction.SERVICE_AVAILABILITY_TOGGLED,
      actorId: userId,
      targetType: 'Service',
      targetId: serviceId,
      metadata: {
        actorRole,
        from: service.isActive,
        to: updated.isActive,
        title: updated.title,
      },
    });

    return {
      message: updated.isActive
        ? 'Serviço marcado como disponível.'
        : 'Serviço marcado como indisponível.',
      data: ServicePresenter.toProviderListingItem(updated),
    };
  }

  /**
   * Edita um anúncio. Só conta o que muda de facto. Mudar o que um admin
   * aprovou devolve o anúncio à revisão, e qualquer mudança num anúncio
   * rejeitado pede nova revisão.
   */
  async update(userId: string, id: string, dto: UpdateServiceDto) {
    const existing = await this.prisma.service.findUnique({
      where: { id },
      select: EDITABLE_SELECT,
    });

    if (!existing || existing.status === ServiceStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const editorRole = await managerRoleOf(
      this.prisma,
      userId,
      existing.providerId,
      'Não tens permissão para editar este serviço.',
    );

    const patch = this.toPatch(dto);
    const changed = changedFields(existing, patch);

    if (patch.categoryId !== undefined && changed.includes('categoryId')) {
      await this.assertServiceCategory(patch.categoryId);
    }

    const willAcceptUrgent = dto.acceptsUrgent ?? existing.acceptsUrgent;
    const willHaveSurcharge =
      dto.urgentSurcharge ?? existing.urgentSurcharge ?? undefined;

    if (willAcceptUrgent && willHaveSurcharge === undefined) {
      throw new BadRequestException(
        'urgentSurcharge é obrigatório se acceptsUrgent=true.',
      );
    }

    if (!willAcceptUrgent && dto.urgentSurcharge !== undefined) {
      throw new BadRequestException(
        'urgentSurcharge só pode ser definido se acceptsUrgent=true.',
      );
    }

    const backToReview = returnsToReview({
      status: existing.status,
      editor: await editorOf(
        this.verifications,
        'service',
        editorRole,
        existing.providerId,
      ),
      changed: changed.length > 0,
      moderatedContentChanged: changesModeratedContent(changed),
    });

    const updated = await this.prisma.service.update({
      where: { id },
      data: {
        ...patch,
        urgentSurcharge:
          dto.acceptsUrgent === false ? null : dto.urgentSurcharge,
        ...(backToReview ? { status: ServiceStatus.PENDING_REVIEW } : {}),
      },
      include: LISTING_INCLUDE,
    });

    if (backToReview) {
      await this.audit.record({
        action: AuditAction.SERVICE_SENT_TO_REVIEW,
        actorId: userId,
        targetType: 'Service',
        targetId: id,
        metadata: {
          previousStatus: existing.status,
          changed,
          title: updated.title,
        },
      });
    }

    return {
      message: editOutcomeMessage(backToReview, existing.status, UPDATED),
      data: ServicePresenter.toProviderListingItem(updated),
    };
  }

  /**
   * As fotos de um anúncio mudaram. Uma foto nova é conteúdo que nenhum
   * admin viu, por isso conta como mudar o que foi aprovado. Devolve true
   * quando o anúncio voltou à revisão.
   */
  async reviewAfterPhotoChange(change: {
    actorId: string;
    actorRole: UserRole;
    service: { id: string; providerId: string; status: ServiceStatus };
    addedPhotos: boolean;
  }): Promise<boolean> {
    const { service } = change;

    const backToReview = returnsToReview({
      status: service.status,
      editor: await editorOf(
        this.verifications,
        'service',
        change.actorRole,
        service.providerId,
      ),
      changed: true,
      moderatedContentChanged: change.addedPhotos,
    });

    if (!backToReview) {
      return false;
    }

    await this.prisma.service.update({
      where: { id: service.id },
      data: { status: ServiceStatus.PENDING_REVIEW },
    });

    await this.audit.record({
      action: AuditAction.SERVICE_SENT_TO_REVIEW,
      actorId: change.actorId,
      targetType: 'Service',
      targetId: service.id,
      metadata: { previousStatus: service.status, changed: ['photos'] },
    });

    return true;
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.service.findUnique({
      where: { id },
      select: { id: true, providerId: true, status: true },
    });

    if (!existing || existing.status === ServiceStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const actorRole = await managerRoleOf(
      this.prisma,
      userId,
      existing.providerId,
      'Não tens permissão para remover este serviço.',
    );

    // Dentro da transacção, para não se cruzar com um orçamento que é
    // aceite ao mesmo tempo.
    await runSerializable(
      this.prisma,
      async (tx) => {
        const inProgress = await tx.serviceBooking.count({
          where: { serviceId: id, status: { in: BOOKINGS_IN_PROGRESS } },
        });

        if (inProgress > 0) {
          throw new BadRequestException(REMOVAL_BLOCKED);
        }

        await tx.service.update({
          where: { id },
          data: { status: ServiceStatus.DELETED, isActive: false },
        });
      },
      writeConflict(
        'Entrou uma reserva enquanto removias o serviço. Actualiza e tenta de novo.',
      ),
    );

    await this.audit.record({
      action: AuditAction.SERVICE_REMOVED,
      actorId: userId,
      targetType: 'Service',
      targetId: id,
      metadata: {
        actorRole,
        providerWasSelf: existing.providerId === userId,
      },
    });

    return { message: 'Serviço removido com sucesso.' };
  }

  /** Uma página de anúncios no formato das listas do provider e do admin. */
  private async listingsPage(
    where: Prisma.ServiceWhereInput,
    orderBy: Prisma.ServiceOrderByWithRelationInput,
    query: ListingsPage,
  ) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit =
      query.limit && query.limit > 0 ? query.limit : DEFAULT_LISTINGS_PAGE_SIZE;

    const [items, total] = await Promise.all([
      this.prisma.service.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: LISTING_INCLUDE,
      }),
      this.prisma.service.count({ where }),
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      data: items.map((item) => ServicePresenter.toProviderListingItem(item)),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  /** A categoria existe, está activa e serve para serviços. */
  private async assertServiceCategory(categoryId: string) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, isActive: true },
    });

    if (!category) {
      throw new BadRequestException('Categoria não encontrada ou inativa.');
    }

    if (
      category.kind !== CategoryKind.SERVICE &&
      category.kind !== CategoryKind.BOTH
    ) {
      throw new BadRequestException(
        'Esta categoria não está marcada para serviços.',
      );
    }
  }

  /** O pedido de edição com os nomes das colunas. O que não veio fica undefined. */
  private toPatch(dto: UpdateServiceDto) {
    return {
      title: dto.title?.trim(),
      description: dto.description?.trim(),
      categoryId: dto.categoryId?.trim(),
      basePrice: dto.basePrice,
      pricingType: dto.pricingType,
      estimatedHours: dto.estimatedHours,
      location: dto.location?.trim(),
      latitude: dto.latitude,
      longitude: dto.longitude,
      acceptsUrgent: dto.acceptsUrgent,
    };
  }

  private buildOrderBy(
    sortBy?: ServiceSortBy,
  ): Prisma.ServiceOrderByWithRelationInput[] {
    switch (sortBy) {
      case ServiceSortBy.LOWEST_PRICE:
        return [{ basePrice: 'asc' }, { createdAt: 'desc' }];

      case ServiceSortBy.HIGHEST_PRICE:
        return [{ basePrice: 'desc' }, { createdAt: 'desc' }];

      case ServiceSortBy.RELEVANT:
        // Os mais avaliados e os de melhor nota primeiro. O contador de
        // trabalhos concluídos nunca foi mantido.
        return [
          { totalReviews: 'desc' },
          { totalRating: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
        ];

      case ServiceSortBy.NEAREST:
      case ServiceSortBy.NEWEST:
      default:
        return [{ createdAt: 'desc' }];
    }
  }
}
