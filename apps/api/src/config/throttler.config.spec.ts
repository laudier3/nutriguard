import { THROTTLERS } from './throttler.config';

// ===================================================================
// Contrato da configuração de rate limiting
//
// Regressão real (fase 6): a configuração anterior registrava DOIS
// limitadores ('default' 300/min e 'auth' 10/min). O ThrottlerGuard v6
// aplica TODOS os limitadores registrados a toda rota sem @Throttle —
// o limitador de 10/min vazou para a API inteira e o app passou a
// responder 429 em uso normal (10 requisições/min por IP).
//
// Este teste prende o contrato: um único limitador global; o estrito
// fica só nas rotas de auth via @Throttle({ default: ... }).
// ===================================================================

describe('throttler.config', () => {
  it('registra UM único limitador global (um segundo vazaria para todas as rotas)', () => {
    expect(THROTTLERS).toHaveLength(1);
    expect(THROTTLERS[0].name).toBe('default');
  });

  it('teto global de 300 requisições/min por IP', () => {
    expect(THROTTLERS[0].limit).toBe(300);
    expect(THROTTLERS[0].ttl).toBe(60_000);
  });

  it('desliga o limitador em NODE_ENV=test (suítes e2e usam o mesmo IP)', () => {
    const skipIf = THROTTLERS[0].skipIf;
    expect(typeof skipIf).toBe('function');

    const original = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'test';
      expect(skipIf!(undefined as any)).toBe(true);
      process.env.NODE_ENV = 'development';
      expect(skipIf!(undefined as any)).toBe(false);
    } finally {
      process.env.NODE_ENV = original;
    }
  });
});
