import { Body, Controller, Get, Header, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminRole } from '../../domain/enums';
import { AdminAccessGuard } from '../admin-auth/admin-access.guard';
import { CsrfGuard } from '../admin-auth/csrf.guard';
import { AdminRoles } from '../admin-auth/roles.decorator';
import { AdminRolesGuard } from '../admin-auth/roles.guard';
import { CurrentAdmin } from '../admin-auth/current-admin.decorator';
import type { AuthenticatedAdmin } from '../admin-auth/auth.types';
import { getAuthRequestContext } from '../admin-auth/http-context';
import { SaveRepairShowcaseDto } from './repair-showcase.dto';
import { RepairShowcaseServiceManager, RepairShowcaseView } from './repair-showcase.service';

@Controller('repair/showcase-services')
export class RepairShowcaseController {
  constructor(private readonly services: RepairShowcaseServiceManager) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(): Promise<{ items: RepairShowcaseView[] }> {
    return this.services.list();
  }
}

@Controller('admin/repair/showcase-services')
@UseGuards(CsrfGuard, AdminAccessGuard, AdminRolesGuard)
@AdminRoles(AdminRole.Owner, AdminRole.Staff)
export class AdminRepairShowcaseController {
  constructor(private readonly services: RepairShowcaseServiceManager) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(): Promise<{ items: RepairShowcaseView[] }> {
    return this.services.list(true);
  }
  @Post()
  create(
    @Body() input: SaveRepairShowcaseDto,
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Req() request: Request,
  ): Promise<RepairShowcaseView> {
    return this.services.save(input, admin, getAuthRequestContext(request));
  }
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() input: SaveRepairShowcaseDto,
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Req() request: Request,
  ): Promise<RepairShowcaseView> {
    return this.services.save(input, admin, getAuthRequestContext(request), id);
  }
}
