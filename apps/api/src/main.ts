import { config } from 'dotenv';
import { resolve } from 'path';

// Load .env from apps/api (CWD when running nest start)
config({ path: resolve(__dirname, '..', '.env') });
// Fallback: .env da raiz do monorepo (chaves compartilhadas, ex.: KEY_RESEND).
// dotenv não sobrescreve variáveis já definidas, então apps/api/.env tem prioridade.
config({ path: resolve(__dirname, '..', '..', '.env') });

import { NestFactory } from '@nestjs/core';
import { NestApplication } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // Em produção a API fica atrás do nginx: confiar no primeiro hop de proxy
  // para que req.ip (usado pelo rate limiting e logs) seja o IP real do cliente.
  if (process.env.NODE_ENV === 'production') {
    (app.getHttpAdapter().getInstance() as any).set('trust proxy', 1);
  }

  // Security
  app.use(helmet());
  app.use(cookieParser());

  // Fotos por item da inspeção viajam como data URLs (redimensionadas para
  // 800px) dentro do JSON das respostas — o limite padrão de 100kb estouraria
  // com 1 foto. 25mb comporta uma seção inteira com fotos, com folga.
  (app as NestApplication).useBodyParser('json', { limit: '25mb' });

  // CORS
  app.enableCors({
    origin: process.env.APP_URL || 'http://localhost:3333',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Company-Id'],
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Swagger (development only)
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('NutriGuards API')
      .setDescription('API de Gestão para Consultores de Alimentos')
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('refresh_token')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
    logger.log('Swagger documentation available at /api/docs');
  }

  const port = process.env.PORT || 3001;
  await app.listen(port);
  logger.log(`🚀 NutriGuards API running on http://localhost:${port}`);
}

bootstrap();
