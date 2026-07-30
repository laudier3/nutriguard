import { Module, Global, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../config/config.service';

@Global()
@Module({
  providers: [
    {
      provide: PrismaClient,
      useFactory: (config: ConfigService) => {
        return new PrismaClient({
          log: config.config.nodeEnv === 'development'
            ? ['query', 'info', 'warn', 'error']
            : ['error'],
        });
      },
      inject: [ConfigService],
    },
  ],
  exports: [PrismaClient],
})
export class DatabaseModule implements OnModuleInit {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(private readonly prisma: PrismaClient) {}

  async onModuleInit() {
    try {
      await this.prisma.$connect();
      this.logger.log('✅ Database connected successfully');
    } catch (error) {
      this.logger.error('❌ Database connection failed', error);
      throw error;
    }
  }
}
