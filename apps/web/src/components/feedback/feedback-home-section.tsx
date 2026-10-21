'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, MessageSquareHeart, ThumbsUp, MessageSquare, Star, Building2,
} from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { feedbackApi } from '@/lib/api-services';
import {
  FEEDBACK_CATEGORY_LABELS, FEEDBACK_CATEGORY_ICONS,
  FEEDBACK_STATUS_LABELS, FEEDBACK_STATUS_VARIANTS,
} from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FeedbackDetailDialog } from './feedback-detail-dialog';

/**
 * Destaque da home do SaaS: as avaliações públicas mais votadas da
 * comunidade (usuários e empresas). Só renderiza quando o admin habilitou
 * a exibição (configurações de feedback) — caso contrário não ocupa espaço
 * na página. A API devolve no máximo 6 itens; o botão "Ver mais" leva ao
 * portal completo.
 */
export function FeedbackHomeSection() {
  const { user } = useAuth();
  const [data, setData] = useState<{ enabled: boolean; items: any[] } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data: res } = await feedbackApi.home();
      setData(res);
    } catch {
      // Falha silenciosa: a home não pode quebrar por causa do widget
      setData(null);
    }
  }, []);

  useEffect(() => {
    if (user && user.role !== 'CLIENT') load();
  }, [user, load]);

  // Pacientes não veem a comunidade (mesma regra do widget flutuante)
  if (!user || user.role === 'CLIENT' || !data?.enabled || data.items.length === 0) {
    return null;
  }

  return (
    <section className="mt-6" aria-label="Avaliações da comunidade">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
        <MessageSquareHeart className="h-4 w-4 text-primary" aria-hidden />
        Avaliações da comunidade
      </h2>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((item: any) => {
          const Icon = FEEDBACK_CATEGORY_ICONS[item.category] ?? MessageSquareHeart;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="flex flex-col rounded-xl border border-border bg-card p-4 text-left transition-all duration-200 hover:border-primary/40 hover:shadow-md"
            >
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <Badge variant="outline" className="shrink-0 whitespace-nowrap">
                  {FEEDBACK_CATEGORY_LABELS[item.category] ?? item.category}
                </Badge>
                <Badge
                  variant={FEEDBACK_STATUS_VARIANTS[item.status] ?? 'outline'}
                  className="ml-auto shrink-0 whitespace-nowrap"
                >
                  {FEEDBACK_STATUS_LABELS[item.status] ?? item.status}
                </Badge>
              </div>

              <p className="line-clamp-2 text-sm font-medium text-foreground">{item.title}</p>

              {item.satisfaction != null && (
                <div
                  className="mt-2 flex items-center gap-0.5 text-amber-500"
                  aria-label={`Nota ${item.satisfaction} de 5`}
                >
                  {Array.from({ length: item.satisfaction }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
                  ))}
                  <span className="ml-1 text-xs font-medium">{item.satisfaction}/5</span>
                </div>
              )}

              <div className="mt-auto flex items-center gap-3 pt-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden /> {item._count?.votes ?? 0}
                </span>
                <span className="flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden /> {item._count?.comments ?? 0}
                </span>
                <span className="ml-auto flex min-w-0 items-center gap-1 truncate">
                  <span className="truncate">{item.author?.name ?? 'Usuário'}</span>
                  {item.company?.name && (
                    <>
                      <span aria-hidden>·</span>
                      <Building2 className="h-3 w-3 flex-shrink-0" aria-hidden />
                      <span className="truncate">{item.company.name}</span>
                    </>
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex justify-center">
        <Link href="/feedback">
          <Button variant="outline" size="sm">
            Ver mais avaliações <ArrowRight className="h-4 w-4 ml-2" aria-hidden />
          </Button>
        </Link>
      </div>

      <FeedbackDetailDialog
        open={!!selectedId}
        onOpenChange={(open) => { if (!open) setSelectedId(null); }}
        feedbackId={selectedId}
        variant="user"
        onChanged={load}
      />
    </section>
  );
}
