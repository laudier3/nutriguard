import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Response } from 'express';
import OpenAI, {
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  PermissionDeniedError,
  RateLimitError,
} from 'openai';
import { ConfigService } from '../../config/config.service';
import { SYSTEM_PROMPT } from './chat.prompt';
import { ChatMessageDto } from './dto/chat-stream.dto';

interface SseEvent {
  type: 'delta' | 'done' | 'error';
  content?: string;
  message?: string;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly client: OpenAI | null = null;
  private readonly model: string;

  constructor(private readonly config: ConfigService) {
    this.model = config.get('deepSeekModel');

    // Sem chave, o assistente fica desligado mas a API sobe normalmente —
    // o SDK do OpenAI lança exceção se receber apiKey vazia.
    const apiKey = config.get('deepSeekApiKey');
    if (apiKey) {
      this.client = new OpenAI({
        apiKey,
        baseURL: config.get('deepSeekBaseUrl'),
      });
    } else {
      this.logger.warn(
        'DEEPSEEK_API_KEY não configurada — assistente indisponível',
      );
    }
  }

  async streamChat(messages: ChatMessageDto[], res: Response): Promise<void> {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'O assistente ainda não foi configurado. Tente novamente mais tarde.',
      );
    }

    const controller = new AbortController();

    // Cliente desconectou (fechou o chat/aba) → aborta a geração
    // para não continuar cobrando tokens da DeepSeek.
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const write = (event: SseEvent) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    // Headers SSE são definidos aqui, mas só enviados no primeiro flush —
    // se a chamada upstream falhar antes (401/429/timeout), a exception
    // filter ainda consegue responder JSON normalmente.
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    try {
      const stream = await this.client.chat.completions.create(
        {
          model: this.model,
          stream: true,
          messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
        },
        {
          maxRetries: 0,
          timeout: 90_000,
          signal: controller.signal,
        },
      );

      // Iterator manual: erros de HTTP só surgem na primeira iteração com
      // stream: true — assim eles viram JSON limpo (antes do flush).
      const iterator = stream[Symbol.asyncIterator]();
      let started = false;

      while (true) {
        const { done, value } = await iterator.next();
        if (done) break;

        if (!started) {
          started = true;
          res.flushHeaders();
        }

        const delta = value.choices?.[0]?.delta?.content;
        if (delta && delta.length > 0) {
          write({ type: 'delta', content: delta });
        }
      }

      // Stream vazio sem erro (raro): garante o fluxo SSE mínimo
      if (!started) {
        res.flushHeaders();
      }

      write({ type: 'done' });
      res.end();
    } catch (err) {
      if (controller.signal.aborted) {
        // Cliente foi embora — nada a enviar
        if (!res.writableEnded) res.end();
        return;
      }

      this.logger.error(
        `DeepSeek streaming error: ${err instanceof Error ? err.message : err}`,
      );

      if (!res.headersSent) {
        throw this.mapError(err);
      }
      write({ type: 'error', message: this.friendlyMessage(err) });
      res.end();
    }
  }

  private mapError(err: unknown): HttpException {
    if (err instanceof RateLimitError) {
      return new HttpException(
        'Muitas requisições para o assistente. Aguarde um instante e tente novamente.',
        429,
      );
    }
    if (err instanceof AuthenticationError || err instanceof PermissionDeniedError) {
      return new HttpException(
        'Não foi possível autenticar o serviço de IA. Contate o suporte.',
        502,
      );
    }
    if (err instanceof APIConnectionTimeoutError) {
      return new HttpException(
        'O assistente demorou demais para responder. Tente novamente.',
        504,
      );
    }
    if (err instanceof APIError) {
      return new HttpException(
        'O serviço de IA está temporariamente indisponível. Tente novamente em alguns instantes.',
        502,
      );
    }
    return new HttpException(
      'O assistente encontrou um erro inesperado. Tente novamente.',
      500,
    );
  }

  private friendlyMessage(err: unknown): string {
    return err instanceof RateLimitError
      ? 'Muitas requisições para o assistente. Aguarde um instante e tente novamente.'
      : 'O assistente encontrou um erro inesperado. Tente novamente.';
  }
}
