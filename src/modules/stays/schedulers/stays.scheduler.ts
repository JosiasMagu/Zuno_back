import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';

import { runJobStep } from '../../../shared/scheduling/job-failures';
import { Job } from '../../../shared/scheduling/job.decorator';
import { StaysService } from '../services/stays.service';

/**
 * Relógio das estadias curtas:
 * - expiração: o pedido a que o dono não respondeu, e a estadia confirmada
 *   que não foi paga a tempo, deixam de ocupar as noites;
 * - auto-devolução: fechada a janela de reclamação sem o dono confirmar a
 *   saída nem reclamar, a estadia conclui e a caução volta ao cliente;
 * - lembrete da entrada, na véspera.
 *
 * O auto-release do pagamento ao dono corre no PaymentsService, com o dos
 * alugueres e dos serviços. Idempotente: as queries filtram pelo estado.
 */
@Injectable()
export class StaysScheduler {
  private readonly logger = new Logger(StaysScheduler.name);

  constructor(private readonly stays: StaysService) {}

  @Job(CronExpression.EVERY_10_MINUTES, 'stays-expire')
  async expire() {
    const expired = await this.stays.expireDue();
    if (expired > 0) {
      this.logger.log(`Expiração: ${expired} estadia(s).`);
    }
  }

  @Job(CronExpression.EVERY_HOUR, 'stays-lifecycle-deadlines')
  async lifecycle() {
    const returned = await runJobStep('stays-deposit-auto-return', () =>
      this.stays.autoReturnDepositsDue(),
    );
    if (returned) {
      this.logger.log(`Auto-devolução: ${returned} caução(ões) devolvida(s).`);
    }

    const reminded = await runJobStep('stays-check-in-reminders', () =>
      this.stays.remindCheckInsDue(),
    );
    if (reminded) {
      this.logger.log(`Lembretes de entrada: ${reminded}.`);
    }
  }
}
