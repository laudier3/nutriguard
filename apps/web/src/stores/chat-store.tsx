'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const STORAGE_KEY = 'ng_chat_history';
const MAX_STORED_MESSAGES = 50;
const MAX_SENT_MESSAGES = 20;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  streaming?: boolean;
  error?: boolean;
}

interface ChatContextType {
  messages: ChatMessage[];
  isOpen: boolean;
  isStreaming: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  sendMessage: (text: string) => Promise<void>;
  stop: () => void;
  clearHistory: () => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

const makeId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const loadHistory = (): ChatMessage[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string',
      )
      .map((m) => ({ ...m, streaming: false, error: false }))
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
};

const saveHistory = (messages: ChatMessage[]) => {
  try {
    const persisted = messages
      .filter((m) => !m.streaming)
      .slice(-MAX_STORED_MESSAGES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  } catch {
    // localStorage indisponível (ex.: modo privado) — sem histórico, sem erro
  }
};

export function ChatProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>(loadHistory);
  const [isOpen, setIsOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false); // evita envio duplo antes do re-render

  // Aborta o stream se o provider for desmontado
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  // Persiste o histórico a cada mudança
  useEffect(() => {
    saveHistory(messages);
  }, [messages]);

  const patchLastAssistant = useCallback(
    (patch: (prev: ChatMessage) => ChatMessage) => {
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last && last.role === 'assistant') {
          next[next.length - 1] = patch(last);
        }
        return next;
      });
    },
    [],
  );

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  const clearHistory = useCallback(() => {
    abortRef.current?.abort();
    busyRef.current = false;
    setIsStreaming(false);
    setMessages([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignora
    }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    setIsStreaming(false);
    // Mantém o texto parcial já recebido
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)),
    );
  }, []);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busyRef.current) return;

      busyRef.current = true;
      setIsStreaming(true);

      const userMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        content: trimmed,
        createdAt: Date.now(),
      };
      const assistantMsg: ChatMessage = {
        id: makeId(),
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        streaming: true,
      };

      // Histórico enviado: últimas mensagens sem os placeholders de streaming
      const historyToSend = [
        ...messages.filter((m) => !m.streaming).slice(-(MAX_SENT_MESSAGES - 1)),
        userMsg,
      ];

      setMessages((prev) => [...prev, userMsg, assistantMsg]);

      const controller = new AbortController();
      abortRef.current = controller;

      const fail = (message: string) => {
        patchLastAssistant((m) => ({
          ...m,
          streaming: false,
          error: true,
          content: message,
        }));
        toast.error(message);
      };

      try {
        // fetch nativo de propósito: NÃO usar lib/api.ts (axios) —
        // os interceptors disparam ng:fetching-* que ligariam o TopLoader,
        // e axios não streama. URL absoluta também evita o proxy do Next.
        // Token do auth-store (localStorage 'access_token'): o endpoint
        // exige login + plano pago. Mesmo padrão do interceptor do lib/api.ts.
        const token =
          typeof window !== 'undefined'
            ? localStorage.getItem('access_token')
            : null;

        const res = await fetch(`${API_URL}/api/v1/chat/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            messages: historyToSend.map(({ role, content }) => ({
              role,
              content,
            })),
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          let message = 'O assistente encontrou um erro. Tente novamente.';
          try {
            const body = await res.json();
            const candidate = Array.isArray(body?.message)
              ? body.message[0]
              : body?.message;
            if (typeof candidate === 'string' && candidate) message = candidate;
          } catch {
            // corpo não-JSON — mantém a mensagem padrão
          }
          throw new Error(message);
        }

        if (!res.body) throw new Error('Resposta vazia do servidor.');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          // {stream:true} é obrigatório: senão acentos pt-BR quebram
          // quando o chunk corta um caractere multibyte no meio
          buffer += decoder.decode(value, { stream: true });

          let idx;
          while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const raw = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);

            for (const line of raw.split('\n')) {
              if (!line.startsWith('data: ')) continue;
              const payload = JSON.parse(line.slice(6)) as {
                type: 'delta' | 'done' | 'error';
                content?: string;
                message?: string;
              };
              if (payload.type === 'delta' && payload.content) {
                patchLastAssistant((m) => ({
                  ...m,
                  content: m.content + payload.content,
                }));
              } else if (payload.type === 'done') {
                patchLastAssistant((m) => ({ ...m, streaming: false }));
              } else if (payload.type === 'error') {
                throw new Error(
                  payload.message ||
                    'O assistente encontrou um erro. Tente novamente.',
                );
              }
            }
          }
        }
      } catch (err) {
        const aborted =
          err instanceof DOMException && err.name === 'AbortError';
        if (aborted) {
          // Parada pelo usuário (stop) — mantém o texto parcial, sem erro
          patchLastAssistant((m) => ({ ...m, streaming: false }));
        } else {
          fail(err instanceof Error ? err.message : 'Erro inesperado.');
        }
      } finally {
        busyRef.current = false;
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [messages, patchLastAssistant],
  );

  return (
    <ChatContext.Provider
      value={{
        messages,
        isOpen,
        isStreaming,
        open,
        close,
        toggle,
        sendMessage,
        stop,
        clearHistory,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat deve ser usado dentro de um ChatProvider');
  }
  return context;
}
