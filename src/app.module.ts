import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

import { AuthModule } from './modules/auth/auth.module';
import { PushModule } from './shared/push/push.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ChatModule } from './modules/chat/chat.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { EquipmentModule } from './modules/equipment/equipment.module';
import { HealthModule } from './modules/health/health.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PropertiesModule } from './modules/properties/properties.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { ServicesModule } from './modules/services/services.module';
import { StaysModule } from './modules/stays/stays.module';
import { VisitsModule } from './modules/visits/visits.module';
import { UsersModule } from './modules/users/users.module';
import { VerificationsModule } from './modules/verifications/verifications.module';
import { AuditModule } from './shared/audit/audit.module';
import { validateEnv } from './shared/config/env.validation';
import { DatabaseModule } from './shared/db/database.module';
import { IdempotencyModule } from './common/idempotency/idempotency.module';
import { LoggerModule } from './shared/logger/logger.module';
import { MetricsModule } from './shared/metrics/metrics.module';
import { NotificationsModule } from './shared/notifications/notifications.module';
import { RealtimeModule } from './shared/realtime/live-connections';
import { SentryModule } from './shared/sentry/sentry.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    LoggerModule,
    SentryModule,
    MetricsModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        name: 'global',
        ttl: 60_000,
        limit: 100,
      },
    ]),
    DatabaseModule,
    RealtimeModule,
    AuditModule,
    IdempotencyModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    EquipmentModule,
    ServicesModule,
    PropertiesModule,
    StaysModule,
    VisitsModule,
    BookingsModule,
    PaymentsModule,
    DisputesModule,
    ReviewsModule,
    ChatModule,
    PushModule,
    VerificationsModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass:
        process.env.NODE_ENV === 'test'
          ? class NoopThrottlerGuard {
              canActivate() {
                return true;
              }
            }
          : ThrottlerGuard,
    },
  ],
})
export class AppModule {}
