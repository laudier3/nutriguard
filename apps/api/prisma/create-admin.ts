
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@nutriguard.com.br';
  const password = 'Admin@123';

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      name: 'Administrador',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      status: 'ACTIVE',
      emailVerified: true,
    },
    update: {
      name: 'Administrador',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      status: 'ACTIVE',
      emailVerified: true,
    },
  });

  console.log('Administrador configurado:', admin.email);
}

main()
  .catch((error) => {
    console.error('Erro:', error);
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

