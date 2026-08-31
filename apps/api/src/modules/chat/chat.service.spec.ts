import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import {
  APIError,
  APIConnectionTimeoutError,
  AuthenticationError,
  PermissionDeniedError,
  RateLimitError,
} from 'openai';
import { ChatService } from './chat.service';
import { ConfigService } from '../../config/config.service';

// Config com (ou sem) a chave da DeepSeek
const configMock = (apiKey: string) =>
  ({
    get: jest.fn((key: string) => {
      const mocks: Record<string, string> = {
        deepSeekApiKey: apiKey,
        deepSeekModel: 'deepseek-v4-flash',
        deepSeekBaseUrl: 'https://api.deepseek.com',
      };
      return mocks[key] || '';
    }),
  }) as unknown as ConfigService;

// Response do Express mínima para o fluxo SSE
const mockResponse = () => {
  const res: Record<string, unknown> = {
    status: jest.fn(),
    setHeader: jest.fn(),
    flushHeaders: jest.fn(),
    write: jest.fn(),
    end: jest.fn(),
    on: jest.fn(),
    headersSent: false,
    writableEnded: false,
  };
  return res;
};

const fakeClient = (create: jest.Mock) => ({
  chat: { completions: { create } },
});

const messages = [{ role: 'user', content: 'Olá' }];

describe('ChatService', () => {
  describe('sem chave de API configurada', () => {
    it('deixa o client nulo e lança 503 ao tentar usar o assistente', async () => {
      const service = new ChatService(configMock(''));

      expect((service as any).client).toBeNull();
      await expect(
        service.streamChat(messages as any, mockResponse() as any),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });

  describe('streamChat — fluxo SSE', () => {
    it('transmite os deltas e finaliza com o evento done', async () => {
      const res = mockResponse();
      const create = jest.fn().mockResolvedValue({
        [Symbol.asyncIterator]: async function* () {
          yield { choices: [{ delta: { content: 'Olá' } }] };
          yield { choices: [{ delta: { content: ' mundo' } }] };
        },
      });
      const service = new ChatService(configMock('sk-teste'));
      (service as any).client = fakeClient(create);

      await service.streamChat(messages as any, res as any);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Type',
        'text/event-stream; charset=utf-8',
      );
      expect(res.write).toHaveBeenCalledWith(
        'data: {"type":"delta","content":"Olá"}\n\n',
      );
      expect(res.write).toHaveBeenCalledWith(
        'data: {"type":"delta","content":" mundo"}\n\n',
      );
      expect(res.write).toHaveBeenCalledWith('data: {"type":"done"}\n\n');
      expect(res.end).toHaveBeenCalled();
    });

    it('erro do upstream antes do flush vira HttpException limpa (JSON)', async () => {
      const res = mockResponse();
      const create = jest
        .fn()
        .mockRejectedValue(new RateLimitError(429, {}, 'rate', null as any));
      const service = new ChatService(configMock('sk-teste'));
      (service as any).client = fakeClient(create);

      await expect(
        service.streamChat(messages as any, res as any),
      ).rejects.toMatchObject({ status: 429 });
      expect(res.write).not.toHaveBeenCalled();
    });

    it('erro no meio do stream vira evento SSE de erro', async () => {
      const res = mockResponse();
      res.headersSent = true;
      const create = jest.fn().mockResolvedValue({
        [Symbol.asyncIterator]: async function* () {
          yield { choices: [{ delta: { content: 'Olá' } }] };
          throw new RateLimitError(429, {}, 'rate', null as any);
        },
      });
      const service = new ChatService(configMock('sk-teste'));
      (service as any).client = fakeClient(create);

      await service.streamChat(messages as any, res as any);

      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('"type":"error"'),
      );
      expect(res.write).toHaveBeenCalledWith(
        expect.stringContaining('Muitas requisições'),
      );
      expect(res.end).toHaveBeenCalled();
    });

    it('cliente desconectado: aborta e não lança exceção', async () => {
      const res = mockResponse();
      let onClose: (() => void) | undefined;
      (res.on as jest.Mock).mockImplementation(
        (event: string, cb: () => void) => {
          if (event === 'close') onClose = cb;
        },
      );
      const create = jest.fn().mockRejectedValue(new Error('upstream falhou'));
      const service = new ChatService(configMock('sk-teste'));
      (service as any).client = fakeClient(create);

      const promise = service.streamChat(messages as any, res as any);
      onClose!(); // simula o cliente fechando a aba durante a geração
      await promise;

      expect(res.end).toHaveBeenCalled();
    });
  });

  describe('mapError — mapeamento de erros do SDK', () => {
    const service = new ChatService(configMock('sk-teste'));
    const map = (err: unknown) => (service as any).mapError(err) as HttpException;

    it('RateLimitError → 429', () => {
      expect(map(new RateLimitError(429, {}, 'rate', null as any)).getStatus()).toBe(429);
    });

    it('AuthenticationError → 502', () => {
      expect(map(new AuthenticationError(401, {}, 'auth', null as any)).getStatus()).toBe(502);
    });

    it('PermissionDeniedError → 502', () => {
      expect(map(new PermissionDeniedError(403, {}, 'perm', null as any)).getStatus()).toBe(502);
    });

    it('APIConnectionTimeoutError → 504', () => {
      expect(map(new APIConnectionTimeoutError({ message: 'timeout' })).getStatus()).toBe(504);
    });

    it('APIError genérico → 502', () => {
      expect(map(new APIError(500, {}, 'erro', null as any)).getStatus()).toBe(502);
    });

    it('erro desconhecido → 500 sem vazar detalhes internos', () => {
      const mapped = map(new Error('detalhe interno secreto'));
      expect(mapped.getStatus()).toBe(500);
      expect(mapped.message).not.toContain('detalhe interno secreto');
    });
  });

  describe('friendlyMessage', () => {
    const service = new ChatService(configMock('sk-teste'));

    it('usa mensagem específica para rate limit', () => {
      const msg = (service as any).friendlyMessage(
        new RateLimitError(429, {}, 'rate', null as any),
      );
      expect(msg).toContain('Muitas requisições');
    });

    it('usa mensagem genérica para outros erros', () => {
      const msg = (service as any).friendlyMessage(new Error('qualquer'));
      expect(msg).toContain('erro inesperado');
    });
  });
});
