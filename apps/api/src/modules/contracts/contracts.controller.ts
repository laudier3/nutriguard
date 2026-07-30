import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { ContractsService } from './contracts.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Contracts')
@ApiBearerAuth()
@Controller('contracts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ContractsController {
  constructor(private readonly svc: ContractsService) {}

  @Get() @CanRead('contracts')
  async findAll(@CurrentCompanyId() cId: string, @Query() q: any) { return this.svc.findAll(cId, q); }

  @Get(':id') @CanRead('contracts')
  async findById(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.findById(id, cId); }

  @Post() @CanCreate('contracts')
  async create(@CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.create(cId, b); }

  @Patch(':id') @CanUpdate('contracts')
  async update(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.update(id, cId, b); }

  @Delete(':id') @CanUpdate('contracts')
  async delete(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.delete(id, cId); }

  @Post(':id/sign') @CanUpdate('contracts')
  async sign(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body('signerType') s: string, @Req() req: Request) {
    return this.svc.sign(id, cId, s as any, (req.headers['x-forwarded-for'] as string) || req.ip);
  }

  @Post(':id/renew') @CanCreate('contracts')
  async renew(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.renew(id, cId); }
}
