'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, MessageSquareHeart, ThumbsUp, MessageSquare,
} from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { feedbackApi } from '@/lib/api-services';
import {
  FEEDBACK_CATEGORY_LABELS, FEEDBACK_CATEGORY_ICONS,
  FEEDBACK_STATUS_LABELS, FEEDBACK_STATUS_VARIANTS,
} from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { FeedbackDetailDialog } from './feedback-detail-dialog';

/**
 * Destaque da home do SaaS: as sugestões públicas mais votadas da
 * comunidade. Só renderiza quando o admin habilitou a exibição
 * (configurações de feedback) — caso contrário não ocupa espaço na página.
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
    <section className="mt-6" aria-label="Sugestões da comunidade">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <MessageSquareHeart className="h-4 w-4 text-primary" aria-hidden />
          Sugestões da comunidade
        </h2>
        <Link
          href="/feedback"
          className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver portal <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((item: any) => {
          const Icon = FEEDBACK_CATEGORY_ICONS[item.category] ?? MessageSquareHeart;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="rounded-xl border border-border bg-card p-4 text-left transition-all duration-200 hover:border-primary/40 hover:shadow-md"
            >
              <div className="mb-2 flex items-center gap-2">
                <Icon className="h-4 w-4 text-primary" aria-hidden />
                <Badge variant="outline">
                  {FEEDBACK_CATEGORY_LABELS[item.category] ?? item.category}
                </Badge>
                <Badge variant={FEEDBACK_STATUS_VARIANTS[item.status] ?? 'outline'} className="ml-auto">
                  {FEEDBACK_STATUS_LABELS[item.status] ?? item.status}
                </Badge>
              </div>
              <p className="line-clamp-2 text-sm font-medium text-foreground">{item.title}</p>
              <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden /> {item._count?.votes ?? 0}
                </span>
                <span className="flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden /> {item._count?.comments ?? 0}
                </span>
                <span className="ml-auto truncate">{item.author?.name ?? 'Usuário'}</span>
              </div>
            </button>
          );
        })}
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
