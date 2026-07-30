import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { CrmService } from './crm.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('CRM')
@ApiBearerAuth()
@Controller('crm')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CrmController {
  constructor(private readonly svc: CrmService) {}

  @Get('funnel') @CanRead('crm')
  async funnel(@CurrentCompanyId() cId: string) { return this.svc.getFunnel(cId); }

  @Get('leads') @CanRead('crm')
  async findAll(@CurrentCompanyId() cId: string, @Query() q: any) { return this.svc.findAllLeads(cId, q); }

  @Get('leads/:id') @CanRead('crm')
  async findById(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.findLeadById(id, cId); }

  @Post('leads') @CanCreate('crm')
  async create(@CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.createLead(cId, b); }

  @Patch('leads/:id') @CanUpdate('crm')
  async update(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.updateLead(id, cId, b); }

  @Delete('leads/:id') @CanUpdate('crm')
  async delete(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.deleteLead(id, cId); }

  @Patch('leads/:id/stage') @CanUpdate('crm')
  async updateStage(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body('stage') s: string) { return this.svc.updateStage(id, cId, s); }

  @Post('leads/:id/activities') @CanUpdate('crm')
  async addActivity(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.addActivity(id, cId, b); }
}
