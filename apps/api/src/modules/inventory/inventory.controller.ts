import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Inventory')
@ApiBearerAuth()
@Controller('inventory')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InventoryController {
  constructor(private readonly svc: InventoryService) {}

  @Get('alerts') @CanRead('inventory')
  async getAlerts(@CurrentCompanyId() cId: string) { return this.svc.getAlerts(cId); }

  @Get() @CanRead('inventory')
  async findAll(@CurrentCompanyId() cId: string, @Query() q: any) { return this.svc.findAll(cId, q); }

  @Get(':id') @CanRead('inventory')
  async findById(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.findById(id, cId); }

  @Post() @CanCreate('inventory')
  async create(@CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.create(cId, b); }

  @Patch(':id') @CanUpdate('inventory')
  async update(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.update(id, cId, b); }

  @Delete(':id') @CanUpdate('inventory')
  async delete(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.delete(id, cId); }

  @Post(':id/movements') @CanUpdate('inventory')
  async addMovement(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.addMovement(id, cId, b); }
}
