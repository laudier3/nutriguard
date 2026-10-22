'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle2, Heart, Loader2, Star } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';
import { feedbackApi } from '@/lib/api-services';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

// ===================================================================
// Cadência do pedido de avaliação (local, por navegador):
//   - abre no máximo 1x por dia (dismissedOn = data local)
//   - nunca mais abre depois que o usuário envia (submitted)
// O servidor é a fonte da verdade do "já avaliou" (feedback kind REVIEW,
// um por usuário): mesmo trocando de dispositivo, o modal não volta.
// ===================================================================

const DISMISSED_KEY = 'nutriguards.review.dismissedOn';
const SUBMITTED_KEY = 'nutriguards.review.submitted';

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage bloqueado (aba anônima etc.) — o servidor cobre o "já avaliou"
  }
}

/** Data local no formato YYYY-MM-DD (controle de "uma vez por dia"). */
function todayKey(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Páginas públicas/fora do app onde o pedido não faz sentido. */
const PUBLIC_PAGE_PREFIXES = [
  '/blog',
  '/contact',
  '/legislacao',
  '/privacy',
  '/terms',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/aceitar-convite',
  '/offline',
];

const inputCls =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all duration-200';

/**
 * Pedido de avaliação para clientes do SaaS — substitui o widget fixo de
 * feedback (agora exclusivo do SUPER_ADMIN). Abre um modal (não um botão
 * fixo) no máximo uma vez por dia e nunca mais após o envio. Usuários
 * admin do SaaS e pacientes do portal (CLIENT) não veem.
 */
export function ReviewPrompt() {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();

  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  // Avalia uma única vez por sessão (checkedRef) — a navegação não reabre.
  const checkedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    if (isLoading || !user) return;
    if (user.role === 'SUPER_ADMIN' || user.role === 'CLIENT') return;
    if (pathname === '/' || PUBLIC_PAGE_PREFIXES.some((p) => pathname.startsWith(p))) return;
    if (checkedRef.current) return;
    checkedRef.current = true;

    if (storageGet(SUBMITTED_KEY) === '1') return;
    if (storageGet(DISMISSED_KEY) === todayKey()) return;

    // Confirma no servidor antes de incomodar (regra vale em qualquer dispositivo)
    feedbackApi.reviewStatus()
      .then(({ data }: any) => {
        if (data?.alreadyReviewed) {
          storageSet(SUBMITTED_KEY, '1');
          return;
        }
        // Pequeno delay para o modal não brigar com o carregamento da página
        timerRef.current = setTimeout(() => setOpen(true), 2500);
      })
      .catch(() => {
        // Sem rede/falha: prefere não incomodar (tenta de novo amanhã)
      });
  }, [isLoading, user, pathname]);

  /** Qualquer fechamento (X, overlay, "Agora não") conta como visto hoje. */
  const handleDismiss = () => {
    storageSet(DISMISSED_KEY, todayKey());
    setOpen(false);
  };

  const handleSubmit = async () => {
    if (rating === null || submitting) return;
    setSubmitting(true);
    try {
      await feedbackApi.submitReview({
        satisfaction: rating,
        comment: comment.trim() || undefined,
        sourcePage: pathname ?? undefined,
      });
      storageSet(SUBMITTED_KEY, '1');
      storageSet(DISMISSED_KEY, todayKey());
      setSent(true);
    } catch (error: any) {
      const message = error?.response?.data?.message;
      toast.error(typeof message === 'string' ? message : 'Falha ao enviar a avaliação. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) handleDismiss(); }}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <div className="flex items-center gap-2 pr-8">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-brand">
              <Heart className="h-4 w-4 text-white" />
            </div>
            <div>
              <DialogTitle>Como está sendo sua experiência?</DialogTitle>
              <DialogDescription className="text-xs">
                Leva menos de um minuto — sua nota ajuda o NutriGuards a melhorar
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {sent ? (
          <div className="flex flex-col items-center justify-center gap-3 p-4 text-center">
            <CheckCircle2 className="h-12 w-12 text-success" />
            <div>
              <p className="font-semibold text-foreground">Avaliação enviada!</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Muito obrigado por contribuir com o NutriGuards.
              </p>
            </div>
            <Button onClick={handleDismiss} variant="outline">Fechar</Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex justify-center gap-1" role="radiogroup" aria-label="Nota de satisfação">
              {[1, 2, 3, 4, 5].map((value) => {
                const active = hovered !== null ? hovered >= value : rating !== null && rating >= value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} estrela${value > 1 ? 's' : ''}`}
                    onMouseEnter={() => setHovered(value)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => setRating(value)}
                    className="rounded-lg p-1 transition-transform hover:scale-110 active:scale-95"
                  >
                    <Star
                      className={cn(
                        'h-9 w-9 transition-colors',
                        active ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40 hover:text-amber-300',
                      )}
                    />
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              maxLength={2000}
              className={inputCls}
              placeholder="Conte um pouco mais (opcional)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />

            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={handleDismiss} className="flex-1">
                Agora não
              </Button>
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={rating === null || submitting}
                className="flex-1"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar avaliação'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
