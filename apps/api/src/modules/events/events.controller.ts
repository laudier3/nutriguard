import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EventsService } from './events.service';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Events')
@ApiBearerAuth()
@Controller('events')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EventsController {
  constructor(private readonly svc: EventsService) {}

  @Get()
  @CanRead('events')
  @ApiOperation({ summary: 'Eventos da agenda no intervalo [from, to]' })
  async findRange(
    @CurrentCompanyId() companyId: string,
    @Query() query: { from: string; to: string },
  ) {
    return this.svc.findRange(companyId, query.from, query.to);
  }

  @Get(':id')
  @CanRead('events')
  @ApiOperation({ summary: 'Obter evento' })
  async findById(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.svc.findById(id, companyId);
  }

  @Post()
  @CanCreate('events')
  @ApiOperation({ summary: 'Criar evento' })
  async create(@CurrentCompanyId() companyId: string, @Body() body: CreateEventDto) {
    return this.svc.create(companyId, body);
  }

  @Patch(':id')
  @CanUpdate('events')
  @ApiOperation({ summary: 'Atualizar evento' })
  async update(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: UpdateEventDto,
  ) {
    return this.svc.update(id, companyId, body);
  }

  @Delete(':id')
  @CanUpdate('events')
  @ApiOperation({ summary: 'Excluir evento' })
  async delete(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.svc.delete(id, companyId);
  }
}
