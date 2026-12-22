import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { ChatModule } from '../chat/chat.module';
import { PaymentsModule } from '../payments/payments.module';
import { StaysController } from './controllers/stays.controller';
import { StaysScheduler } from './schedulers/stays.scheduler';
import { StayEmergenciesService } from './services/stay-emergencies.service';
import { StaysService } from './services/stays.service';

@Module({
  imports: [AuthModule, PaymentsModule, ChatModule],
  controllers: [StaysController],
  providers: [StaysService, StayEmergenciesService, StaysScheduler],
  exports: [StaysService],
})
export class StaysModule {}
