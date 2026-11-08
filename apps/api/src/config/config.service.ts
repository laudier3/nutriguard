import { Injectable, Logger } from '@nestjs/common';

export interface AppConfig {
  nodeEnv: string;
  port: number;

  // Database
  databaseUrl: string;
  redisUrl: string;

  // JWT
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiration: string;
  jwtRefreshExpiration: string;

  // S3
  s3Endpoint: string;
  s3AccessKey: string;
  s3SecretKey: string;
  s3Bucket: string;
  s3Region: string;

  // App
  appUrl: string;
  apiUrl: string;

  // Email
  resendApiKey: string;
  mailFrom: string;
  // Email(s) que recebe(m) leads do plano ENTERPRISE (separados por vírgula).
  // Vazio = notifica os SUPER_ADMINs ativos do banco.
  enterpriseLeadEmail: string;

  // Mercado Pago
  mercadoPagoAccessToken: string;
  mercadoPagoPublicKey: string;
  mercadoPagoWebhookSecret: string;
  mercadoPagoSandbox: boolean;

  // Stripe
  stripeSecretKey: string;
  stripePublishableKey: string;
  stripeWebhookSecret: string;
  // Métodos de pagamento tentados no checkout transparente (card,pix,boleto).
  // Métodos desativados na conta são removidos automaticamente em runtime.
  stripePaymentMethods: string[];

  // DeepSeek (Assistente IA)
  deepSeekApiKey: string;
  deepSeekModel: string;
  deepSeekBaseUrl: string;

  // 2FA
  twoFactorAppName: string;

  // Google OAuth (login social)
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;

  // Web Push (VAPID) — notificações push nativas
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;

  // Uploads — tamanho máximo por imagem de relatório (MB, configurável)
  reportImageMaxSizeMb: number;
}

@Injectable()
export class ConfigService {
  private readonly logger = new Logger(ConfigService.name);
  private _config: AppConfig;

  constructor() {
    this._config = this.loadConfig();
    this.assertProductionSecrets();
    this.logger.log('Configuration loaded successfully');
  }

  /**
   * Em produção, segredos ausentes ou com valores de desenvolvimento fazem a
   * API FALHAR na inicialização (nunca subir com fallback público — tokens
   * forjáveis por qualquer um). Em dev, os fallbacks continuam permitidos.
   */
  private assertProductionSecrets(): void {
    const cfg = this._config;
    if (cfg.nodeEnv !== 'production') return;

    const isDevValue = (value: string) =>
      !value ||
      value.includes('change-in-production') ||
      value.includes('dev-secret') ||
      value.includes('placeholder');

    if (isDevValue(cfg.jwtSecret)) {
      throw new Error(
        'JWT_SECRET ausente ou com valor de desenvolvimento em produção. ' +
          'Configure um segredo real (>= 32 caracteres aleatórios) antes de subir a API.',
      );
    }
    if (isDevValue(cfg.jwtRefreshSecret)) {
      throw new Error(
        'JWT_REFRESH_SECRET ausente ou com valor de desenvolvimento em produção. ' +
          'Configure um segredo real antes de subir a API.',
      );
    }
    if (cfg.stripeSecretKey && isDevValue(cfg.stripeWebhookSecret)) {
      this.logger.warn(
        'STRIPE_SECRET_KEY definida sem STRIPE_WEBHOOK_SECRET — webhooks serão rejeitados (assinatura não verificável).',
      );
    }
    if (isDevValue(cfg.vapidPublicKey) || isDevValue(cfg.vapidPrivateKey)) {
      throw new Error(
        'VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes em produção. ' +
          'Gere um par com `npm run vapid:generate` e configure no .env — ' +
          'sem chaves estáveis as inscrições push quebram a cada reinício.',
      );
    }
  }

  private loadConfig(): AppConfig {
    return {
      nodeEnv: process.env.NODE_ENV || 'development',
      port: parseInt(process.env.PORT || '3001', 10),

      databaseUrl: process.env.DATABASE_URL || 'postgresql://nutriguard:nutriguard_dev@localhost:5432/nutriguard',
      redisUrl: process.env.REDIS_URL || 'redis://:nutriguard_redis_dev@localhost:6379',

      jwtSecret: process.env.JWT_SECRET || 'nutriguard-dev-jwt-secret-change-in-production',
      jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'nutriguard-dev-refresh-secret-change-in-production',
      jwtAccessExpiration: process.env.JWT_ACCESS_EXPIRATION || '15m',
      jwtRefreshExpiration: process.env.JWT_REFRESH_EXPIRATION || '7d',

      s3Endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
      s3AccessKey: process.env.S3_ACCESS_KEY || 'minioadmin',
      s3SecretKey: process.env.S3_SECRET_KEY || 'minioadmin',
      s3Bucket: process.env.S3_BUCKET || 'nutriguard',
      s3Region: process.env.S3_REGION || 'us-east-1',

      appUrl: process.env.APP_URL || 'http://localhost:3000',
      apiUrl: process.env.API_URL || 'http://localhost:3001',

      resendApiKey: process.env.KEY_RESEND || process.env.RESEND_API_KEY || '',
      mailFrom: process.env.MAIL_FROM || 'noreply@nutriguards.com.br',
      enterpriseLeadEmail: process.env.ENTERPRISE_LEAD_EMAIL || '',

      mercadoPagoAccessToken: process.env.MERCADO_PAGO_ACCESS_TOKEN || '',
      mercadoPagoPublicKey: process.env.MERCADO_PAGO_PUBLIC_KEY || '',
      mercadoPagoWebhookSecret: process.env.MERCADO_PAGO_WEBHOOK_SECRET || '',
      mercadoPagoSandbox: process.env.MERCADO_PAGO_SANDBOX !== 'false',

      stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
      stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
      stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
      stripePaymentMethods: (process.env.STRIPE_PAYMENT_METHODS || 'card,pix,boleto')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),

      deepSeekApiKey: process.env.DEEPSEEK_API_KEY || '',
      deepSeekModel: process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash',
      deepSeekBaseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',

      twoFactorAppName: process.env.TWO_FACTOR_APP_NAME || 'NutriGuards',

      googleClientId: process.env.GOOGLE_CLIENT_ID || '',
      // Secret só para o fluxo OAuth de redirect (authorization code) —
      // o fluxo GIS (ID token no POST /auth/google) não usa.
      googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      googleRedirectUri:
        process.env.GOOGLE_REDIRECT_URI ||
        `${process.env.API_URL || 'http://localhost:3001'}/api/v1/auth/google/callback`,

      // VAPID: em produção vêm do ambiente (gerar com `npm run vapid:generate`);
      // em dev o serviço de push gera um par efêmero por processo.
      vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
      vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
      vapidSubject: process.env.VAPID_SUBJECT || 'mailto:contato@nutriguards.com.br',

      // Uploads — imagens de relatório (default 10MB; valor inválido cai no default)
      reportImageMaxSizeMb: (() => {
        const raw = parseInt(process.env.REPORT_IMAGE_MAX_SIZE_MB || '', 10);
        return Number.isFinite(raw) && raw > 0 ? raw : 10;
      })(),
    };
  }

  get config(): AppConfig {
    return this._config;
  }

  get<T extends keyof AppConfig>(key: T): AppConfig[T] {
    return this._config[key];
  }
}

