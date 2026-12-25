import {
  Injectable, Logger, NotFoundException, BadRequestException, ConflictException,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { hashToken } from '../../common/utils/token-hash.util';
import { PatientProgressNotificationsService } from './patient-progress-notifications.service';
import {
  CreatePatientDto, UpdatePatientDto, PortalAccessDto, PortalInviteDto,
  CreateMealPlanDto, UpdateMealPlanDto,
  CreateWaterGoalDto, UpdateWaterGoalDto, CreateWaterIntakeDto,
  CreateWeightDto, CreateEvolutionDto,
} from './dto/patient.dto';

/** Validade do convite de portal do paciente (dias). */
const PORTAL_INVITE_TTL_DAYS = 7;

/**
 * Área nutricional: pacientes, planos alimentares, metas de água e evolução.
 *
 * Privacidade (LGPD): toda consulta é escopada por companyId (IDOR), anotações
 * privadas do nutricionista nunca saem no portal e logs não carregam PII.
 * Exclusão é sempre soft (isActive = false), preservando o histórico.
 */
@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly progressNotifications: PatientProgressNotificationsService,
  ) {}

  // ===================================================================
  // PACIENTES (CRUD)
  // ===================================================================

  async create(companyId: string, dto: CreatePatientDto) {
    return this.prisma.patient.create({
      data: {
        companyId,
        name: dto.name.trim(),
        email: dto.email?.trim() || null,
        phone: dto.phone,
        whatsapp: dto.whatsapp,
        birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
        gender: dto.gender,
        heightCm: dto.heightCm,
        goalWeightKg: dto.goalWeightKg,
        notes: dto.notes,
      },
      select: this.patientSelect(),
    });
  }

  async findAll(companyId: string, query: { search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query?.page || 1);
    const limit = Math.min(50, Math.max(1, query?.limit || 20));
    const search = query?.search?.trim();

    const where: any = { companyId, isActive: true };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        select: this.patientSelect(),
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(companyId: string, id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, companyId, isActive: true },
      include: {
        _count: { select: { mealPlans: true } },
        weightEntries: { orderBy: { measuredAt: 'desc' }, take: 1 },
        waterGoals: {
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        portalUser: {
          select: { email: true, status: true, inviteExpiresAt: true, inviteToken: true },
        },
        portalAccessGrantedBy: { select: { name: true, email: true } },
      },
    });
    if (!patient) throw new NotFoundException('Paciente não encontrado');

    // Meta de água + consumo de hoje (sem expor mais do que o necessário)
    const goal = patient.waterGoals[0] ?? null;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayIntake = goal
      ? await this.prisma.waterIntake.aggregate({
          where: { patientId: id, consumedAt: { gte: todayStart } },
          _sum: { amountMl: true },
        })
      : null;

    const portalAccess = patient.portalUser
      ? {
          // E-mail REAL do acesso (pode ser diferente de patient.email)
          email: patient.portalUser.email,
          status: patient.portalUser.status,
          hasPendingInvite:
            patient.portalUser.status === 'PENDING_VERIFICATION' &&
            !!patient.portalUser.inviteToken,
          inviteExpiresAt: patient.portalUser.inviteExpiresAt,
          grantedBy: patient.portalAccessGrantedBy
            ? {
                name: patient.portalAccessGrantedBy.name,
                email: patient.portalAccessGrantedBy.email,
              }
            : null,
        }
      : null;

    return {
      ...patient,
      latestWeight: patient.weightEntries[0] ?? null,
      waterGoal: goal
        ? { ...goal, todayIntakeMl: todayIntake?._sum?.amountMl ?? 0 }
        : null,
      weightEntries: undefined,
      waterGoals: undefined,
      portalUser: undefined,
      portalAccessGrantedBy: undefined,
      hasPortalAccess: !!patient.portalUserId,
      portalAccess,
    };
  }

  async update(companyId: string, id: string, dto: UpdatePatientDto) {
    await this.getPatientOrFail(companyId, id);
    return this.prisma.patient.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        email: dto.email !== undefined ? dto.email?.trim() || null : undefined,
        phone: dto.phone,
        whatsapp: dto.whatsapp,
        birthDate: dto.birthDate ? new Date(dto.birthDate) : dto.birthDate === null ? null : undefined,
        gender: dto.gender,
        heightCm: dto.heightCm,
        goalWeightKg: dto.goalWeightKg,
        notes: dto.notes,
        isActive: dto.isActive,
      },
      select: this.patientSelect(),
    });
  }

  /** Soft delete — preserva histórico (LGPD) e bloqueia acesso ao portal. */
  async delete(companyId: string, id: string) {
    const patient = await this.getPatientOrFail(companyId, id);
    await this.prisma.patient.update({ where: { id }, data: { isActive: false } });
    if (patient.portalUserId) {
      await this.prisma.user
        .update({ where: { id: patient.portalUserId }, data: { status: 'INACTIVE' } })
        .catch(() => undefined);
    }
    this.logger.log(`Paciente desativado (empresa ${companyId})`);
    return { message: 'Paciente desativado com sucesso' };
  }

  // ===================================================================
  // ACESSO AO PORTAL (User role CLIENT — reutiliza a autenticação existente)
  // ===================================================================

  async grantPortalAccess(companyId: string, id: string, dto: PortalAccessDto, grantedById: string) {
    const patient = await this.getPatientOrFail(companyId, id);
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser && existingUser.id !== patient.portalUserId) {
      throw new ConflictException('Este email já está cadastrado na plataforma.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    if (patient.portalUserId) {
      // Re-concede acesso: reativa o usuário e atualiza credenciais
      await this.prisma.user.update({
        where: { id: patient.portalUserId },
        data: {
          email,
          passwordHash,
          status: 'ACTIVE',
          emailVerified: true,
          inviteToken: null,
          inviteExpiresAt: null,
        },
      });
    } else {
      const user = await this.prisma.user.create({
        data: {
          email,
          name: patient.name,
          role: 'CLIENT',
          companyId,
          status: 'ACTIVE',
          emailVerified: true,
          passwordHash,
        },
      });
      await this.prisma.patient.update({
        where: { id },
        data: { portalUserId: user.id, portalAccessGrantedById: grantedById },
      });
    }

    // Registra quem concedeu (recebe as notificações de progresso)
    await this.prisma.patient.update({
      where: { id },
      data: { portalAccessGrantedById: grantedById },
    });

    // Nunca envia senha por email — o paciente define a própria senha pelo
    // fluxo de recuperação (LGPD)
    try {
      await this.mail.sendPortalAccess({
        to: email,
        name: patient.name,
        email,
        portalUrl: `${this.config.get('appUrl')}/portal`,
      });
    } catch (err: any) {
      this.logger.warn(`Email de acesso ao portal não enviado: ${err?.message}`);
    }

    return { message: 'Acesso ao portal concedido', email };
  }

  /**
   * Convite do portal por e-mail: cria/reativa o usuário CLIENT SEM senha
   * inicial — o paciente cria a própria senha pelo link com token (validade
   * de PORTAL_INVITE_TTL_DAYS dias). Nunca usa o convite de equipe.
   */
  async invitePortalAccess(companyId: string, id: string, dto: PortalInviteDto, invitedById: string) {
    const patient = await this.getPatientOrFail(companyId, id);
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser && existingUser.id !== patient.portalUserId) {
      throw new ConflictException('Este email já está cadastrado na plataforma.');
    }

    const token = randomBytes(32).toString('hex');
    const inviteExpiresAt = new Date(Date.now() + PORTAL_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

    if (patient.portalUserId) {
      // Reenviar convite: só vale enquanto o acesso está pendente
      const portalUser = await this.prisma.user.findUnique({
        where: { id: patient.portalUserId },
      });
      if (portalUser && portalUser.status === 'ACTIVE') {
        throw new ConflictException(
          'O acesso deste paciente já está ativo — use "Conceder acesso" para alterar o e-mail ou a senha.',
        );
      }
      await this.prisma.user.update({
        where: { id: patient.portalUserId },
        data: {
          email,
          status: 'PENDING_VERIFICATION',
          emailVerified: false,
          inviteToken: hashToken(token),
          inviteExpiresAt,
          invitedById,
        },
      });
    } else {
      const user = await this.prisma.user.create({
        data: {
          email,
          name: patient.name,
          role: 'CLIENT',
          companyId,
          status: 'PENDING_VERIFICATION',
          emailVerified: false,
          inviteToken: hashToken(token),
          inviteExpiresAt,
          invitedById,
        },
      });
      await this.prisma.patient.update({
        where: { id },
        data: { portalUserId: user.id, portalAccessGrantedById: invitedById },
      });
    }

    const inviteLink = `${this.config.get('appUrl')}/aceitar-convite-portal?token=${token}`;
    try {
      await this.mail.sendPortalInvite({
        to: email,
        name: patient.name,
        email,
        inviteLink,
        validDays: PORTAL_INVITE_TTL_DAYS,
      });
    } catch (err: any) {
      this.logger.warn(`Email de convite do portal não enviado: ${err?.message}`);
    }

    return {
      message: 'Convite do portal enviado por email',
      email,
      expiresAt: inviteExpiresAt,
    };
  }

  /** Aceite do convite do portal: o paciente define a própria senha. */
  async claimPortalInvite(token: string, password: string) {
    const user = await this.prisma.user.findFirst({
      where: { inviteToken: hashToken(token), role: 'CLIENT' },
    });
    if (!user || user.status !== 'PENDING_VERIFICATION') {
      throw new BadRequestException('Convite inválido ou já utilizado.');
    }
    if (user.inviteExpiresAt && user.inviteExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException(
        'Este convite expirou. Peça à nutricionista para reenviar o convite pela ficha do paciente.',
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        status: 'ACTIVE',
        emailVerified: true,
        inviteToken: null,
        inviteExpiresAt: null,
      },
    });

    return { message: 'Conta ativada! Você já pode entrar no portal.', email: user.email };
  }

  async revokePortalAccess(companyId: string, id: string) {
    const patient = await this.getPatientOrFail(companyId, id);
    if (patient.portalUserId) {
      await this.prisma.user.update({
        where: { id: patient.portalUserId },
        data: { status: 'INACTIVE', inviteToken: null, inviteExpiresAt: null },
      });
    }
    return { message: 'Acesso ao portal revogado' };
  }

  // ===================================================================
  // PLANOS ALIMENTARES
  // ===================================================================

  async listMealPlans(companyId: string, patientId: string) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.mealPlan.findMany({
      where: { patientId },
      orderBy: { startDate: 'desc' },
      include: { _count: { select: { meals: true } } },
    });
  }

  async getMealPlan(companyId: string, mealPlanId: string) {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id: mealPlanId, patient: { companyId } },
      include: { meals: { include: { items: true }, orderBy: { title: 'asc' } } },
    });
    if (!plan) throw new NotFoundException('Plano alimentar não encontrado');
    return plan;
  }

  async createMealPlan(companyId: string, patientId: string, dto: CreateMealPlanDto) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.mealPlan.create({
      data: {
        patientId,
        name: dto.name.trim(),
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        dailyKcal: dto.dailyKcal,
        dailyProteinG: dto.dailyProteinG,
        dailyCarbsG: dto.dailyCarbsG,
        dailyFatG: dto.dailyFatG,
        notes: dto.notes,
        meals: dto.meals?.length
          ? { create: dto.meals.map((meal) => this.mealCreateData(meal)) }
          : undefined,
      },
      include: { meals: { include: { items: true } } },
    });
  }

  async updateMealPlan(companyId: string, mealPlanId: string, dto: UpdateMealPlanDto) {
    const plan = await this.getMealPlan(companyId, mealPlanId);

    // Substituição completa das refeições (upsert simples e previsível)
    if (dto.meals) {
      await this.prisma.meal.deleteMany({ where: { mealPlanId: plan.id } });
    }

    return this.prisma.mealPlan.update({
      where: { id: plan.id },
      data: {
        name: dto.name?.trim(),
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : dto.endDate === null ? null : undefined,
        dailyKcal: dto.dailyKcal,
        dailyProteinG: dto.dailyProteinG,
        dailyCarbsG: dto.dailyCarbsG,
        dailyFatG: dto.dailyFatG,
        notes: dto.notes,
        isActive: dto.isActive,
        meals: dto.meals?.length
          ? { create: dto.meals.map((meal) => this.mealCreateData(meal)) }
          : undefined,
      },
      include: { meals: { include: { items: true } } },
    });
  }

  async deleteMealPlan(companyId: string, mealPlanId: string) {
    await this.getMealPlan(companyId, mealPlanId);
    await this.prisma.mealPlan.delete({ where: { id: mealPlanId } });
    return { message: 'Plano alimentar excluído' };
  }

  // ===================================================================
  // ÁGUA (meta + consumo)
  // ===================================================================

  async listWaterGoals(companyId: string, patientId: string) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.waterGoal.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createWaterGoal(companyId: string, patientId: string, dto: CreateWaterGoalDto) {
    await this.getPatientOrFail(companyId, patientId);
    // Apenas uma meta ativa por paciente — desativa as anteriores
    await this.prisma.waterGoal.updateMany({
      where: { patientId, isActive: true },
      data: { isActive: false },
    });
    return this.prisma.waterGoal.create({
      data: {
        patientId,
        dailyTargetMl: dto.dailyTargetMl,
        reminderTimes: dto.reminderTimes ?? [],
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
      },
    });
  }

  async updateWaterGoal(companyId: string, goalId: string, dto: UpdateWaterGoalDto) {
    const goal = await this.prisma.waterGoal.findFirst({
      where: { id: goalId, patient: { companyId } },
    });
    if (!goal) throw new NotFoundException('Meta de água não encontrada');
    return this.prisma.waterGoal.update({
      where: { id: goalId },
      data: {
        dailyTargetMl: dto.dailyTargetMl,
        reminderTimes: dto.reminderTimes,
        isActive: dto.isActive,
      },
    });
  }

  async deleteWaterGoal(companyId: string, goalId: string) {
    const goal = await this.prisma.waterGoal.findFirst({
      where: { id: goalId, patient: { companyId } },
    });
    if (!goal) throw new NotFoundException('Meta de água não encontrada');
    await this.prisma.waterGoal.delete({ where: { id: goalId } });
    return { message: 'Meta de água excluída' };
  }

  async listWaterIntakes(companyId: string, patientId: string, date?: string) {
    await this.getPatientOrFail(companyId, patientId);
    const where: any = { patientId };
    if (date) {
      const start = new Date(`${date}T00:00:00`);
      const end = new Date(start.getTime() + 86400000);
      where.consumedAt = { gte: start, lt: end };
    }
    return this.prisma.waterIntake.findMany({
      where,
      orderBy: { consumedAt: 'desc' },
      take: 200,
    });
  }

  async createWaterIntake(companyId: string, patientId: string, dto: CreateWaterIntakeDto) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.waterIntake.create({
      data: {
        patientId,
        amountMl: dto.amountMl,
        consumedAt: dto.consumedAt ? new Date(dto.consumedAt) : new Date(),
      },
    });
  }

  // ===================================================================
  // PESO E EVOLUÇÃO
  // ===================================================================

  async listWeights(companyId: string, patientId: string) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.weightEntry.findMany({
      where: { patientId },
      orderBy: { measuredAt: 'desc' },
      take: 200,
    });
  }

  async createWeight(companyId: string, patientId: string, dto: CreateWeightDto) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.weightEntry.create({
      data: {
        patientId,
        weightKg: dto.weightKg,
        measuredAt: dto.measuredAt ? new Date(dto.measuredAt) : new Date(),
        notes: dto.notes,
      },
    });
  }

  async deleteWeight(companyId: string, weightId: string) {
    const entry = await this.prisma.weightEntry.findFirst({
      where: { id: weightId, patient: { companyId } },
    });
    if (!entry) throw new NotFoundException('Registro de peso não encontrado');
    await this.prisma.weightEntry.delete({ where: { id: weightId } });
    return { message: 'Registro de peso excluído' };
  }

  async listEvolution(companyId: string, patientId: string) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.evolutionEntry.findMany({
      where: { patientId },
      orderBy: { recordedAt: 'desc' },
      take: 200,
    });
  }

  async createEvolution(companyId: string, patientId: string, dto: CreateEvolutionDto) {
    await this.getPatientOrFail(companyId, patientId);
    return this.prisma.evolutionEntry.create({
      data: {
        patientId,
        type: dto.type ?? 'note',
        title: dto.title,
        content: dto.content.trim(),
        recordedAt: dto.recordedAt ? new Date(dto.recordedAt) : new Date(),
      },
    });
  }

  async deleteEvolution(companyId: string, entryId: string) {
    const entry = await this.prisma.evolutionEntry.findFirst({
      where: { id: entryId, patient: { companyId } },
    });
    if (!entry) throw new NotFoundException('Registro de evolução não encontrado');
    await this.prisma.evolutionEntry.delete({ where: { id: entryId } });
    return { message: 'Registro de evolução excluído' };
  }

  // ===================================================================
  // PORTAL DO PACIENTE (role CLIENT — somente dados do próprio paciente)
  // ===================================================================

  /** Resolve o paciente a partir do usuário do portal (IDOR-safe). */
  async getPortalPatient(userId: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { portalUserId: userId, isActive: true },
    });
    if (!patient) throw new NotFoundException('Vínculo de paciente não encontrado');
    return patient;
  }

  async getPortalDashboard(userId: string) {
    const patient = await this.getPortalPatient(userId);
    const [plan, goal, weights] = await Promise.all([
      this.prisma.mealPlan.findFirst({
        where: { patientId: patient.id, isActive: true },
        include: { meals: { include: { items: true }, orderBy: { title: 'asc' } } },
        orderBy: { startDate: 'desc' },
      }),
      this.prisma.waterGoal.findFirst({
        where: { patientId: patient.id, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.weightEntry.findMany({
        where: { patientId: patient.id },
        orderBy: { measuredAt: 'desc' },
        take: 30,
      }),
    ]);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayIntake = await this.prisma.waterIntake.aggregate({
      where: { patientId: patient.id, consumedAt: { gte: todayStart } },
      _sum: { amountMl: true },
    });

    return {
      profile: {
        name: patient.name,
        email: patient.email,
        birthDate: patient.birthDate,
        gender: patient.gender,
        heightCm: patient.heightCm,
        goalWeightKg: patient.goalWeightKg,
      },
      mealPlan: plan,
      water: {
        goal: goal
          ? {
              dailyTargetMl: goal.dailyTargetMl,
              reminderTimes: goal.reminderTimes,
            }
          : null,
        todayIntakeMl: todayIntake?._sum?.amountMl ?? 0,
      },
      weights,
    };
  }

  async portalListEvolution(userId: string) {
    const patient = await this.getPortalPatient(userId);
    return this.prisma.evolutionEntry.findMany({
      where: { patientId: patient.id },
      orderBy: { recordedAt: 'desc' },
      take: 200,
    });
  }

  async portalAddEvolution(userId: string, dto: CreateEvolutionDto) {
    const patient = await this.getPortalPatient(userId);
    // O paciente registra apenas notas; medidas/consultas são do nutricionista
    const entry = await this.prisma.evolutionEntry.create({
      data: {
        patientId: patient.id,
        type: 'note',
        title: dto.title,
        content: dto.content.trim(),
        recordedAt: new Date(),
      },
    });

    // Notificação interna sempre; push só complementa (nunca condiciona)
    await this.progressNotifications.notifyNote(patient, dto.content.trim());

    return entry;
  }

  async portalLogWater(userId: string, dto: CreateWaterIntakeDto) {
    const patient = await this.getPortalPatient(userId);
    const intake = await this.prisma.waterIntake.create({
      data: { patientId: patient.id, amountMl: dto.amountMl, consumedAt: new Date() },
    });

    // Agregada por dia: copos seguidos atualizam a mesma notificação
    await this.progressNotifications.notifyWater(patient);

    return intake;
  }

  async portalAddWeight(userId: string, dto: CreateWeightDto) {
    const patient = await this.getPortalPatient(userId);
    const entry = await this.prisma.weightEntry.create({
      data: {
        patientId: patient.id,
        weightKg: dto.weightKg,
        measuredAt: dto.measuredAt ? new Date(dto.measuredAt) : new Date(),
        notes: dto.notes,
      },
    });

    await this.progressNotifications.notifyWeight(patient, entry);

    return entry;
  }

  // ===================================================================
  // Helpers
  // ===================================================================

  private patientSelect() {
    return {
      id: true,
      name: true,
      email: true,
      phone: true,
      whatsapp: true,
      birthDate: true,
      gender: true,
      heightCm: true,
      goalWeightKg: true,
      notes: true,
      isActive: true,
      portalUserId: true,
      createdAt: true,
      updatedAt: true,
    };
  }

  private mealCreateData(meal: { title: string; timeHint?: string; notes?: string; items?: any[] }) {
    return {
      title: meal.title.trim(),
      timeHint: meal.timeHint,
      notes: meal.notes,
      items: meal.items?.length
        ? {
            create: meal.items.map((item) => ({
              description: item.description.trim(),
              quantity: item.quantity,
              kcal: item.kcal,
              proteinG: item.proteinG,
              carbsG: item.carbsG,
              fatG: item.fatG,
            })),
          }
        : undefined,
    };
  }

  private async getPatientOrFail(companyId: string, id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, companyId, isActive: true },
    });
    if (!patient) throw new NotFoundException('Paciente não encontrado');
    return patient;
  }
}
