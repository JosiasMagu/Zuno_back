import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';

import { runJobStep } from '../../../shared/scheduling/job-failures';
import { Job } from '../../../shared/scheduling/job.decorator';
import { VisitsService } from '../services/visits.service';

/**
 * Relógio das visitas:
 * - expiração: a taxa não paga a tempo, e a visita paga que o dono não
 *   confirmou antes da hora (a taxa volta ao cliente);
 * - conclusão: fechada a janela para reportar uma falta, a visita confirmada
 *   conta como feita e a taxa fica para a Zuno.
 * Idempotente: as queries filtram pelo estado.
 */
@Injectable()
export class VisitsScheduler {
  private readonly logger = new Logger(VisitsScheduler.name);

  constructor(private readonly visits: VisitsService) {}

  @Job(CronExpression.EVERY_10_MINUTES, 'visits-lifecycle')
  async tick() {
    const expired = await runJobStep('visits-expire', () =>
      this.visits.expireDue(),
    );
    if (expired) this.logger.log(`Visitas expiradas: ${expired}.`);

    const completed = await runJobStep('visits-complete', () =>
      this.visits.completeDue(),
    );
    if (completed) this.logger.log(`Visitas concluídas: ${completed}.`);
  }
}
