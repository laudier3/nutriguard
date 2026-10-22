'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  MessageSquareHeart, Inbox, Timer, CheckCircle2, Star, ThumbsUp, Sparkles,
  ChevronLeft, ChevronRight, Lightbulb,
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts';
import { toast } from 'sonner';
import { adminFeedbackApi } from '@/lib/api-services';
import {
  FEEDBACK_CATEGORY_LABELS, FEEDBACK_STATUS_LABELS, FEEDBACK_STATUS_VARIANTS,
  FEEDBACK_PRIORITY_LABELS, FEEDBACK_PRIORITY_VARIANTS,
} from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { ChartWrapper } from '@/components/ui/chart-wrapper';
import { FilterBar } from '@/components/ui/filter-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { FeedbackDetailDialog } from '@/components/feedback/feedback-detail-dialog';

const COLORS = { created: '#059669', completed: '#0d9488' };

const STATUS_OPTIONS = ['RECEIVED', 'IN_ANALYSIS', 'PLANNED', 'IN_DEVELOPMENT', 'COMPLETED', 'REJECTED'];
const CATEGORY_OPTIONS = ['SUGGESTION', 'BUG', 'COMPLAINT', 'PRAISE'];
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

/** Painel administrativo do feedback (SUPER_ADMIN): analytics + triagem. */
export default function AdminFeedbackPage() {
  const [stats, setStats] = useState<any>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);

  const [ai, setAi] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      const { data } = await adminFeedbackApi.stats();
      setStats(data);
      setStatsError(null);
    } catch (err: any) {
      setStatsError(err?.response?.data?.message ?? 'Falha ao carregar as estatísticas.');
    }
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminFeedbackApi.list({
        search: search || undefined,
        status: status || undefined,
        category: category || undefined,
        priority: priority || undefined,
        page,
        limit: 15,
      });
      setItems(data.data ?? []);
      setMeta(data.meta ?? { page: 1, totalPages: 1, total: 0 });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao carregar os feedbacks.');
    } finally {
      setLoading(false);
    }
  }, [search, status, category, priority, page]);

  useEffect(() => { loadStats(); }, [loadStats]);

  useEffect(() => {
    const timer = setTimeout(loadList, 300);
    return () => clearTimeout(timer);
  }, [loadList]);

  const handleAi = async () => {
    setAiLoading(true);
    setAi(null);
    try {
      const { data } = await adminFeedbackApi.aiInsights();
      setAi(data);
      loadList();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha na análise de IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const chartData = (stats?.timeSeries ?? []).map((d: any) => ({
    ...d,
    label: new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
  }));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Feedback</h1>
          <p className="text-sm text-muted-foreground">
            Sugestões, bugs, reclamações e elogios dos usuários
          </p>
        </div>
        <Button type="button" variant="outline" onClick={handleAi} disabled={aiLoading}>
          {aiLoading ? <Sparkles className="h-4 w-4 animate-pulse" /> : <Sparkles className="h-4 w-4" />}
          Análise com IA
        </Button>
      </div>

      {/* ── Indicadores ─────────────────────────────────────────── */}
      {statsError ? (
        <ErrorState title="Erro" message={statsError} />
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            <StatCard label="Total" value={String(stats.total)} icon={MessageSquareHeart} />
            <StatCard label="Novos (7 dias)" value={String(stats.newLast7Days)} icon={Inbox} variant="info" />
            <StatCard label="Em aberto" value={String(stats.open)} icon={Timer} variant="warning" />
            <StatCard label="Concluídos" value={String(stats.completed)} icon={CheckCircle2} variant="success" />
            <StatCard
              label="Satisfação média"
              value={stats.avgSatisfaction == null ? '—' : `${stats.avgSatisfaction}/5`}
              description={`${stats.satisfactionCount} avaliações`}
              icon={Star}
            />
            <StatCard label="Votos" value={String(stats.totalVotes)} icon={ThumbsUp} />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {/* Série temporal */}
            <div className="lg:col-span-2">
              <ChartWrapper title="Evolução (30 dias)" description="Feedbacks criados e concluídos por dia">
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--popover)',
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="created" name="Criados" stroke={COLORS.created} fill={COLORS.created} fillOpacity={0.15} />
                    <Area type="monotone" dataKey="completed" name="Concluídos" stroke={COLORS.completed} fill={COLORS.completed} fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartWrapper>
            </div>

            {/* Distribuição por status + satisfação */}
            <div className="space-y-4">
              <Card>
                <CardHeader><CardTitle className="text-sm">Por status</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {stats.byStatus.map((row: any) => (
                    <div key={row.status} className="flex items-center gap-2 text-xs">
                      <span className="w-32 flex-shrink-0 text-muted-foreground">{FEEDBACK_STATUS_LABELS[row.status]}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full gradient-brand"
                          style={{ width: `${stats.total ? Math.round((row.count / stats.total) * 100) : 0}%` }}
                        />
                      </div>
                      <span className="w-6 text-right font-semibold text-foreground">{row.count}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {stats.satisfactionDistribution.length > 0 && (
                <Card>
                  <CardHeader><CardTitle className="text-sm">Satisfação</CardTitle></CardHeader>
                  <CardContent className="flex items-end justify-around gap-2">
                    {stats.satisfactionDistribution.map((row: any) => (
                      <div key={row.satisfaction} className="flex flex-col items-center gap-1">
                        <span className="text-sm font-semibold text-foreground">{row.count}</span>
                        <div
                          className="w-6 rounded-t-md gradient-brand"
                          style={{ height: `${Math.max(6, row.count * 14)}px` }}
                        />
                        <span className="flex text-[10px] text-amber-500">
                          {row.satisfaction}<Star className="h-2.5 w-2.5 fill-amber-400" aria-hidden />
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          {/* Top sugestões + agrupamento por IA */}
          {stats.topSuggestions.length > 0 && (
            <Card className="mt-4">
              <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Lightbulb className="h-4 w-4 text-primary" /> Sugestões mais votadas (públicas)</CardTitle></CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {stats.topSuggestions.map((s: any) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelected(s.id)}
                    className="rounded-xl border border-border bg-muted/30 p-3 text-left transition-colors hover:bg-accent"
                  >
                    <p className="line-clamp-2 text-sm font-medium text-foreground">{s.title}</p>
                    <p className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{FEEDBACK_STATUS_LABELS[s.status]}</span>
                      <span className="flex items-center gap-1"><ThumbsUp className="h-3 w-3" /> {s._count?.votes}</span>
                    </p>
                  </button>
                ))}
              </CardContent>
            </Card>
          )}

          {/* ── Resultado da IA (sugestões apenas — nada é aplicado) ── */}
          {ai && (
            <Card className="mt-4 border-primary/30">
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" /> Sugestões da IA
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Grupos de feedbacks semelhantes</p>
                  {ai.groups.length === 0 && <p className="text-sm text-muted-foreground">Nenhum grupo identificado.</p>}
                  {ai.groups.map((g: any, i: number) => (
                    <div key={i} className="rounded-xl border border-border p-3">
                      <p className="text-sm font-semibold text-foreground">{g.label} <span className="text-xs font-normal text-muted-foreground">({g.feedbackIds.length} itens)</span></p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{g.rationale}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {g.feedbackIds.map((id: string) => (
                          <Button key={id} type="button" size="sm" variant="outline" onClick={() => setSelected(id)}>
                            {id.slice(0, 8)}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Prioridades sugeridas</p>
                  {ai.priorities.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma sugestão de prioridade.</p>}
                  {ai.priorities.map((p: any, i: number) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5">
                      <button type="button" onClick={() => setSelected(p.feedbackId)} className="min-w-0 flex-1 text-left">
                        <p className="truncate text-sm font-medium text-foreground">{p.feedbackId.slice(0, 8)}</p>
                        <p className="truncate text-xs text-muted-foreground">{p.rationale}</p>
                      </button>
                      <Badge variant={FEEDBACK_PRIORITY_VARIANTS[p.priority] ?? 'info'}>{FEEDBACK_PRIORITY_LABELS[p.priority]}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      )}

      {/* ── Tabela de triagem ─────────────────────────────────────── */}
      <div className="mt-6">
        <FilterBar
          searchPlaceholder="Buscar por título ou descrição..."
          searchValue={search}
          onSearchChange={setSearch}
          filters={[
            { key: 'status', label: 'Status', options: STATUS_OPTIONS.map((s) => ({ value: s, label: FEEDBACK_STATUS_LABELS[s] })) },
            { key: 'category', label: 'Categoria', options: CATEGORY_OPTIONS.map((c) => ({ value: c, label: FEEDBACK_CATEGORY_LABELS[c] })) },
            { key: 'priority', label: 'Prioridade', options: PRIORITY_OPTIONS.map((p) => ({ value: p, label: FEEDBACK_PRIORITY_LABELS[p] })) },
          ]}
          filterValues={{ status, category, priority }}
          onFilterChange={(key, value) => {
            if (key === 'status') setStatus(value);
            if (key === 'category') setCategory(value);
            if (key === 'priority') setPriority(value);
            setPage(1);
          }}
        />

        <div className="mt-3 overflow-x-auto">
          {loading ? (
            <Skeleton className="h-64 w-full rounded-2xl" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Feedback</TableHead>
                  <TableHead>Autor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead className="text-center">Votos</TableHead>
                  <TableHead className="text-center">Coment.</TableHead>
                  <TableHead>Data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                      Nenhum feedback encontrado com esses filtros.
                    </TableCell>
                  </TableRow>
                )}
                {items.map((item) => (
                  <TableRow key={item.id} className="cursor-pointer hover:bg-accent/50" onClick={() => setSelected(item.id)}>
                    <TableCell className="max-w-[340px]">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{item.title}</p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <Badge variant="outline" size="sm">{FEEDBACK_CATEGORY_LABELS[item.category] ?? item.category}</Badge>
                            {item.kind === 'REVIEW' && <Badge variant="info" size="sm">Avaliação</Badge>}
                            {item.isPublic && <Badge variant="success" size="sm">Público</Badge>}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm text-foreground">{item.author?.name ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">{item.company?.name ?? 'Sem empresa'}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={FEEDBACK_STATUS_VARIANTS[item.status] ?? 'outline'} size="sm">
                        {FEEDBACK_STATUS_LABELS[item.status] ?? item.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={FEEDBACK_PRIORITY_VARIANTS[item.priority] ?? 'info'} size="sm">
                        {FEEDBACK_PRIORITY_LABELS[item.priority] ?? item.priority}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center text-muted-foreground">{item._count?.votes ?? 0}</TableCell>
                    <TableCell className="text-center text-muted-foreground">{item._count?.comments ?? 0}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {meta.totalPages > 1 && (
            <div className="mt-3 flex items-center justify-center gap-3">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Página anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-muted-foreground">Página {meta.page} de {meta.totalPages} ({meta.total} feedbacks)</span>
              <Button type="button" variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Próxima página">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      <FeedbackDetailDialog
        open={selected !== null}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        feedbackId={selected}
        variant="admin"
        onChanged={() => { loadList(); loadStats(); }}
      />
    </div>
  );
}
