import { ThrottlerModuleOptions } from '@nestjs/throttler';

// ===================================================================
// Configuração global de rate limiting (por IP)
//
// ATENÇÃO — registre um ÚNICO limitador. Com vários, o ThrottlerGuard
// (v6) aplica TODOS a toda rota sem @Throttle: um segundo limitador
// estrito (ex.: "auth", 10/min) vazaria para a API inteira e o app
// começaria a receber 429 em uso normal. O teste
// `throttler.config.spec.ts` prende esse contrato.
//
// Rotas sensíveis apertam o limite pontualmente com
// @Throttle({ default: ... }) — login/2FA no AuthController.
// Em testes (NODE_ENV=test) o limitador é desligado — as suítes e2e
// fazem centenas de requisições do mesmo IP.
// ===================================================================

export const THROTTLERS: ThrottlerModuleOptions = [
  { name: 'default', ttl: 60_000, limit: 300, skipIf: () => process.env.NODE_ENV === 'test' },
];
