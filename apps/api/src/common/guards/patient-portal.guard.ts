import {
  Injectable, CanActivate, ExecutionContext, ForbiddenException, NotFoundException,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Guard do portal do paciente: exige role CLIENT e resolve o paciente
 * vinculado ao usuário (portalUserId = sub do JWT). A resolução é feita
 * por vínculo direto — nunca por IDs vindos do cliente (IDOR-safe).
 * Anexa o paciente em request.patient.
 */
@Injectable()
export class PatientPortalGuard implements CanActivate {
  constructor(private readonly prisma: PrismaClient) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) return false;
    if (user.role !== 'CLIENT') {
      throw new ForbiddenException('Acesso exclusivo do portal do paciente');
    }

    const patient = await this.prisma.patient.findFirst({
      where: { portalUserId: user.sub, isActive: true },
    });
    if (!patient) {
      throw new NotFoundException('Vínculo de paciente não encontrado');
    }

    request.patient = patient;
    return true;
  }
}
