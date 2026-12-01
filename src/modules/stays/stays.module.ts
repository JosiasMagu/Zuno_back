import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PaymentsModule } from '../payments/payments.module';
import { StaysController } from './controllers/stays.controller';
import { StaysScheduler } from './schedulers/stays.scheduler';
import { StaysService } from './services/stays.service';

@Module({
  imports: [AuthModule, PaymentsModule],
  controllers: [StaysController],
  providers: [StaysService, StaysScheduler],
  exports: [StaysService],
})
export class StaysModule {}
