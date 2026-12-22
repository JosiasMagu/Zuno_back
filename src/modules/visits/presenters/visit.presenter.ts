import { Prisma, VisitStatus } from '@prisma/client';

import {
  ADDRESS_VISIBLE_VISIT_STATUSES,
  visitReportDeadline,
} from '../visit-rules';

const PERSON_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
  phone: true,
  pushToken: true,
} as const;

/** Tudo o que uma visita precisa para ser mostrada e decidida. */
export const VISIT_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      city: true,
      neighbourhood: true,
      address: true,
      monthlyRent: true,
      status: true,
      photos: { where: { isPrimary: true }, take: 1, select: { url: true } },
    },
  },
  client: { select: PERSON_SELECT },
  owner: { select: PERSON_SELECT },
  payment: {
    select: {
      id: true,
      status: true,
      receiptNumber: true,
      totalCharged: true,
      depositStatus: true,
      clientId: true,
      declaredAt: true,
    },
  },
} satisfies Prisma.PropertyVisitInclude;

export type VisitEntity = Prisma.PropertyVisitGetPayload<{
  include: typeof VISIT_INCLUDE;
}>;

export type VisitViewerRole = 'CLIENT' | 'OWNER' | 'ADMIN';

export class VisitPresenter {
  /**
   * A visita vista por uma das partes ou por um admin. A morada e o telefone
   * do dono só saem para o cliente depois de o dono confirmar; o telefone do
   * cliente só sai para o dono nessa altura também.
   */
  static toItem(visit: VisitEntity, role: VisitViewerRole) {
    const contactsOpen = ADDRESS_VISIBLE_VISIT_STATUSES.includes(visit.status);
    const seesAddress = role !== 'CLIENT' || contactsOpen;
    const seesPhones = role === 'ADMIN' || contactsOpen;

    const cancelledBy =
      visit.cancelledById === null
        ? null
        : visit.cancelledById === visit.clientId
          ? 'CLIENT'
          : visit.cancelledById === visit.ownerId
            ? 'OWNER'
            : 'ZUNO';

    return {
      id: visit.id,
      status: visit.status,
      scheduledFor: visit.scheduledFor,
      message: visit.message,
      fee: Number(visit.fee),
      expiresAt: visit.expiresAt,
      confirmedAt: visit.confirmedAt,
      declineReason: visit.declineReason,
      cancelledAt: visit.cancelledAt,
      cancelledBy,
      cancellationReason: visit.cancellationReason,
      noShowReportedAt: visit.noShowReportedAt,
      noShowNote: visit.noShowNote,
      completedAt: visit.completedAt,
      /** Até quando o cliente pode dizer que o dono faltou. */
      reportDeadline:
        visit.status === VisitStatus.CONFIRMED
          ? visitReportDeadline(visit.scheduledFor)
          : null,
      createdAt: visit.createdAt,
      viewerRole: role,
      property: {
        id: visit.property.id,
        title: visit.property.title,
        city: visit.property.city,
        neighbourhood: visit.property.neighbourhood,
        monthlyRent:
          visit.property.monthlyRent === null
            ? null
            : Number(visit.property.monthlyRent),
        image: visit.property.photos[0]?.url ?? null,
        address: seesAddress ? visit.property.address : null,
      },
      client: {
        id: visit.client.id,
        name: visit.client.name,
        avatarUrl: visit.client.avatarUrl,
        phone: seesPhones && role !== 'CLIENT' ? visit.client.phone : null,
      },
      owner: {
        id: visit.owner.id,
        name: visit.owner.name,
        avatarUrl: visit.owner.avatarUrl,
        phone: seesPhones && role !== 'OWNER' ? visit.owner.phone : null,
      },
      payment: visit.payment
        ? {
            id: visit.payment.id,
            status: visit.payment.status,
            receiptNumber: visit.payment.receiptNumber,
            declaredAt: visit.payment.declaredAt,
          }
        : null,
    };
  }
}
