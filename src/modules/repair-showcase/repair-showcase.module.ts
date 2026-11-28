import { Module } from '@nestjs/common';
import { CorePersistenceModule } from '../../database/core-persistence.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import {
  AdminRepairShowcaseController,
  RepairShowcaseController,
} from './repair-showcase.controller';
import { RepairShowcaseServiceManager } from './repair-showcase.service';

@Module({
  imports: [CorePersistenceModule, AdminAuthModule],
  controllers: [RepairShowcaseController, AdminRepairShowcaseController],
  providers: [RepairShowcaseServiceManager],
})
export class RepairShowcaseModule {}
