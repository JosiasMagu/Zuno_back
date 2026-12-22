import { businessDateKey } from '../stay-rules';

type Person = { id: string; name: string; avatarUrl: string | null };

type StayEntity = {
  id: string;
  propertyId: string;
  clientId: string;
  ownerId: string;
  checkIn: Date;
  checkOut: Date;
  checkInAt: Date;
  checkOutAt: Date;
  nights: number;
  guests: number;
  rentalAmount: unknown;
  cleaningFee: unknown;
  depositAmount: unknown;
  platformFee: unknown;
  discountAmount: unknown;
  totalAmount: unknown;
  status: string;
  clientNote: string | null;
  expiresAt: Date | null;
  confirmedAt: Date | null;
  checkInConfirmedAt: Date | null;
  checkOutConfirmedAt: Date | null;
  leftEarlyAt?: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  property: {
    id: string;
    title: string;
    city: string;
    neighbourhood: string;
    status: string;
    photos?: { url: string }[];
    address?: string;
  };
  client?: Person;
  owner?: Person;
};

type StayDetailsEntity = StayEntity & {
  owner: StayEntity['owner'] & { phone?: string };
  emergencies?: Array<{
    id: string;
    kind: string;
    note: string | null;
    createdAt: Date;
    resolvedAt: Date | null;
  }>;
  payment?: {
    id: string;
    status: string;
    totalCharged: unknown;
    depositStatus: string;
    mpesaReference: string | null;
    receiptNumber: string;
    heldAt: Date | null;
    releasedAt: Date | null;
    declaredAt: Date | null;
  } | null;
};

const person = (p?: Person) =>
  p ? { id: p.id, name: p.name, avatarUrl: p.avatarUrl } : undefined;

export class StayPresenter {
  static toListItem(stay: StayEntity) {
    return {
      id: stay.id,
      propertyId: stay.propertyId,
      // Os dias sem hora, como o cliente os escolheu; as horas exactas a seguir.
      checkIn: businessDateKey(stay.checkIn),
      checkOut: businessDateKey(stay.checkOut),
      checkInAt: stay.checkInAt,
      checkOutAt: stay.checkOutAt,
      nights: stay.nights,
      guests: stay.guests,
      rentalAmount: Number(stay.rentalAmount),
      cleaningFee: Number(stay.cleaningFee),
      depositAmount: Number(stay.depositAmount),
      platformFee: Number(stay.platformFee),
      discountAmount: Number(stay.discountAmount),
      totalAmount: Number(stay.totalAmount),
      status: stay.status,
      clientNote: stay.clientNote,
      expiresAt: stay.expiresAt,
      confirmedAt: stay.confirmedAt,
      checkInConfirmedAt: stay.checkInConfirmedAt,
      checkOutConfirmedAt: stay.checkOutConfirmedAt,
      leftEarlyAt: stay.leftEarlyAt ?? null,
      cancelledAt: stay.cancelledAt,
      cancellationReason: stay.cancellationReason,
      createdAt: stay.createdAt,
      updatedAt: stay.updatedAt,
      property: {
        id: stay.property.id,
        title: stay.property.title,
        city: stay.property.city,
        neighbourhood: stay.property.neighbourhood,
        status: stay.property.status,
        image: stay.property.photos?.[0]?.url ?? null,
      },
      client: person(stay.client),
      owner: person(stay.owner),
    };
  }

  /** `seesAddress`: a morada só sai a quem tem direito a ela. */
  static toDetails(
    stay: StayDetailsEntity,
    viewer: { seesAddress: boolean; seesOwnerPhone?: boolean },
  ) {
    const item = this.toListItem(stay);

    return {
      ...item,
      ownerPhone: viewer.seesOwnerPhone ? (stay.owner.phone ?? null) : null,
      emergencies: (stay.emergencies ?? []).map((e) => ({
        id: e.id,
        kind: e.kind,
        note: e.note,
        createdAt: e.createdAt,
        resolvedAt: e.resolvedAt,
      })),
      property: {
        ...item.property,
        address: viewer.seesAddress ? (stay.property.address ?? null) : null,
      },
      payment: stay.payment
        ? {
            id: stay.payment.id,
            status: stay.payment.status,
            totalCharged: Number(stay.payment.totalCharged),
            depositStatus: stay.payment.depositStatus,
            mpesaReference: stay.payment.mpesaReference,
            receiptNumber: stay.payment.receiptNumber,
            heldAt: stay.payment.heldAt,
            releasedAt: stay.payment.releasedAt,
            declaredAt: stay.payment.declaredAt,
          }
        : null,
    };
  }
}
