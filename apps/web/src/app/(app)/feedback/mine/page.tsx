'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, MessageSquare, ThumbsUp, Bell, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';
import { feedbackApi } from '@/lib/api-services';
import {
  FEEDBACK_CATEGORY_LABELS, FEEDBACK_CATEGORY_ICONS,
  FEEDBACK_STATUS_LABELS, FEEDBACK_STATUS_VARIANTS,
  FEEDBACK_PRIORITY_LABELS, FEEDBACK_PRIORITY_VARIANTS,
} from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FeedbackFormDialog } from '@/components/feedback/feedback-form-dialog';
import { FeedbackDetailDialog } from '@/components/feedback/feedback-detail-dialog';

interface Preferences {
  feedbackReplyNotifications: boolean;
  feedbackStatusNotifications: boolean;
}

/** Acompanhamento dos próprios feedbacks + preferências de notificação. */
export default function MyFeedbackPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [prefs, setPrefs] = useState<Preferences | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await feedbackApi.mine({ search: search || undefined, page, limit: 10 });
      setItems(data.data ?? []);
      setMeta(data.meta ?? { page: 1, totalPages: 1, total: 0 });
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Falha ao carregar seus feedbacks.');
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN') return;
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load, user]);

  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN') return;
    feedbackApi.getPreferences()
      .then(({ data }: any) => setPrefs(data))
      .catch(() => setPrefs(null));
  }, [user]);

  // Sistema de feedback exclusivo do administrador do SaaS
  useEffect(() => {
    if (!isLoading && user && user.role !== 'SUPER_ADMIN') {
      router.replace('/dashboard');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user || user.role !== 'SUPER_ADMIN') {
    return <div className="mx-auto max-w-4xl text-muted-foreground">Carregando...</div>;
  }

  const togglePref = async (key: keyof Preferences) => {
    if (!prefs) return;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next); // otimista
    try {
      await feedbackApi.updatePreferences({ [key]: next[key] });
    } catch {
      setPrefs(prefs); // reverte em caso de falha
      toast.error('Falha ao salvar a preferência.');
    }
  };

  const PrefToggle = ({ label, description, checked, onChange }: {
    label: string; description: string; checked: boolean; onChange: () => void;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-accent/50"
    >
      <span>
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
      <span
        className={cn(
          'relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors',
          checked ? 'bg-primary' : 'bg-muted',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </span>
    </button>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Meus feedbacks"
        description="Acompanhe o andamento das suas sugestões, bugs e elogios"
      >
        <Button variant="gradient" onClick={() => setFormOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Novo feedback
        </Button>
      </PageHeader>

      {/* Preferências de notificação */}
      <div className="mb-6 rounded-2xl border border-border bg-muted/30 p-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
          <Bell className="h-4 w-4 text-primary" aria-hidden /> Notificações
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {prefs && (
            <>
              <PrefToggle
                label="Respostas do time"
                description="Avise quando alguém responder meu feedback"
                checked={prefs.feedbackReplyNotifications}
                onChange={() => togglePref('feedbackReplyNotifications')}
              />
              <PrefToggle
                label="Mudanças de status"
                description="Avise quando o status do feedback mudar"
                checked={prefs.feedbackStatusNotifications}
                onChange={() => togglePref('feedbackStatusNotifications')}
              />
            </>
          )}
        </div>
      </div>

      <FilterBar
        searchPlaceholder="Buscar nos meus feedbacks..."
        searchValue={search}
        onSearchChange={setSearch}
      />

      <div className="mt-4">
        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
          </div>
        ) : error ? (
          <ErrorState title="Erro ao carregar" message={error} />
        ) : items.length === 0 ? (
          <EmptyState
            title="Você ainda não enviou feedback"
            description="Compartilhe sua primeira ideia ou reporte um problema — leva menos de um minuto."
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
                          <Badge variant={FEEDBACK_PRIORITY_VARIANTS[item.priority] ?? 'info'}>
                            {FEEDBACK_PRIORITY_LABELS[item.priority] ?? item.priority}
                          </Badge>
                          {item.isPublic && <Badge variant="success">Público</Badge>}
                        </div>
                        <h3 className="font-semibold text-foreground">{item.title}</h3>
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Enviado em {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                          {item.assignedTo?.name && <> • Responsável: {item.assignedTo.name}</>}
                        </p>
                      </div>
                      <div className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <ThumbsUp className="h-3.5 w-3.5" aria-hidden /> {item._count?.votes ?? 0}
                        </span>
                        <span className="flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden /> {item._count?.comments ?? 0}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-center gap-3">
            <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Página anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm text-muted-foreground">Página {meta.page} de {meta.totalPages}</span>
            <Button type="button" variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Próxima página">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <FeedbackFormDialog open={formOpen} onOpenChange={setFormOpen} />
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
