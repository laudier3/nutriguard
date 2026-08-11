import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SuppliersService } from './suppliers.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Suppliers')
@ApiBearerAuth()
@Controller('suppliers')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SuppliersController {
  constructor(private readonly svc: SuppliersService) {}

  @Get() @CanRead('suppliers')
  async findAll(@CurrentCompanyId() cId: string, @Query() q: any) { return this.svc.findAll(cId, q); }

  // Must be BEFORE :id to avoid route conflict
  @Get('cnpj-lookup/:cnpj') @CanCreate('suppliers')
  @ApiOperation({ summary: 'Consultar CNPJ na Brasil API' })
  async cnpjLookup(@Param('cnpj') cnpj: string) { return this.svc.lookupCnpj(cnpj); }

  @Get(':id') @CanRead('suppliers')
  async findById(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.findById(id, cId); }

  @Post() @CanCreate('suppliers')
  async create(@CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.create(cId, b); }

  @Patch(':id') @CanUpdate('suppliers')
  async update(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.update(id, cId, b); }

  @Delete(':id') @CanUpdate('suppliers')
  async delete(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.delete(id, cId); }

  @Post(':id/certificates') @CanUpdate('suppliers')
  async addCertificate(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.addCertificate(id, cId, b); }

  @Post(':id/evaluations') @CanUpdate('suppliers')
  async addEvaluation(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.addEvaluation(id, cId, b); }
}
