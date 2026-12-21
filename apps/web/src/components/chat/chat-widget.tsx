'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, Square, Trash2, X } from 'lucide-react';
import { ChatProvider, useChat, type ChatMessage } from '@/stores/chat-store';
import { useAuth } from '@/stores/auth-store';
import { cn } from '@/lib/utils';
import { consumeSharedText } from '@/lib/pwa-advanced';

/**
 * Widget flutuante do Assistente NutriGuards — montado no layout raiz.
 * Exclusivo para assinantes: só renderiza para usuários logados com
 * plano pago (START, PRO, BUSINESS, ENTERPRISE) ou SUPER_ADMIN.
 * Usuários Free e visitantes anônimos não veem o FAB nem o painel.
 *
 * data-no-loading em tudo: o TopLoader ignora cliques aqui dentro
 * (o chat não carrega página). O streaming usa fetch nativo na store,
 * então também não dispara os eventos ng:fetching-*.
 */

// Markdown leve: **negrito** e `código` — sem dependência nova
function renderInline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} className="rounded bg-muted px-1 py-0.5 text-[12px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-bounce"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';

  return (
    <div
      className={cn(
        'max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words leading-relaxed',
        isUser
          ? 'self-end rounded-br-md bg-primary text-primary-foreground'
          : 'self-start rounded-bl-md border bg-card text-card-foreground',
        !isUser && message.error && 'border-destructive/60 text-destructive',
      )}
    >
      {message.content ? (
        isUser ? (
          message.content
        ) : (
          renderInline(message.content)
        )
      ) : message.streaming ? (
        <TypingDots />
      ) : null}
    </div>
  );
}

const SUGGESTIONS = [
  'O que é um POP?',
  'Quais são os planos?',
  'O que é APPCC?',
];

function FloatingChat() {
  const {
    messages,
    isOpen,
    isStreaming,
    open,
    close,
    toggle,
    sendMessage,
    stop,
    clearHistory,
  } = useChat();

  const [input, setInput] = useState('');
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll para o fim conforme os deltas chegam
  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isStreaming]);

  // Fecha com Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  // Foca o input ao abrir
  useEffect(() => {
    if (isOpen) textareaRef.current?.focus();
  }, [isOpen]);

  // Item 22: outras páginas (ex.: não conformidades da inspeção) podem abrir
  // o assistente com uma pergunta pré-montada via evento global.
  // O envio só ocorre se o usuário confirmar o prompt (nada é automático).
  useEffect(() => {
    const onOpenRequest = (e: Event) => {
      const detail = (e as CustomEvent<{ prompt?: string }>).detail;
      if (detail?.prompt) {
        setInput(String(detail.prompt));
        open();
      }
    };
    document.addEventListener('ng:chat-open', onOpenRequest);
    return () => document.removeEventListener('ng:chat-open', onOpenRequest);
  }, [open]);

  // Share Target: texto compartilhado pelo sistema chega via sessionStorage
  // (rota /share-target) e pré-preenche o chat — o envio só ocorre quando o
  // usuário tocar em enviar; nada é transmitido automaticamente.
  useEffect(() => {
    const shared = consumeSharedText();
    if (!shared) return;
    setInput(shared);
    open();
  }, [open]);

  const handleSend = () => {
    const text = input.trim();
    if (!text || isStreaming) return;
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    void sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 80)}px`;
  };

  return (
    <div data-no-loading className="fixed inset-0 pointer-events-none z-[60]">
      {/* FAB */}
      <button
        onClick={toggle}
        aria-label={isOpen ? 'Fechar assistente' : 'Abrir assistente'}
        data-no-loading
        className={cn(
          'pointer-events-auto fixed right-4 sm:right-6 flex h-14 w-14 items-center justify-center rounded-full gradient-brand text-white shadow-lg transition-all duration-200 hover:shadow-xl hover:brightness-110 active:scale-95',
          // Abaixo de lg (1024px) o menu inferior (56px + safe area) está
          // presente: o FAB fica ACIMA dele com folga de 12px. Em desktop
          // volta ao offset original. Nunca sobrepõe os itens do menu.
          'bottom-[calc(env(safe-area-inset-bottom,0px)+4.25rem)] lg:bottom-6',
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isOpen ? 'x' : 'chat'}
            initial={{ scale: 0.6, opacity: 0, rotate: -30 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.6, opacity: 0, rotate: 30 }}
            transition={{ duration: 0.15 }}
            className="flex"
          >
            {isOpen ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
          </motion.span>
        </AnimatePresence>
      </button>

      {/* Painel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto fixed inset-0 flex flex-col overflow-hidden border-border bg-background shadow-2xl sm:inset-x-auto sm:right-6 sm:top-auto sm:h-[560px] sm:w-[380px] sm:max-h-[calc(100dvh-7rem)] sm:rounded-2xl sm:border [padding-top:env(safe-area-inset-top,0px)] sm:pt-0 sm:bottom-[calc(env(safe-area-inset-bottom,0px)+8.25rem)] lg:bottom-24"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full gradient-brand text-white">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Assistente NutriGuards
                  </p>
                  <p className="text-xs text-muted-foreground">
                    IA · plataforma e segurança de alimentos
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={clearHistory}
                  aria-label="Limpar conversa"
                  title="Limpar conversa"
                  data-no-loading
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  onClick={close}
                  aria-label="Fechar"
                  data-no-loading
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mensagens */}
            <div
              ref={messagesRef}
              className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
            >
              {messages.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl gradient-brand text-white shadow-lg">
                    <Bot className="h-7 w-7" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Como posso ajudar?
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tire dúvidas sobre a plataforma, BPF, POP, APPCC,
                      rotulagem e mais.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => void sendMessage(suggestion)}
                        data-no-loading
                        className="rounded-full border border-border bg-card px-4 py-2 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))
              )}
            </div>

            {/* Input — pb respeita a safe area inferior (gesto do sistema) */}
            <div className="border-t border-border px-3 pt-3 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)]">
              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onInput={handleInput}
                  rows={1}
                  placeholder="Digite sua dúvida..."
                  disabled={isStreaming}
                  data-no-loading
                  className="max-h-20 min-h-[40px] flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                />
                {isStreaming ? (
                  <button
                    onClick={stop}
                    aria-label="Parar resposta"
                    title="Parar resposta"
                    data-no-loading
                    className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-input bg-background text-foreground transition-colors hover:bg-accent"
                  >
                    <Square className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    onClick={handleSend}
                    aria-label="Enviar mensagem"
                    disabled={!input.trim()}
                    data-no-loading
                    className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg gradient-brand text-white shadow-md transition-all hover:shadow-lg hover:brightness-110 disabled:pointer-events-none disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
                As respostas da IA podem conter imprecisões — confirme
                informações importantes com um especialista.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ChatWidget() {
  const { user, isLoading } = useAuth();

  // Gate de plano: só assinantes (ou SUPER_ADMIN) veem o assistente.
  // Enquanto a sessão carrega (isLoading) não renderiza nada — evita
  // "flash" do FAB para quem não tem acesso.
  const hasAccess =
    !!user &&
    (user.role === 'SUPER_ADMIN' ||
      (!!user.plan && user.plan.plan !== 'FREE'));

  if (isLoading || !hasAccess) return null;

  return (
    <ChatProvider>
      <FloatingChat />
    </ChatProvider>
  );
}
