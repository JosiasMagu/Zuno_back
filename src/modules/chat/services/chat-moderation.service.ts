import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  ChatReportReason,
  Prisma,
  UserRole,
} from '@prisma/client';

import { AuditService } from '../../../shared/audit/audit.service';
import { PrismaService } from '../../../shared/db/prisma.service';
import { OPEN_DISPUTES } from '../../../shared/disputes/open-disputes';
import { PushService } from '../../../shared/push/push.service';
import {
  OpenConversationAsAdminDto,
  ReportConversationDto,
  ResolveConversationReportDto,
} from '../dto/chat-moderation.dto';
import { ChatPresenter } from '../presenters/chat.presenter';
import { ChatService } from './chat.service';

export const REPORT_LABEL: Record<ChatReportReason, string> = {
  OUTSIDE_PAYMENT: 'Pede pagamento fora da Zuno',
  SCAM: 'Suspeita de burla',
  ABUSE: 'Linguagem ofensiva ou ameaças',
  OTHER: 'Outro motivo',
};

/** Porque é que um admin pode ler uma conversa, enquanto o caso está aberto. */
type Ground = {
  kind: 'REPORT' | 'DISPUTE' | 'EMERGENCY';
  id: string;
  label: string;
  note: string | null;
  since: Date;
};

const MESSAGES_SHOWN = 200;
const CASES_SHOWN = 100;

const PERSON = { select: { id: true, name: true, avatarUrl: true } };
const TITLE = { select: { id: true, title: true } };

const CASE_INCLUDE = {
  client: PERSON,
  owner: PERSON,
  equipment: TITLE,
  service: TITLE,
  property: TITLE,
  reports: { where: { resolvedAt: null }, orderBy: { createdAt: 'desc' } },
} satisfies Prisma.ConversationInclude;

type CaseConversation = Prisma.ConversationGetPayload<{
  include: typeof CASE_INCLUDE;
}>;

/**
 * O acesso da Zuno às conversas. Um admin só lê uma conversa com um caso
 * aberto: uma denúncia de uma das pontas, ou uma disputa ou emergência entre
 * as mesmas duas pessoas sobre o mesmo anúncio. Escreve sempre o motivo, e
 * cada leitura fica em auditoria.
 */
