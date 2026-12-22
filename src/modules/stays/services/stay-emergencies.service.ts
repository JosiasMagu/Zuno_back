import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  PaymentStatus,
  StayEmergencyKind,
  UserRole,
} from '@prisma/client';

import { AuditService } from '../../../shared/audit/audit.service';
import { PrismaService } from '../../../shared/db/prisma.service';
import { PushService } from '../../../shared/push/push.service';
import { ChatService } from '../../chat/services/chat.service';
import { ReportEmergencyDto } from '../dto/report-emergency.dto';
import { isStayUnderway } from '../stay-rules';

/** O que o hóspede escolheu, em palavras, para o dono e para os admins. */
export const EMERGENCY_LABEL: Record<StayEmergencyKind, string> = {
  ACCESS: 'Não consigo entrar na casa',
  WATER: 'Sem água ou fuga de água',
  POWER: 'Sem luz',
  SECURITY: 'Problema de segurança',
  DAMAGE: 'Avaria na casa',
  HEALTH: 'Problema de saúde',
  OTHER: 'Outra emergência',
};

/** Um segundo toque no botão, logo a seguir, não manda outra emergência. */
const REPEAT_WINDOW_MS = 2 * 60 * 1000;

const EMERGENCY_SELECT = {
  id: true,
  stayId: true,
  kind: true,
  note: true,
  createdAt: true,
  resolvedAt: true,
} as const;

/**
 * O botão de emergência do hóspede durante a estadia. A emergência chega ao
 * dono como mensagem urgente no chat da casa e como notificação, e aos
 * admins, que a vêem no painel até o dono ou um admin a dar por resolvida.
 */
@Injectable()
export class StayEmergenciesService {
  private readonly logger = new Logger(StayEmergenciesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly push: PushService,
    private readonly audit: AuditService,
  ) {}

  async report(userId: string, stayId: string, dto: ReportEmergencyDto) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      select: {
        id: true,
        clientId: true,
        status: true,
        checkIn: true,
        checkOutAt: true,
        leftEarlyAt: true,
        propertyId: true,
        property: { select: { title: true } },
        client: { select: { name: true } },
        owner: { select: { pushToken: true, phone: true } },
        payment: { select: { status: true } },
      },
    });

    if (!stay) throw new NotFoundException('Estadia não encontrada.');
    if (stay.clientId !== userId) {
      throw new ForbiddenException(
        'Só o hóspede pode enviar uma emergência desta estadia.',
      );
    }
    if (
      !isStayUnderway({
        ...stay,
        paymentHeld: stay.payment?.status === PaymentStatus.HELD,
      })
    ) {
      throw new BadRequestException(
        'O botão de emergência só funciona durante a estadia.',
      );
    }

    const note = dto.note?.trim() || null;
    const repeated = await this.prisma.stayEmergency.findFirst({
      where: {
        stayId,
        kind: dto.kind,
        resolvedAt: null,
        createdAt: { gte: new Date(Date.now() - REPEAT_WINDOW_MS) },
      },
      select: EMERGENCY_SELECT,
    });
    if (repeated) {
      return {
        message: 'Esta emergência já foi enviada.',
        data: { emergency: repeated, ownerPhone: stay.owner.phone },
      };
    }

    const emergency = await this.prisma.stayEmergency.create({
      data: { stayId, reporterId: userId, kind: dto.kind, note },
      select: EMERGENCY_SELECT,
    });

    const label = EMERGENCY_LABEL[dto.kind];
    await this.sendToOwnerChat(userId, stay.propertyId, label, note);

    this.notify(stay.owner.pushToken, {
      title: '🚨 Emergência na sua casa',
      body: `${stay.client.name} em "${stay.property.title}": ${label}.${note ? ` ${note}` : ''}`,
      data: { type: 'stay', stayId },
    });
    await this.notifyAdmins({
      title: '🚨 Emergência numa estadia',
      body: `${stay.client.name} em "${stay.property.title}": ${label}.`,
      data: { type: 'stay-emergency', stayId, emergencyId: emergency.id },
    });

    await this.audit.record({
      action: AuditAction.STAY_EMERGENCY_REPORTED,
      actorId: userId,
      targetType: 'Stay',
      targetId: stayId,
      metadata: { emergencyId: emergency.id, kind: dto.kind },
    });

    return {
      message: 'Emergência enviada ao dono e à equipa Zuno.',
      data: { emergency, ownerPhone: stay.owner.phone },
    };
  }

  /** As emergências por resolver, as mais recentes primeiro (painel admin). */
  async findOpen() {
    const items = await this.prisma.stayEmergency.findMany({
      where: { resolvedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        ...EMERGENCY_SELECT,
        stay: {
          select: {
            id: true,
            property: {
              select: {
                id: true,
                title: true,
                neighbourhood: true,
                city: true,
              },
            },
            client: { select: { id: true, name: true, phone: true } },
            owner: { select: { id: true, name: true, phone: true } },
          },
        },
      },
    });

    return {
      message: 'Emergências por resolver.',
      data: items.map((e) => ({ ...e, label: EMERGENCY_LABEL[e.kind] })),
      meta: { total: items.length },
    };
  }

  /** O dono da casa ou um admin dá a emergência por resolvida. */
  async resolve(userId: string, emergencyId: string) {
    const emergency = await this.prisma.stayEmergency.findUnique({
      where: { id: emergencyId },
      select: {
        id: true,
        resolvedAt: true,
        stay: { select: { id: true, ownerId: true } },
      },
    });
    if (!emergency) throw new NotFoundException('Emergência não encontrada.');

    const viewer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (viewer?.role !== UserRole.ADMIN && emergency.stay.ownerId !== userId) {
      throw new ForbiddenException(
        'Só o dono da casa ou a equipa Zuno podem resolver esta emergência.',
      );
    }

    if (!emergency.resolvedAt) {
      await this.prisma.stayEmergency.update({
        where: { id: emergencyId },
        data: { resolvedAt: new Date(), resolvedById: userId },
      });
      await this.audit.record({
        action: AuditAction.STAY_EMERGENCY_RESOLVED,
        actorId: userId,
        targetType: 'Stay',
        targetId: emergency.stay.id,
        metadata: { emergencyId },
      });
    }

    return { message: 'Emergência marcada como resolvida.' };
  }

  /** A mensagem urgente no chat da casa, entre o hóspede e o dono. */
  private async sendToOwnerChat(
    clientId: string,
    propertyId: string,
    label: string,
    note: string | null,
  ) {
    const text = `🚨 EMERGÊNCIA: ${label}${note ? `\n${note}` : ''}\n\n(Enviado pelo botão de emergência da Zuno)`;
    try {
      await this.chat.startConversation(clientId, {
        propertyId,
        firstMessage: text,
      });
    } catch (error) {
      // A notificação e o painel dos admins seguem na mesma.
      this.logger.warn(
        { err: error, propertyId },
        'Emergência sem mensagem no chat.',
      );
    }
  }

  private async notifyAdmins(message: {
    title: string;
    body: string;
    data: Record<string, unknown>;
  }) {
    const admins = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true, pushToken: { not: null } },
      select: { pushToken: true },
    });
    for (const admin of admins) this.notify(admin.pushToken, message);
  }

  private notify(
    pushToken: string | null,
    message: { title: string; body: string; data: Record<string, unknown> },
  ) {
    if (!pushToken) return;
    this.push.send({ to: pushToken, ...message }).catch(() => {});
  }
}
