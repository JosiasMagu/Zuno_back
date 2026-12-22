import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PaymentsModule } from '../payments/payments.module';
import { VisitsController } from './controllers/visits.controller';
import { VisitsScheduler } from './schedulers/visits.scheduler';
import { VisitsService } from './services/visits.service';

@Module({
  imports: [AuthModule, PaymentsModule],
  controllers: [VisitsController],
  providers: [VisitsService, VisitsScheduler],
  exports: [VisitsService],
})
export class VisitsModule {}
