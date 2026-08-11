import {
  Controller, Get, Post, Patch, Delete, Body, Param, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { CanManage } from '../../common/decorators/permissions.decorator';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @CanManage('users')
  @ApiOperation({ summary: 'Listar usuários da empresa' })
  async findAll(@CurrentCompanyId() companyId: string) {
    return this.usersService.findAll(companyId);
  }

  @Get(':id')
  @CanManage('users')
  @ApiOperation({ summary: 'Obter usuário por ID' })
  async findById(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.findById(id, companyId);
  }

  @Post()
  @CanManage('users')
  @CheckPlanLimit('users')
  @ApiOperation({ summary: 'Criar usuário' })
  async create(
    @Body() body: { email: string; name: string; password: string; role: string; phone?: string },
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.create({ ...body, companyId });
  }

  @Patch(':id')
  @CanManage('users')
  @ApiOperation({ summary: 'Atualizar usuário' })
  async update(
    @Param('id') id: string,
    @Body() body: { name?: string; role?: string; phone?: string; status?: string },
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.update(id, companyId, body);
  }

  @Delete(':id')
  @CanManage('users')
  @ApiOperation({ summary: 'Desativar usuário' })
  async delete(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.delete(id, companyId);
  }
}
