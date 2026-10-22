'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ThumbsUp, MessageSquare, Flame, Clock, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';
import { feedbackApi } from '@/lib/api-services';
import {
  FEEDBACK_CATEGORY_LABELS, FEEDBACK_CATEGORY_ICONS,
  FEEDBACK_STATUS_LABELS, FEEDBACK_STATUS_VARIANTS, FEEDBACK_STATUS_ORDER,
} from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FeedbackDetailDialog } from '@/components/feedback/feedback-detail-dialog';

const CATEGORIES = ['SUGGESTION', 'BUG', 'COMPLAINT', 'PRAISE'];

/**
 * Portal de feedback — roadmap de sugestões da comunidade.
 * O sistema de feedback agora é exclusivo do administrador do SaaS:
 * clientes são redirecionados (só enviam avaliação pelo ReviewPrompt).
 */
export default function FeedbackPortalPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('votes');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await feedbackApi.portal({
        search: search || undefined,
        category: category || undefined,
        status: status || undefined,
        sort,
        page,
        limit: 12,
      });
      setItems(data.data ?? []);
      setMeta(data.meta ?? { page: 1, totalPages: 1, total: 0 });
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Falha ao carregar o portal de feedback.');
    } finally {
      setLoading(false);
    }
  }, [search, category, status, sort, page]);

  // Debounce da busca para não disparar requisição a cada tecla
  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN') return;
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load, user]);

  // Sistema de feedback exclusivo do administrador do SaaS
  useEffect(() => {
    if (!isLoading && user && user.role !== 'SUPER_ADMIN') {
      router.replace('/dashboard');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user || user.role !== 'SUPER_ADMIN') {
    return <div className="mx-auto max-w-4xl text-muted-foreground">Carregando...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Portal de Feedback"
        description="Sugira melhorias, vote nas ideias da comunidade e acompanhe o que o time está desenvolvendo"
      />

      {/* Controles */}
      <div className="mb-4 space-y-3">
        <FilterBar
          searchPlaceholder="Buscar sugestões..."
          searchValue={search}
          onSearchChange={setSearch}
          filters={[
            {
              key: 'status',
              label: 'Status',
              options: FEEDBACK_STATUS_ORDER.map((s) => ({ value: s, label: FEEDBACK_STATUS_LABELS[s] })),
            },
          ]}
          filterValues={{ status }}
          onFilterChange={(key, value) => { setStatus(value); setPage(1); }}
        />

        <div className="flex flex-wrap items-center gap-2">
          {/* Categorias */}
          <button
            type="button"
            onClick={() => { setCategory(''); setPage(1); }}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
              !category
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-muted-foreground hover:bg-accent',
            )}
          >
            Todas
          </button>
          {CATEGORIES.map((c) => {
            const Icon = FEEDBACK_CATEGORY_ICONS[c];
            return (
              <button
                key={c}
                type="button"
                onClick={() => { setCategory(category === c ? '' : c); setPage(1); }}
                className={cn(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                  category === c
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:bg-accent',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {FEEDBACK_CATEGORY_LABELS[c]}
              </button>
            );
          })}

          <div className="ml-auto flex gap-1">
            <Button
              type="button"
              size="sm"
              variant={sort === 'votes' ? 'default' : 'outline'}
              onClick={() => { setSort('votes'); setPage(1); }}
            >
              <Flame className="h-4 w-4" /> Mais votadas
            </Button>
            <Button
              type="button"
              size="sm"
              variant={sort === 'recent' ? 'default' : 'outline'}
              onClick={() => { setSort('recent'); setPage(1); }}
            >
              <Clock className="h-4 w-4" /> Recentes
            </Button>
          </div>
        </div>
      </div>

      {/* Lista */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
        </div>
      ) : error ? (
        <ErrorState title="Erro ao carregar" message={error} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Nenhuma sugestão pública ainda"
          description="Seja o primeiro a compartilhar uma ideia! Use o botão Feedback no canto da tela."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const Icon = FEEDBACK_CATEGORY_ICONS[item.category];
            return (
              <Card key={item.id} className="cursor-pointer transition-shadow hover:shadow-md" role="button" tabIndex={0}
                onClick={() => setSelected(item.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(item.id); } }}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="gap-1">
                          <Icon className="h-3 w-3" aria-hidden />
                          {FEEDBACK_CATEGORY_LABELS[item.category] ?? item.category}
                        </Badge>
                        <Badge variant={FEEDBACK_STATUS_VARIANTS[item.status] ?? 'outline'}>
                          {FEEDBACK_STATUS_LABELS[item.status] ?? item.status}
                        </Badge>
                      </div>
                      <h3 className="font-semibold text-foreground">{item.title}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {item.author?.name ?? 'Usuário'} • {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden /> {item._count?.votes ?? 0}
                      </div>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden /> {item._count?.comments ?? 0}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Paginação */}
      {meta.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm text-muted-foreground">
            Página {meta.page} de {meta.totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Próxima página"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <FeedbackDetailDialog
        open={selected !== null}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        feedbackId={selected}
        variant="user"
        onChanged={load}
      />
    </div>
  );
}
