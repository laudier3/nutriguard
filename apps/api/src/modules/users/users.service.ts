import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaClient) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }


  async findAll(companyId: string | null) {
    return this.prisma.user.findMany({
      where: this.cw(companyId),
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        avatar: true,
        phone: true,
        emailVerified: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async findById(id: string, companyId: string | null) {
    const user = await this.prisma.user.findFirst({
      where: { id, ...this.cw(companyId) },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        avatar: true,
        phone: true,
        whatsapp: true,
        emailVerified: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        companyId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    return user;
  }

  async create(data: {
    email: string;
    name: string;
    password: string;
    role: string;
    companyId: string;
    phone?: string;
  }) {
    const passwordHash = await bcrypt.hash(data.password, 12);

    return this.prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash,
        role: data.role as any,
        companyId: data.companyId,
        phone: data.phone,
        status: 'ACTIVE',
        emailVerified: true, // Created by admin, skip verification
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async update(id: string, companyId: string, data: {
    name?: string;
    role?: string;
    phone?: string;
    whatsapp?: string;
    avatar?: string;
    status?: string;
  }) {
    await this.findById(id, companyId);

    return this.prisma.user.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.role && { role: data.role as any }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.whatsapp !== undefined && { whatsapp: data.whatsapp }),
        ...(data.avatar !== undefined && { avatar: data.avatar }),
        ...(data.status && { status: data.status as any }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        phone: true,
        updatedAt: true,
      },
    });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);

    // Soft delete - deactivate instead of removing
    await this.prisma.user.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    return { message: 'Usuário desativado com sucesso' };
  }
}
