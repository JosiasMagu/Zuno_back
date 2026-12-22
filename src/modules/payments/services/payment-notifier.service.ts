import { Injectable, Logger } from '@nestjs/common';
import { PayoutKind, UserRole } from '@prisma/client';

import { PrismaService } from '../../../shared/db/prisma.service';
import { PushService } from '../../../shared/push/push.service';
import { describeError } from '../../../shared/scheduling/process-due';

interface Notice {
  pushToken: string | null;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

const PAYMENT_PARTIES_SELECT = {
  bookingId: true,
  serviceBookingId: true,
  stayId: true,
  visitId: true,
  client: { select: { pushToken: true } },
  owner: { select: { pushToken: true } },
  booking: { select: { equipment: { select: { title: true } } } },
  serviceBooking: { select: { service: { select: { title: true } } } },
  stay: { select: { property: { select: { title: true } } } },
  visit: { select: { property: { select: { title: true } } } },
} as const;

/** De que é o pagamento: muda o que se diz ao dono quando o dinheiro entra. */
type PaymentSubject = 'equipment' | 'service' | 'stay' | 'visit';

/** O que o provider pode fazer quando o dinheiro entra, e o que não deve fazer se a entrada for anulada. */
const GO_AHEAD: Record<PaymentSubject, { now: string; wait: string }> = {
  equipment: {
    now: 'Já podes entregar o equipamento.',
    wait: 'Não entregues o equipamento até o pagamento ser confirmado.',
  },
  service: {
    now: 'Já podes começar o serviço.',
    wait: 'Não comeces o serviço até o pagamento ser confirmado.',
  },
  stay: {
    now: 'A estadia está garantida: prepara a casa para a entrada.',
    wait: 'Não entregues as chaves até o pagamento ser confirmado.',
  },
  visit: {
    now: 'Confirme ou recuse a visita na app.',
    wait: 'A visita ainda não está paga: não a confirme por agora.',
  },
};

/** O que o destinatário lê, conforme o tipo do payout. */
const PAYOUT_SUBJECT: Record<PayoutKind, string> = {
  [PayoutKind.PROVIDER_PAYOUT]: 'o pagamento',
  [PayoutKind.CLIENT_REFUND]: 'o reembolso',
  [PayoutKind.DEPOSIT_RETURN]: 'o depósito',
  [PayoutKind.DEPOSIT_CLAIM]: 'o valor do depósito',
};

const mzn = (value: unknown) =>
  `${Number(value).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MZN`;

/**
 * Avisos push dos pagamentos. Sai um aviso sempre que o dinheiro de alguém
 * se move: entra, é libertado, é enviado, falha, ou vai ser libertado
 * sozinho. Um aviso que falha nunca desfaz o que já foi feito, e o erro fica
 * só no log.
 */
@Injectable()
export class PaymentNotifier {
  private readonly logger = new Logger(PaymentNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  /**
   * O pagamento entrou no escrow. O cliente fica a saber que a reserva está
   * garantida, e o provider que já pode entregar o equipamento ou começar o
   * serviço.
   */
  held(paymentId: string): Promise<void> {
    return this.forPayment(paymentId, ({ title, subject, data, payment }) =>
      subject === 'visit'
        ? [
            {
              pushToken: payment.client.pushToken,
              title: 'Taxa de visita paga',
              body: `A taxa da visita a "${title}" foi paga. O dono vai confirmar o dia e a hora.`,
              data,
            },
            {
              pushToken: payment.owner.pushToken,
              title: '🏠 Pedido de visita',
              body: `Tem um pedido de visita pago para "${title}". ${GO_AHEAD.visit.now}`,
              data,
            },
          ]
        : [
            {
              pushToken: payment.client.pushToken,
              title: 'Pagamento confirmado',
              body: `O teu pagamento de "${title}" foi confirmado e fica guardado até confirmares que correu tudo bem.`,
              data,
            },
            {
              pushToken: payment.owner.pushToken,
              title: 'Pagamento confirmado',
              body: `O pagamento de "${title}" foi confirmado. ${GO_AHEAD[subject].now}`,
              data,
            },
          ],
    );
  }

  /**
   * A confirmação do pagamento foi anulada. O provider tinha sido avisado de
   * que podia avançar, por isso tem de saber que afinal não pode.
   */
  holdVoided(paymentId: string): Promise<void> {
    return this.forPayment(paymentId, ({ title, subject, data, payment }) => [
      {
        pushToken: payment.client.pushToken,
        title: 'Pagamento por confirmar',
        body: `A confirmação do pagamento de "${title}" foi anulada. A reserva volta a estar por pagar.`,
        data,
      },
      {
        pushToken: payment.owner.pushToken,
        title: 'Pagamento por confirmar',
        body: `A confirmação do pagamento de "${title}" foi anulada. ${GO_AHEAD[subject].wait}`,
        data,
      },
    ]);
  }

  /**
   * O pagamento foi libertado ao provider. O envio para o M-Pesa dele ainda
   * está por fazer, por isso o aviso não diz que já recebeu.
   */
  released(paymentId: string, options: { automatic: boolean }): Promise<void> {
    return this.forPayment(paymentId, ({ title, data, payment }) => [
      {
        pushToken: payment.owner.pushToken,
        title: 'Pagamento libertado',
        body: `O pagamento de "${title}" foi libertado. O envio para o teu M-Pesa está a ser processado.`,
        data,
      },
      ...(options.automatic
        ? [
            {
              pushToken: payment.client.pushToken,
              title: 'Pagamento libertado',
              body: `O prazo para confirmares ou reportares um problema em "${title}" terminou, e o pagamento foi libertado ao dono.`,
              data,
            },
          ]
        : []),
    ]);
  }

  /** A cobrança no telemóvel não passou. O cliente pode tentar outra vez. */
  collectionFailed(paymentId: string, reason: string): Promise<void> {
    return this.forPayment(paymentId, ({ title, data, payment }) => [
      {
        pushToken: payment.client.pushToken,
        title: 'Pagamento não concluído',
        body: `O pagamento de "${title}" não foi concluído: ${reason} Podes tentar outra vez na reserva.`,
        data,
      },
    ]);
  }

  /**
   * A libertação automática aproxima-se. É este aviso que torna o prazo
   * justo: o cliente sabe até quando pode reportar um problema.
   */
  autoReleaseReminder(paymentId: string, releaseAt: Date): Promise<void> {
    const when = releaseAt.toLocaleString('pt-PT', {
      timeZone: 'Africa/Maputo',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    return this.forPayment(paymentId, ({ title, data, payment }) => [
      {
        pushToken: payment.client.pushToken,
        title: 'Confirma ou reporta um problema',
        body: `Se não confirmares a recepção nem reportares um problema em "${title}" até ${when}, o pagamento é libertado ao dono.`,
        data,
      },
    ]);
  }

  /**
   * O cliente diz que enviou o dinheiro para o M-Pesa da Zuno. Os admins
   * ficam a saber que há um pagamento para procurar no extracto. Sai também
   * quando o cliente corrige o código.
   */
  async declared(paymentId: string): Promise<void> {
    try {
      const [payment, admins] = await Promise.all([
        this.prisma.payment.findUnique({
          where: { id: paymentId },
          select: { totalCharged: true, declaredReference: true },
        }),
        this.prisma.user.findMany({
          where: {
            role: UserRole.ADMIN,
            isActive: true,
            pushToken: { not: null },
          },
          select: { pushToken: true },
        }),
      ]);
      if (!payment) return;

      await this.sendAll(
        admins.map(({ pushToken }) => ({
          pushToken,
          title: '💰 Pagamento por confirmar',
          body: `Um cliente diz que enviou ${mzn(payment.totalCharged)} para o M-Pesa da Zuno (código ${payment.declaredReference ?? '—'}). Confirme no extracto.`,
          data: { type: 'payment-declared', paymentId },
        })),
      );
    } catch (error) {
      this.logger.warn(
        `Aviso do pagamento declarado ${paymentId} falhou: ${describeError(error)}`,
      );
    }
  }

  /** O dinheiro saiu para o M-Pesa do destinatário. */
  payoutExecuted(payoutId: string): Promise<void> {
    return this.forPayout(payoutId, (payout) => ({
      pushToken: payout.recipient.pushToken,
      title: 'Dinheiro enviado',
      body: `Enviámos ${PAYOUT_SUBJECT[payout.kind]} de ${mzn(payout.amount)} para o teu M-Pesa${payout.mpesaReference ? ` (referência ${payout.mpesaReference})` : ''}.`,
      data: { type: 'payout', payoutId },
    }));
  }

  /** O envio falhou. Normalmente é o número de recebimento. */
  payoutFailed(payoutId: string): Promise<void> {
    return this.forPayout(payoutId, (payout) => ({
      pushToken: payout.recipient.pushToken,
      title: 'Não conseguimos enviar o teu dinheiro',
      body: `O envio de ${PAYOUT_SUBJECT[payout.kind]} de ${mzn(payout.amount)} falhou. Confirma o teu número de recebimento M-Pesa no perfil.`,
      data: { type: 'payout', payoutId },
    }));
  }

  private async forPayment(
    paymentId: string,
    compose: (context: {
      title: string;
      subject: PaymentSubject;
      data: Record<string, unknown>;
      payment: {
        client: { pushToken: string | null };
        owner: { pushToken: string | null };
      };
    }) => Notice[],
  ): Promise<void> {
    try {
      const payment = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        select: PAYMENT_PARTIES_SELECT,
      });
      if (!payment) return;

      const subject: PaymentSubject = payment.visitId
        ? 'visit'
        : payment.serviceBookingId
          ? 'service'
          : payment.stayId
            ? 'stay'
            : 'equipment';
      const title =
        payment.booking?.equipment.title ??
        payment.serviceBooking?.service.title ??
        payment.stay?.property.title ??
        payment.visit?.property.title ??
        '';
      const data =
        subject === 'visit'
          ? { type: 'visit', visitId: payment.visitId }
          : subject === 'service'
            ? {
                type: 'serviceBooking',
                serviceBookingId: payment.serviceBookingId,
              }
            : subject === 'stay'
              ? { type: 'stay', stayId: payment.stayId }
              : { type: 'booking', bookingId: payment.bookingId };

      await this.sendAll(compose({ title, subject, data, payment }));
    } catch (error) {
      this.logger.warn(
        `Aviso do pagamento ${paymentId} falhou: ${describeError(error)}`,
      );
    }
  }

  private async forPayout(
    payoutId: string,
    compose: (payout: {
      kind: PayoutKind;
      amount: unknown;
      mpesaReference: string | null;
      recipient: { pushToken: string | null };
    }) => Notice,
  ): Promise<void> {
    try {
      const payout = await this.prisma.payout.findUnique({
        where: { id: payoutId },
        select: {
          kind: true,
          amount: true,
          mpesaReference: true,
          recipient: { select: { pushToken: true } },
        },
      });
      if (!payout) return;

      await this.sendAll([compose(payout)]);
    } catch (error) {
      this.logger.warn(
        `Aviso do payout ${payoutId} falhou: ${describeError(error)}`,
      );
    }
  }

  private async sendAll(notices: Notice[]): Promise<void> {
    await Promise.all(
      notices.flatMap((notice) =>
        notice.pushToken
          ? [
              this.push.send({
                to: notice.pushToken,
                title: notice.title,
                body: notice.body,
                data: notice.data,
              }),
            ]
          : [],
      ),
    );
  }
}
