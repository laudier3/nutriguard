import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';

// 'YYYY-MM-DDTHH:mm' ou 'YYYY-MM-DD' chegam no fuso LOCAL do usuário.
// NÃO usar new Date(iso) nem .toISOString(): interpretariam como UTC e
// deslocariam o horário em ~3h para o Brasil.
function parseLocalDateTime(value: string): Date {
  const [datePart, timePart] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour = 0, minute = 0] = (timePart || '').split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaClient) {}

  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }

  private include = {
    inspection: { select: { id: true, title: true, status: true } },
  };

  // Eventos que tocam o intervalo [from, to] (datas locais 'YYYY-MM-DD')
  async findRange(companyId: string, from: string, to: string) {
    const rangeFrom = parseLocalDateTime(from);
    const rangeTo = parseLocalDateTime(to);

    return this.prisma.event.findMany({
      where: {
        ...this.cw(companyId),
        OR: [
          // Evento com hora: sobrepõe o intervalo
          {
            allDay: false,
            startAt: { lt: rangeTo },
            OR: [
              { endAt: null, startAt: { gte: rangeFrom } },
              { endAt: { gte: rangeFrom } },
            ],
          },
          // Evento de dia inteiro: a data cai dentro do intervalo
          {
            allDay: true,
            startAt: { gte: rangeFrom, lt: rangeTo },
          },
        ],
      },
      include: this.include,
      orderBy: { startAt: 'asc' },
    });
  }

  async findById(id: string, companyId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id, ...this.cw(companyId) },
      include: this.include,
    });
    if (!event) throw new NotFoundException('Evento não encontrado');
    return event;
  }

  async create(companyId: string, data: CreateEventDto) {
    // Inspeção vinculada precisa pertencer à empresa
    if (data.inspectionId) {
      const inspection = await this.prisma.inspection.findFirst({
        where: { id: data.inspectionId, ...this.cw(companyId) },
        select: { id: true },
      });
      if (!inspection) throw new NotFoundException('Inspeção não encontrada');
    }

    return this.prisma.event.create({
      data: {
        companyId,
        title: data.title,
        description: data.description,
        type: data.type,
        startAt: parseLocalDateTime(data.startAt),
        endAt: data.endAt ? parseLocalDateTime(data.endAt) : null,
        location: data.location,
        allDay: data.allDay ?? false,
        inspectionId: data.inspectionId || null,
      },
      include: this.include,
    });
  }

  async update(id: string, companyId: string, data: UpdateEventDto) {
    await this.findById(id, companyId);

    if (data.inspectionId) {
      const inspection = await this.prisma.inspection.findFirst({
        where: { id: data.inspectionId, ...this.cw(companyId) },
        select: { id: true },
      });
      if (!inspection) throw new NotFoundException('Inspeção não encontrada');
    }

    return this.prisma.event.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description,
        type: data.type,
        startAt: data.startAt ? parseLocalDateTime(data.startAt) : undefined,
        endAt: data.endAt !== undefined ? (data.endAt ? parseLocalDateTime(data.endAt) : null) : undefined,
        location: data.location,
        allDay: data.allDay,
        inspectionId: data.inspectionId,
      },
      include: this.include,
    });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.event.delete({ where: { id } });
    return { success: true };
  }
}
