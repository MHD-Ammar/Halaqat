import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PushSubscription } from './entities/push-subscription.entity';
import { NotificationService } from './notification.service';

@Module({
  imports: [TypeOrmModule.forFeature([PushSubscription])],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationsModule {}
