import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';

import { Job } from '../../../shared/scheduling/job.decorator';
import {
  PURGE_UPLOADS_JOB,
  VerificationsService,
} from '../services/verifications.service';

@Injectable()
export class VerificationsScheduler {
  private readonly logger = new Logger(VerificationsScheduler.name);

  constructor(private readonly verifications: VerificationsService) {}

  /**
   * Apaga as fotos de identidade que alguém carregou e não chegou a
   * submeter, para a plataforma não guardar documentos que ninguém entregou.
   */
  @Job(CronExpression.EVERY_HOUR, PURGE_UPLOADS_JOB)
  async purgeAbandonedUploads() {
    const purged = await this.verifications.purgeAbandonedUploads();
    if (purged > 0) {
      this.logger.log(`Limpeza: ${purged} foto(s) de identidade por submeter.`);
    }
  }
}
