import {
  Controller, Get, Post, Patch, Delete, Body, Param, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';

export interface UserPermissionsDto {
  allow?: string[];
  deny?: string[];
}

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @CanManage('users')
  @ApiOperation({ summary: 'Listar usuários da empresa (com permissões por usuário)' })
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

  // O limite de usuários é aplicado no service (não via @CheckPlanLimit):
  // com assinatura vigente NÃO há teto — cada usuário acima do incluído no
  // plano vira um assento cobrado automaticamente (R$ 20/mês), com rollback
  // se a cobrança falhar. Sem assinatura (Free), vale o limite do plano e o
  // 402 traz o CTA de upgrade.

  @Post()
  @CanManage('users')
  @ApiOperation({ summary: 'Criar usuário (admin define a senha inicial)' })
  async create(
    @Body() body: { email: string; name: string; password: string; role: string; phone?: string; permissions?: UserPermissionsDto },
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.create({ ...body, companyId });
  }

  @Post('invite')
  @CanManage('users')
  @ApiOperation({ summary: 'Convidar usuário por email (link único para definir a senha)' })
  @ApiResponse({ status: 201, description: 'Convite enviado' })
  @ApiResponse({ status: 409, description: 'Email já cadastrado' })
  @ApiResponse({ status: 402, description: 'Limite de usuários — compre um assento extra' })
  async invite(
    @Body() body: { email: string; role: string; permissions?: UserPermissionsDto },
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.usersService.invite({ ...body, companyId, invitedById: user.sub });
  }

  @Post('claim-invite')
  @Public()
  @ApiOperation({ summary: 'Aceitar convite (define nome e senha)' })
  async claimInvite(
    @Body() body: { token: string; name: string; password: string },
  ) {
    return this.usersService.claimInvite(body.token, body.name, body.password);
  }

  @Patch(':id')
  @CanManage('users')
  @ApiOperation({ summary: 'Atualizar usuário (dados, cargo, status e permissões)' })
  async update(
    @Param('id') id: string,
    @Body() body: { name?: string; role?: string; phone?: string; status?: string; permissions?: UserPermissionsDto },
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.update(id, companyId, body);
  }

  @Delete(':id')
  @CanManage('users')
  @ApiOperation({ summary: 'Desativar usuário (libera o assento)' })
  async delete(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.usersService.delete(id, companyId);
  }
}