@Injectable()
export class ChatModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly audit: AuditService,
    private readonly push: PushService,
  ) {}

  /** Uma das pontas denuncia a conversa. Uma denúncia em aberto por pessoa. */
  async report(
    userId: string,
    conversationId: string,
    dto: ReportConversationDto,
  ) {
    await this.chat.assertParticipant(userId, conversationId);

    const open = await this.prisma.conversationReport.findFirst({
      where: { conversationId, reporterId: userId, resolvedAt: null },
      select: { id: true },
    });
    if (open) {
      return {
        message:
          'Já recebemos a sua denúncia. A equipa Zuno está a analisá-la.',
        data: { id: open.id },
      };
    }

    const report = await this.prisma.conversationReport.create({
      data: {
        conversationId,
        reporterId: userId,
        reason: dto.reason,
        note: dto.note || null,
      },
      select: { id: true },
    });

    await this.audit.record({
      action: AuditAction.CHAT_REPORTED,
      actorId: userId,
      targetType: 'Conversation',
      targetId: conversationId,
      metadata: { reportId: report.id, reason: dto.reason },
    });
    await this.notifyAdmins(dto.reason, conversationId);

    return {
      message: 'Denúncia enviada. A equipa Zuno vai analisar a conversa.',
      data: { id: report.id },
    };
  }

  /** As conversas que um admin pode abrir agora, e porquê. */
  async findCases() {
    const [reported, disputes, emergencies] = await Promise.all([
      this.prisma.conversation.findMany({
        where: { reports: { some: { resolvedAt: null } } },
        include: CASE_INCLUDE,
        take: CASES_SHOWN,
      }),
      this.prisma.dispute.findMany({
        where: OPEN_DISPUTES,
        select: {
          booking: {
            select: { clientId: true, ownerId: true, equipmentId: true },
          },
          serviceBooking: {
            select: { clientId: true, providerId: true, serviceId: true },
          },
          stay: {
            select: { clientId: true, ownerId: true, propertyId: true },
          },
        },
        take: CASES_SHOWN,
      }),
      this.prisma.stayEmergency.findMany({
        where: { resolvedAt: null },
        select: {
          stay: {
            select: { clientId: true, ownerId: true, propertyId: true },
          },
        },
        take: CASES_SHOWN,
      }),
    ]);

    const keys: Prisma.ConversationWhereInput[] = emergencies.map(
      ({ stay }) => stay,
    );
    for (const { booking, serviceBooking, stay } of disputes) {
      if (booking) keys.push(booking);
      if (stay) keys.push(stay);
      if (serviceBooking) {
        const { providerId: ownerId, ...rest } = serviceBooking;
        keys.push({ ...rest, ownerId });
      }
    }
    const involved = keys.length
      ? await this.prisma.conversation.findMany({
          where: {
            OR: keys,
            id: { notIn: reported.map(({ id }) => id) },
          },
          include: CASE_INCLUDE,
          take: CASES_SHOWN,
        })
      : [];

    const cases = (
      await Promise.all(
        [...reported, ...involved].map(async (conversation) => ({
          ...this.toCase(conversation),
          grounds: await this.groundsFor(conversation),
        })),
      )
    ).filter(({ grounds }) => grounds.length > 0);
    const latest = (c: (typeof cases)[number]) =>
      Math.max(...c.grounds.map((g) => g.since.getTime()));

    return {
      message: 'Conversas com casos em aberto.',
      data: cases.sort((a, b) => latest(b) - latest(a)),
      meta: { total: cases.length },
    };
  }

  /**
   * Um admin lê a conversa. A auditoria grava-se antes, na mesma transacção:
   * se ela falhar, a conversa não abre. Não marca mensagens como lidas.
   */
  async openAsAdmin(
    adminId: string,
    conversationId: string,
    dto: OpenConversationAsAdminDto,
  ) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: CASE_INCLUDE,
    });
    if (!conversation) throw new NotFoundException('Conversa não encontrada.');

    const grounds = await this.groundsFor(conversation);
    if (grounds.length === 0) {
      throw new ForbiddenException(
        'Esta conversa não tem nenhuma denúncia, disputa ou emergência em aberto, por isso não pode ser lida.',
      );
    }

    const messages = await this.prisma.$transaction(async (tx) => {
      await this.audit.record(
        {
          action: AuditAction.CHAT_OPENED_BY_ADMIN,
          actorId: adminId,
          targetType: 'Conversation',
          targetId: conversationId,
          metadata: {
            reason: dto.reason,
            grounds: grounds.map(({ kind, id }) => `${kind}:${id}`),
          },
        },
        tx,
      );

      return tx.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        take: MESSAGES_SHOWN,
        include: { sender: PERSON },
      });
    });

    return {
      message: 'Conversa aberta. O acesso ficou registado.',
      data: {
        ...this.toCase(conversation),
        grounds,
        messages: messages.map((m) => ChatPresenter.toMessage(m)),
      },
    };
  }

  /** Fecha uma denúncia. Sem outro caso, a conversa volta a ser privada. */
  async resolveReport(
    adminId: string,
    reportId: string,
    dto: ResolveConversationReportDto,
  ) {
    const report = await this.prisma.conversationReport.findUnique({
      where: { id: reportId },
      select: { id: true, conversationId: true, resolvedAt: true },
    });
    if (!report) throw new NotFoundException('Denúncia não encontrada.');

    if (!report.resolvedAt) {
      await this.prisma.conversationReport.update({
        where: { id: reportId },
        data: {
          resolvedAt: new Date(),
          resolvedById: adminId,
          resolution: dto.resolution,
        },
      });
      await this.audit.record({
        action: AuditAction.CHAT_REPORT_RESOLVED,
        actorId: adminId,
        targetType: 'Conversation',
        targetId: report.conversationId,
        metadata: { reportId, resolution: dto.resolution },
      });
    }

    return { message: 'Denúncia resolvida.' };
  }

  /** Os casos abertos que deixam ler esta conversa. */
  private async groundsFor(conversation: CaseConversation): Promise<Ground[]> {
    const { clientId, ownerId, equipmentId, serviceId, propertyId } =
      conversation;

    const reservation: Prisma.DisputeWhereInput = equipmentId
      ? { booking: { clientId, ownerId, equipmentId } }
      : serviceId
        ? { serviceBooking: { clientId, providerId: ownerId, serviceId } }
        : { stay: { clientId, ownerId, propertyId: propertyId ?? '' } };

    const [disputes, emergencies] = await Promise.all([
      this.prisma.dispute.findMany({
        where: { ...OPEN_DISPUTES, ...reservation },
        select: { id: true, description: true, createdAt: true },
      }),
      propertyId
        ? this.prisma.stayEmergency.findMany({
            where: {
              resolvedAt: null,
              stay: { clientId, ownerId, propertyId },
            },
            select: { id: true, note: true, createdAt: true },
          })
        : [],
    ]);

    return [
      ...conversation.reports.map((r) => ({
        kind: 'REPORT' as const,
        id: r.id,
        label: REPORT_LABEL[r.reason],
        note: r.note,
        since: r.createdAt,
      })),
      ...disputes.map((d) => ({
        kind: 'DISPUTE' as const,
        id: d.id,
        label: 'Disputa em aberto',
        note: d.description,
        since: d.createdAt,
      })),
      ...emergencies.map((e) => ({
        kind: 'EMERGENCY' as const,
        id: e.id,
        label: 'Emergência em aberto',
        note: e.note,
        since: e.createdAt,
      })),
    ];
  }

  private toCase(conversation: CaseConversation) {
    const listing =
      conversation.equipment ?? conversation.service ?? conversation.property;

    return {
      conversationId: conversation.id,
      listing: listing?.title ?? null,
      client: conversation.client,
      owner: conversation.owner,
      lastMessageAt: conversation.lastMessageAt,
    };
  }

  private async notifyAdmins(reason: ChatReportReason, conversationId: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true, pushToken: { not: null } },
      select: { pushToken: true },
    });

    for (const { pushToken } of admins) {
      if (!pushToken) continue;
      this.push
        .send({
          to: pushToken,
          title: '🚩 Conversa denunciada',
          body: REPORT_LABEL[reason],
          data: { type: 'chat-report', conversationId },
        })
        .catch(() => {});
    }
  }
}
