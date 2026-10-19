'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, FileSpreadsheet, Clock, CheckCircle2, AlertTriangle, ArrowRight, ChevronLeft, ChevronRight,
  FileText, Wand2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { FilterBar } from '@/components/ui/filter-bar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { useSheets, useSheetTemplates, useGenerateSheet } from '@/hooks/use-sheets';
import { MinhasPlanilhas } from '@/components/planilhas/minhas-planilhas';
import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '@/lib/api-services';
import {
  SHEET_CATEGORIES, SHEET_STATUS_LABELS, SHEET_PERIOD_LABELS,
  categoryLabel, type SheetTemplate,
} from '@/lib/sheet-types';

/** Debounce manual (padrão do projeto) — evita request por tecla. */
function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function SheetsPage() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [generateOpen, setGenerateOpen] = useState(false);
  const search = useDebouncedValue(searchInput);

  useEffect(() => { setPage(1); }, [search, category, status]);

  const { data, isLoading, error, refetch } = useSheets({
    search: search || undefined,
    category: category || undefined,
    status: status || undefined,
    page,
    limit: 10,
  });

  const sheets = data?.data ?? [];
  const meta = data?.meta;
  const summary = meta?.summary;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Planilhas</h1>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Planilhas inteligentes para UAN — temperaturas, recebimento, higienização, custos e conformidade
          </p>
        </div>
        <Button variant="gradient" onClick={() => setGenerateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" /> Nova Planilha
        </Button>
      </div>

      {/* ── Indicadores ───────────────────────────────────────────── */}
      {/* Celular: só ícones (tocar estende); desktop: cartões completos */}
      <div className="grid grid-cols-4 sm:grid-cols-2 xl:grid-cols-4 gap-2 sm:gap-4">
        <StatCard
          label="Total de planilhas"
          value={summary?.total ?? 0}
          description="ativas e encerradas"
          icon={FileSpreadsheet}
          variant="default"
          collapsible
        />
        <StatCard
          label="Pendentes"
          value={summary?.pending ?? 0}
          description={`${summary?.open ?? 0} aberta(s)`}
          icon={Clock}
          variant="warning"
          collapsible
        />
        <StatCard
          label="Preenchidas"
          value={summary?.filled ?? 0}
          description={`${summary?.closed ?? 0} encerrada(s)`}
          icon={CheckCircle2}
          variant="success"
          collapsible
        />
        <StatCard
          label="Não conformidades"
          value={summary?.nonConformities ?? 0}
          description={summary?.withAlerts ? `${summary.withAlerts} planilha(s) com alertas` : 'sem alertas'}
          icon={AlertTriangle}
          variant="destructive"
          collapsible
        />
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <FilterBar
            searchPlaceholder="Buscar planilhas (nome, unidade, responsável)..."
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            filters={[
              {
                key: 'category',
                label: 'Categoria',
                options: SHEET_CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
              },
              {
                key: 'status',
                label: 'Status',
                options: [
                  { value: 'OPEN', label: 'Aberta' },
                  { value: 'CLOSED', label: 'Encerrada' },
                  { value: 'ARCHIVED', label: 'Arquivada' },
                ],
              },
            ]}
            filterValues={{ category, status }}
            onFilterChange={(key, value) => {
              if (key === 'category') setCategory(value);
              if (key === 'status') setStatus(value);
            }}
            onClear={() => { setSearchInput(''); setCategory(''); setStatus(''); }}
          />

          {isLoading && (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          )}

          {error && (
            <ErrorState
              title="Erro ao carregar planilhas"
              message={(error as any)?.response?.data?.message ?? 'Tente novamente.'}
              onRetry={() => refetch()}
            />
          )}

          {!isLoading && !error && sheets.length === 0 && (
            <EmptyState
              title="Nenhuma planilha encontrada"
              description="Gere a primeira planilha a partir de um dos 28 modelos disponíveis."
              icon={FileSpreadsheet}
              action={{ label: 'Gerar planilha', onClick: () => setGenerateOpen(true) }}
            />
          )}

          {!isLoading && !error && sheets.length > 0 && (
            <>
              {/* ── Tabela (desktop/tablet) ─────────────────────────── */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2.5 pr-3 font-medium">Planilha</th>
                      <th className="py-2.5 pr-3 font-medium">Categoria</th>
                      <th className="py-2.5 pr-3 font-medium">Unidade</th>
                      <th className="py-2.5 pr-3 font-medium">Período</th>
                      <th className="py-2.5 pr-3 font-medium">Responsável</th>
                      <th className="py-2.5 pr-3 font-medium">Status</th>
                      <th className="py-2.5 pr-3 font-medium">Preench.</th>
                      <th className="py-2.5 pr-3 font-medium">NC</th>
                      <th className="py-2.5 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {sheets.map((sheet) => (
                      <tr
                        key={sheet.id}
                        onClick={() => router.push(`/sheets/${sheet.id}`)}
                        className="border-b border-border/60 cursor-pointer hover:bg-muted/40 transition-colors"
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-1.5 flex-wrap font-medium text-foreground">
                            {sheet.name}
                            {sheet.demo && <Badge variant="destructive">SIMULAÇÃO</Badge>}
                          </div>
                          <div className="text-xs text-muted-foreground">v{sheet.version}</div>
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">{categoryLabel(sheet.category)}</td>
                        <td className="py-3 pr-3 text-muted-foreground">{sheet.unitName ?? '—'}</td>
                        <td className="py-3 pr-3 text-muted-foreground">
                          {new Date(sheet.referenceDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">{sheet.responsibleName ?? '—'}</td>
                        <td className="py-3 pr-3">
                          <Badge
                            variant={sheet.status === 'OPEN' ? 'success' : sheet.status === 'CLOSED' ? 'warning' : 'ghost'}
                          >
                            {SHEET_STATUS_LABELS[sheet.status]}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">
                          {sheet.meta?.progressPercent ?? 0}%
                        </td>
                        <td className="py-3 pr-3">
                          {sheet.meta?.nonConformityCount ? (
                            <Badge variant="destructive">{sheet.meta.nonConformityCount}</Badge>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <ArrowRight className="h-4 w-4 inline text-muted-foreground" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ── Cartões (celular) ───────────────────────────────── */}
              <div className="md:hidden space-y-2">
                {sheets.map((sheet) => (
                  <button
                    key={sheet.id}
                    onClick={() => router.push(`/sheets/${sheet.id}`)}
                    className="w-full text-left rounded-lg border border-border p-3 bg-background hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground truncate">{sheet.name}</span>
                      <Badge
                        variant={sheet.status === 'OPEN' ? 'success' : sheet.status === 'CLOSED' ? 'warning' : 'ghost'}
                      >
                        {SHEET_STATUS_LABELS[sheet.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {categoryLabel(sheet.category)}
                      {sheet.unitName ? ` · ${sheet.unitName}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(sheet.referenceDate).toLocaleDateString('pt-BR')}
                      {sheet.responsibleName ? ` · ${sheet.responsibleName}` : ''}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                      <span>Preench.: {sheet.meta?.progressPercent ?? 0}%</span>
                      <span>NC: {sheet.meta?.nonConformityCount ?? 0}</span>
                      {sheet.demo && <Badge variant="destructive">SIMULAÇÃO</Badge>}
                      <ArrowRight className="h-4 w-4 ml-auto text-muted-foreground" />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* ── Paginação ─────────────────────────────────────────── */}
          {!!meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>
                {meta.total} planilha(s) — página {meta.page} de {meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-4 w-4" /> Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Planilhas geradas e salvas (Gerar Planilha Pronta) ─────── */}
      <MinhasPlanilhas />

      <GenerateSheetModal open={generateOpen} onOpenChange={setGenerateOpen} />
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Modal de geração (um clique)
// ─────────────────────────────────────────────────────────────────────

function GenerateSheetModal({
  open, onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { data: catalog } = useSheetTemplates();
  const generate = useGenerateSheet();

  const [templateId, setTemplateId] = useState('');
  const [mode, setMode] = useState<'blank' | 'filled'>('filled');
  const [demo, setDemo] = useState(false);
  const [referenceDate, setReferenceDate] = useState('');
  const [referenceEndAt, setReferenceEndAt] = useState('');
  const [period, setPeriod] = useState('custom');
  const [clientId, setClientId] = useState('');
  const [unitName, setUnitName] = useState('');
  const [responsibleName, setResponsibleName] = useState('');

  const { data: clientsData } = useQuery({
    queryKey: ['clients', 'all'],
    queryFn: async () => {
      const { data } = await clientsApi.getAll({ limit: 100 });
      return data;
    },
    enabled: open,
  });
  const clients = clientsData?.data ?? [];

  const templates = catalog?.templates ?? [];
  const selected: SheetTemplate | undefined = templates.find((t) => t.id === templateId);

  const handleGenerate = async () => {
    if (!selected || !referenceDate) return;
    const result = await generate.mutateAsync({
      templateId: selected.id,
      referenceDate,
      mode,
      ...(mode === 'filled' && demo ? { demo: true } : {}),
      ...(referenceEndAt ? { referenceEndAt } : {}),
      period,
      ...(clientId ? { clientId } : {}),
      ...(unitName ? { unitName } : {}),
      ...(responsibleName ? { responsibleName } : {}),
    });
    onOpenChange(false);
    resetForm();
    router.push(`/sheets/${result.id}`);
  };

  const resetForm = () => {
    setTemplateId('');
    setMode('filled');
    setDemo(false);
    setReferenceDate('');
    setReferenceEndAt('');
    setPeriod('custom');
    setClientId('');
    setUnitName('');
    setResponsibleName('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Gerador Inteligente de Planilhas Sanitárias</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Modelo *</label>
            <select
              className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm mt-1"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
            >
              <option value="">Selecione o modelo…</option>
              {SHEET_CATEGORIES.map((cat) => (
                <optgroup key={cat.id} label={cat.label}>
                  {templates
                    .filter((t) => t.category === cat.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                </optgroup>
              ))}
            </select>
            {selected && (
              <p className="text-xs text-muted-foreground mt-1.5">{selected.description}</p>
            )}
          </div>

          {selected && (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Modo de geração *</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => { setMode('blank'); setDemo(false); }}
                    className={`rounded-md border px-3 py-2 text-left transition-colors ${
                      mode === 'blank'
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-border bg-background hover:border-muted-foreground/40'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <FileText className="h-4 w-4" /> Em branco
                    </span>
                    <span className="block text-[11px] text-muted-foreground mt-0.5 leading-snug">
                      Estrutura completa com datas, parâmetros e instruções; campos de medição vazios.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('filled')}
                    className={`rounded-md border px-3 py-2 text-left transition-colors ${
                      mode === 'filled'
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-border bg-background hover:border-muted-foreground/40'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <Wand2 className="h-4 w-4" /> Preenchida
                    </span>
                    <span className="block text-[11px] text-muted-foreground mt-0.5 leading-snug">
                      Preenche datas, responsável e limites deriváveis; medições exigem dado real.
                    </span>
                  </button>
                </div>
              </div>

              {mode === 'filled' && (
                <label className="flex items-start gap-2 rounded-md border border-dashed border-border px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demo}
                    onChange={(e) => setDemo(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-xs leading-snug">
                    <span className="font-medium">Exemplo demonstrativo (SIMULAÇÃO)</span>{' '}
                    <span className="text-muted-foreground">
                      — preenche medições com valores de exemplo e marca o documento como
                      “SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL”.
                    </span>
                  </span>
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Data de referência *</label>
                  <input
                    type="date"
                    className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                    value={referenceDate}
                    onChange={(e) => setReferenceDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Data final (opcional)</label>
                  <input
                    type="date"
                    className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                    value={referenceEndAt}
                    onChange={(e) => setReferenceEndAt(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Período</label>
                <select
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                >
                  {selected.periods.map((p) => (
                    <option key={p} value={p}>{SHEET_PERIOD_LABELS[p] ?? p}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Unidade (cliente){selected.unitRequired ? ' *' : ''}
                  </label>
                  <select
                    className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                  >
                    <option value="">—</option>
                    {clients.map((c: any) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Ou nome da unidade</label>
                  <input
                    type="text"
                    className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                    placeholder="Ex.: Cozinha Central — Matriz"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Responsável pelo preenchimento{selected.responsibleRequired ? ' *' : ''}
                </label>
                <input
                  type="text"
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                  placeholder="Nome do responsável"
                  value={responsibleName}
                  onChange={(e) => setResponsibleName(e.target.value)}
                />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="gradient"
            disabled={!selected || !referenceDate || generate.isPending}
            onClick={handleGenerate}
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5" /> Gerar planilha
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
