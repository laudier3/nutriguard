import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { FinancialService } from './financial.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Financial')
@ApiBearerAuth()
@Controller('financial')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FinancialController {
  constructor(private readonly svc: FinancialService) {}

  @Get('cash-flow') @CanRead('financial')
  async cashFlow(@CurrentCompanyId() cId: string, @Query('year') y?: number, @Query('month') m?: number) {
    return this.svc.getCashFlow(cId, y || new Date().getFullYear(), m || (new Date().getMonth() + 1));
  }

  @Get('categories') @CanRead('financial')
  async categories(@CurrentCompanyId() cId: string) { return this.svc.getCategories(cId); }

  @Get() @CanRead('financial')
  async findAll(@CurrentCompanyId() cId: string, @Query() q: any) { return this.svc.findAll(cId, q); }

  @Get(':id') @CanRead('financial')
  async findById(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.findById(id, cId); }

  @Post() @CanCreate('financial')
  async create(@CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.create(cId, b); }

  @Patch(':id') @CanUpdate('financial')
  async update(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.update(id, cId, b); }

  @Delete(':id') @CanUpdate('financial')
  async delete(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.delete(id, cId); }
}
