import { Test, TestingModule } from '@nestjs/testing';
import { MailService } from './mail.service';
import { ConfigService } from '../../config/config.service';

// Mock do SDK da Resend — captura as chamadas de envio
const sendMock = jest.fn().mockResolvedValue({ data: { id: 'email-1' }, error: null });

jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: sendMock },
  })),
}));

import { Resend } from 'resend';

function configMock(apiKey = 're_test_key') {
  return {
    provide: ConfigService,
    useValue: {
      get: jest.fn((key: string) => {
        const mocks: Record<string, string> = {
          resendApiKey: apiKey,
          mailFrom: 'noreply@nutriguards.com.br',
          appUrl: 'http://localhost:3000',
        };
        return mocks[key] || '';
      }),
      config: { nodeEnv: 'test' },
    },
  };
}

async function createService(apiKey?: string): Promise<MailService> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [MailService, configMock(apiKey)],
  }).compile();
  return module.get<MailService>(MailService);
}

describe('MailService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sendMock.mockResolvedValue({ data: { id: 'email-1' }, error: null });
  });

  describe('modo dev (sem chave)', () => {
    it('não envia nada e retorna { sent: false }', async () => {
      const service = await createService('');
      const result = await service.sendWelcome({
        to: 'user@email.com',
        name: 'João',
        verifyLink: 'http://localhost:3000/verify-email?token=abc',
      });

      expect(result).toEqual({ sent: false });
      expect(sendMock).not.toHaveBeenCalled();
    });
  });

  describe('sendWelcome', () => {
    it('envia email com tema NutriGuards, nome e link de verificação', async () => {
      const service = await createService();
      const result = await service.sendWelcome({
        to: 'joao@email.com',
        name: 'João Silva',
        verifyLink: 'http://localhost:3000/verify-email?token=token123',
      });

      expect(result).toEqual({ sent: true });
      expect(sendMock).toHaveBeenCalledTimes(1);
      const [call] = sendMock.mock.calls[0];
      expect(call.from).toBe('NutriGuards <noreply@nutriguards.com.br>');
      expect(call.to).toBe('joao@email.com');
      expect(call.subject).toContain('Bem-vindo');
      expect(call.html).toContain('🌿 NutriGuards');
      expect(call.html).toContain('João Silva');
      expect(call.html).toContain('Confirmar meu email');
      expect(call.html).toContain('http://localhost:3000/verify-email?token=token123');
      expect(call.html).toContain('24 horas');
    });
  });

  describe('sendPasswordReset', () => {
    it('envia email com link único e prazo de 1 hora', async () => {
      const service = await createService();
      await service.sendPasswordReset({
        to: 'maria@email.com',
        name: 'Maria',
        link: 'http://localhost:3000/reset-password?token=reset123',
      });

      const [call] = sendMock.mock.calls[0];
      expect(call.subject).toContain('Redefinição de senha');
      expect(call.html).toContain('Redefinir senha');
      expect(call.html).toContain('http://localhost:3000/reset-password?token=reset123');
      expect(call.html).toContain('1 hora');
    });
  });

  describe('sendPasswordChanged', () => {
    it('envia aviso de segurança de senha alterada', async () => {
      const service = await createService();
      const result = await service.sendPasswordChanged({ to: 'ana@email.com', name: 'Ana' });

      expect(result).toEqual({ sent: true });
      const [call] = sendMock.mock.calls[0];
      expect(call.subject).toContain('senha foi alterada');
      expect(call.html).toContain('alterada com sucesso');
      expect(call.html).toContain('sessões ativas foram encerradas');
    });
  });

  describe('sendPlanActivated', () => {
    it('ativação de plano novo contém nome do plano e empresa', async () => {
      const service = await createService();
      await service.sendPlanActivated({
        to: 'carlos@email.com',
        name: 'Carlos',
        planName: 'PRO',
        billingCycle: 'MONTHLY',
        companyName: 'Acme Alimentos',
        dashboardUrl: 'http://localhost:3000',
      });

      const [call] = sendMock.mock.calls[0];
      expect(call.subject).toContain('Plano ativado');
      expect(call.html).toContain('PRO');
      expect(call.html).toContain('mensal');
      expect(call.html).toContain('Acme Alimentos');
      expect(call.html).toContain('Ir para o painel');
    });

    it('upgrade de plano menciona o plano anterior', async () => {
      const service = await createService();
      await service.sendPlanActivated({
        to: 'carlos@email.com',
        name: 'Carlos',
        planName: 'BUSINESS',
        billingCycle: 'YEARLY',
        dashboardUrl: 'http://localhost:3000',
        previousPlan: 'PRO',
      });

      const [call] = sendMock.mock.calls[0];
      expect(call.subject).toContain('Plano atualizado');
      expect(call.html).toContain('BUSINESS');
      expect(call.html).toContain('PRO');
      expect(call.html).toContain('atualizado');
      expect(call.html).toContain('anual');
    });
  });

  describe('sendPromotion', () => {
    it('envia promoção com título, texto e botão', async () => {
      const service = await createService();
      await service.sendPromotion({
        to: 'assinante@email.com',
        subject: 'Oferta da semana',
        title: '30% OFF no plano anual',
        bodyText: 'Aproveite!\nSó até domingo.',
        buttonText: 'Quero aproveitar',
        buttonUrl: 'https://nutriguards.com.br/oferta',
      });

      const [call] = sendMock.mock.calls[0];
      expect(call.subject).toBe('Oferta da semana');
      expect(call.html).toContain('30% OFF no plano anual');
      expect(call.html).toContain('Aproveite!');
      expect(call.html).toContain('Só até domingo.');
      expect(call.html).toContain('Quero aproveitar');
      expect(call.html).toContain('https://nutriguards.com.br/oferta');
    });
  });

  describe('escapeHtml (segurança)', () => {
    it('escapa HTML malicioso em nome e corpo da promoção', async () => {
      const service = await createService();
      await service.sendWelcome({
        to: 'hacker@email.com',
        name: '<script>alert(1)</script>',
        verifyLink: 'http://localhost:3000/verify-email?token=abc',
      });
      await service.sendPromotion({
        to: 'hacker@email.com',
        subject: 'x',
        title: '<img src=x onerror=alert(1)>',
        bodyText: '<b>negrito</b>',
      });

      const [welcomeCall] = sendMock.mock.calls[0];
      expect(welcomeCall.html).toContain('&lt;script&gt;');
      expect(welcomeCall.html).not.toContain('<script>alert');

      const [promoCall] = sendMock.mock.calls[1];
      expect(promoCall.html).toContain('&lt;img');
      expect(promoCall.html).not.toContain('<b>negrito</b>');
    });
  });

  describe('sendAffiliateInvite', () => {
    const params = {
      to: 'indicado@email.com',
      inviterName: 'João Silva',
      link: 'http://localhost:3000/register?ref=AFF-ABC123',
      imageUrl: 'http://localhost:3000/nutris-og.jpg',
    };

    it('envia convite com imagem da marca, detalhes e botão com o link', async () => {
      const service = await createService();
      const result = await service.sendAffiliateInvite(params);

      expect(result).toEqual({ sent: true });
      const [call] = sendMock.mock.calls[0];
      expect(call.to).toBe('indicado@email.com');
      expect(call.subject).toContain('João Silva te convidou');
      expect(call.html).toContain('nutris-og.jpg');
      expect(call.html).toContain('segurança de alimentos');
      expect(call.html).toContain('Conhecer a NutriGuards');
      expect(call.html).toContain('register?ref=AFF-ABC123');
    });

    it('inclui a mensagem pessoal do afiliado quando enviada', async () => {
      const service = await createService();
      await service.sendAffiliateInvite({ ...params, message: 'Recomendo muito! <img src=x>' });

      const [call] = sendMock.mock.calls[0];
      expect(call.html).toContain('Mensagem de João Silva');
      expect(call.html).toContain('Recomendo muito!');
      // HTML da mensagem é escapado — nada de tag injetada
      expect(call.html).toContain('&lt;img');
    });

    it('escapa o nome do convidante no HTML do email', async () => {
      const service = await createService();
      await service.sendAffiliateInvite({ ...params, inviterName: '<b>João</b>' });

      const [call] = sendMock.mock.calls[0];
      expect(call.html).toContain('&lt;b&gt;João&lt;/b&gt;');
    });
  });

  describe('falhas da Resend', () => {
    it('retorna { sent: false } quando a API retorna erro', async () => {
      const service = await createService();
      sendMock.mockResolvedValue({ data: null, error: { message: 'invalid_to_address' } });

      const result = await service.sendPasswordChanged({ to: 'erro@email.com' });
      expect(result).toEqual({ sent: false });
    });

    it('retorna { sent: false } quando a API lança exceção', async () => {
      const service = await createService();
      sendMock.mockRejectedValue(new Error('network down'));

      const result = await service.sendPasswordChanged({ to: 'erro@email.com' });
      expect(result).toEqual({ sent: false });
    });
  });

  it('deve ser definido', async () => {
    const service = await createService();
    expect(service).toBeDefined();
    expect(Resend).toHaveBeenCalledWith('re_test_key');
  });
});
