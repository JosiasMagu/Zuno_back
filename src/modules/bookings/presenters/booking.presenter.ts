type BookingBaseEntity = {
  id: string;
  clientId: string;
  ownerId: string;
  equipmentId: string;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  rentalAmount: unknown;
  depositAmount: unknown;
  platformFee: unknown;
  discountAmount: unknown;
  totalAmount: unknown;
  status: string;
  deliveryAddress: string | null;
  clientNote: string | null;
  confirmedAt: Date | null;
  deliveryConfirmedAt: Date | null;
  returnConfirmedAt: Date | null;
  /** Até quando a reserva pode ser paga. Null depois de o pagamento entrar. */
  expiresAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type BookingListEntity = BookingBaseEntity & {
  /** Only in the client's own list: whether they already sent the M-Pesa code. */
  payment?: { declaredAt: Date | null } | null;
  equipment: {
    id: string;
    title: string;
    location: string;
    status: string;
  };
  client?: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  owner?: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
};

type BookingDetailsEntity = BookingBaseEntity & {
  equipment: {
    id: string;
    title: string;
    description?: string | null;
    location: string;
    status: string;
    pricePerDay?: unknown;
    depositAmount?: unknown;
  };
  client: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  owner: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  payment?: {
    id: string;
    status: string;
    totalCharged: unknown;
    depositStatus?: string;
    mpesaReference: string | null;
    receiptNumber: string;
    heldAt: Date | null;
    releasedAt: Date | null;
    /** When the client said they paid by M-Pesa, before Zuno confirmed it. */
    declaredAt?: Date | null;
  } | null;
};

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

export class BookingPresenter {
  static toListItem(booking: BookingListEntity) {
    const ownerPayload = booking.owner
      ? {
          id: booking.owner.id,
          name: booking.owner.name,
          avatarUrl: booking.owner.avatarUrl,
        }
      : undefined;

    return {
      id: booking.id,
      startDate: booking.startDate,
      endDate: booking.endDate,
      totalDays: booking.totalDays,
      rentalAmount: Number(booking.rentalAmount),
      depositAmount: Number(booking.depositAmount),
      platformFee: Number(booking.platformFee),
      discountAmount: Number(booking.discountAmount),
      totalAmount: Number(booking.totalAmount),
      status: booking.status,
      deliveryAddress: booking.deliveryAddress,
      clientNote: booking.clientNote,
      confirmedAt: booking.confirmedAt,
      deliveryConfirmedAt: booking.deliveryConfirmedAt,
      returnConfirmedAt: booking.returnConfirmedAt,
      expiresAt: booking.expiresAt,
      cancelledAt: booking.cancelledAt,
      cancellationReason: booking.cancellationReason,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
      equipment: {
        id: booking.equipment.id,
        title: booking.equipment.title,
        location: booking.equipment.location,
        status: booking.equipment.status,
      },
      client: booking.client
        ? {
            id: booking.client.id,
            name: booking.client.name,
            avatarUrl: booking.client.avatarUrl,
          }
        : undefined,
      owner: ownerPayload,
      ownerId: booking.ownerId,
      paymentDeclaredAt: booking.payment?.declaredAt ?? null,
    };
  }

  static toDetails(booking: BookingDetailsEntity) {
    const ownerPayload = {
      id: booking.owner.id,
      name: booking.owner.name,
      avatarUrl: booking.owner.avatarUrl,
    };

    return {
      id: booking.id,
      startDate: booking.startDate,
      endDate: booking.endDate,
      totalDays: booking.totalDays,
      rentalAmount: Number(booking.rentalAmount),
      depositAmount: Number(booking.depositAmount),
      platformFee: Number(booking.platformFee),
      discountAmount: Number(booking.discountAmount),
      totalAmount: Number(booking.totalAmount),
      status: booking.status,
      deliveryAddress: booking.deliveryAddress,
      clientNote: booking.clientNote,
      confirmedAt: booking.confirmedAt,
      deliveryConfirmedAt: booking.deliveryConfirmedAt,
      returnConfirmedAt: booking.returnConfirmedAt,
      expiresAt: booking.expiresAt,
      cancelledAt: booking.cancelledAt,
      cancellationReason: booking.cancellationReason,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
      equipment: {
        id: booking.equipment.id,
        title: booking.equipment.title,
        description: booking.equipment.description ?? null,
        location: booking.equipment.location,
        status: booking.equipment.status,
        pricePerDay: toNumber(booking.equipment.pricePerDay),
        depositAmount: toNumber(booking.equipment.depositAmount),
      },
      client: {
        id: booking.client.id,
        name: booking.client.name,
        avatarUrl: booking.client.avatarUrl,
      },
      owner: ownerPayload,
      ownerId: booking.ownerId,
      payment: booking.payment
        ? {
            id: booking.payment.id,
            status: booking.payment.status,
            totalCharged: Number(booking.payment.totalCharged),
            depositStatus: booking.payment.depositStatus,
            mpesaReference: booking.payment.mpesaReference,
            receiptNumber: booking.payment.receiptNumber,
            heldAt: booking.payment.heldAt,
            releasedAt: booking.payment.releasedAt,
            declaredAt: booking.payment.declaredAt ?? null,
          }
        : null,
    };
  }
}
