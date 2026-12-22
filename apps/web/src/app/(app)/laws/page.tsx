'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Scale, ExternalLink, FileDown, CalendarDays, RefreshCcw,
  Loader2, AlertCircle, ScrollText, ShieldCheck, ArrowRightLeft, Clock, Bell,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FilterBar } from '@/components/ui/filter-bar';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { lawsApi } from '@/lib/api-services';
import { cn, formatDate } from '@/lib/utils';

// ── Metadados das 8 categorias fixas (espelham o backend) ──────────────
const CATEGORIES = [
  { slug: 'boas-praticas-fabricacao', label: 'Boas Práticas de Fabricação' },
  { slug: 'armazenamento-conservacao', label: 'Armazenamento e Conservação' },
  { slug: 'manipulacao-seguranca', label: 'Manipulação e Segurança dos Alimentos' },
  { slug: 'controle-qualidade', label: 'Controle de Qualidade' },
  { slug: 'rotulagem-alimentos', label: 'Rotulagem de Alimentos' },
  { slug: 'agua-higienizacao', label: 'Água e Higienização' },
  { slug: 'servicos-alimentacao', label: 'Serviços de Alimentação' },
  { slug: 'legislacao-mapa', label: 'Legislação do MAPA' },
];

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  vigente: { label: 'Vigente', className: 'bg-success/10 text-success border-success/30' },
  alterada: { label: 'Alterada', className: 'bg-amber-500/10 text-amber-500 border-amber-500/30' },
  revogada: { label: 'Revogada', className: 'bg-destructive/10 text-destructive border-destructive/30' },
  'parcialmente vigente': { label: 'Parcialmente vigente', className: 'bg-blue-500/10 text-blue-500 border-blue-500/30' },
};

const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([value, cfg]) => ({
  value, label: cfg.label,
}));

interface Law {
  id: string;
  number: string;
  title: string;
  organ: string;
  category: string;
  publishDate: string | null;
  lastUpdateDate: string | null;
  status: string;
  summary: string | null;
  objective: string | null;
  keyRequirements: string[];
  applicability: string | null;
  officialUrl: string | null;
  officialPdfUrl: string | null;
  lastVerifiedAt: string | null;
  replacedBy: { id: string; number: string; title: string } | null;
  replacedLaws?: { id: string; number: string; title: string; status: string }[];
}

export default function LawsPage() {
  const [laws, setLaws] = useState<Law[]>([]);
  const [total, setTotal] = useState(0);
  const [meta, setMeta] = useState<{ organs: string[]; years: number[] }>({ organs: [], years: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({
    category: '', organ: '', year: '', status: '', sort: 'newest',
  });
  const [selected, setSelected] = useState<Law | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchLaws = useCallback(async (searchValue: string, filterValues: Record<string, string>) => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await lawsApi.list({
        search: searchValue || undefined,
        category: filterValues.category || undefined,
        organ: filterValues.organ || undefined,
        year: filterValues.year || undefined,
        status: filterValues.status || undefined,
        sort: filterValues.sort || 'newest',
        limit: 100,
      });
      setLaws(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao carregar a biblioteca de legislação');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    lawsApi.meta()
      .then(({ data }) => setMeta({ organs: data.organs ?? [], years: data.years ?? [] }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchLaws(search, filters), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [search, filters, fetchLaws]);

  const openDetail = async (law: Law) => {
    setSelected(law);
    setDetailOpen(true);
    // Detalhe completo (inclui normas sucedidas) quando o card não o traz
    if (!law.objective) {
      try {
        const { data } = await lawsApi.getById(law.id);
        setSelected(data);
      } catch { /* mantém o resumo do card */ }
    }
  };

  const filterOptions = useMemo(() => [
    {
      key: 'category',
      label: 'Categoria',
      options: CATEGORIES.map((c) => ({ value: c.slug, label: c.label })),
    },
    {
      key: 'organ',
      label: 'Órgão',
      options: meta.organs.map((o) => ({ value: o, label: o })),
    },
    {
      key: 'year',
      label: 'Ano',
      options: meta.years.map((y) => ({ value: String(y), label: String(y) })),
    },
    { key: 'status', label: 'Status', options: STATUS_OPTIONS },
    {
      key: 'sort',
      label: 'Ordenar',
      options: [
        { value: 'newest', label: 'Mais recentes' },
        { value: 'oldest', label: 'Mais antigas' },
      ],
    },
  ], [meta]);

  const statusBadge = (status: string) => {
    const cfg = STATUS_CONFIG[status] ?? { label: status, className: 'bg-muted text-muted-foreground' };
    return <Badge variant="outline" className={cn('text-[11px] font-semibold', cfg.className)}>{cfg.label}</Badge>;
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex items-center justify-center w-11 h-11 rounded-xl gradient-brand text-white shrink-0">
            <Scale className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">LEIS — Legislação Profissional</h1>
            <p className="text-sm text-muted-foreground mt-0.5 max-w-xl">
              Biblioteca de normas sanitárias com fontes oficiais (ANVISA, Ministério da Saúde, MAPA e DOU).
              O texto completo está sempre no link oficial — o resumo aqui é institucional.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link href="/laws/novidades">
            <Button variant="outline" size="sm">
              <Bell className="h-4 w-4 mr-1.5" /> Novidades da legislação
            </Button>
          </Link>
          <span className="hidden md:flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-success" />
            <span>Fontes oficiais verificadas em {formatDate('2026-11-05')}</span>
          </span>
        </div>
      </div>

      {/* Busca + filtros */}
      <FilterBar
        searchPlaceholder="Buscar por número, título, órgão ou assunto…"
        searchValue={search}
        onSearchChange={setSearch}
        filters={filterOptions}
        filterValues={filters}
        onFilterChange={(key, value) => setFilters((prev) => ({ ...prev, [key]: value }))}
        onClear={() => {
          setSearch('');
          setFilters({ category: '', organ: '', year: '', status: '', sort: 'newest' });
        }}
      />

      {/* Resultado */}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{loading ? 'Carregando…' : `${total} norma${total === 1 ? '' : 's'} encontrada${total === 1 ? '' : 's'}`}</span>
      </div>

      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {loading && !laws.length ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : !error && laws.length === 0 ? (
        <Card>
          <CardContent className="p-10 flex flex-col items-center text-center gap-2">
            <ScrollText className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              Nenhuma norma encontrada com os filtros atuais.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className={cn('grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3', loading && 'opacity-60')}>
          {laws.map((law, i) => (
            <motion.div key={law.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3) }}>
              <Card
                className="h-full cursor-pointer transition-all hover:border-primary/50 hover:shadow-md flex flex-col"
                onClick={() => openDetail(law)}
              >
                <CardContent className="p-5 flex flex-col gap-3 h-full">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-primary">{law.number}</p>
                      <h3 className="text-sm font-semibold text-foreground leading-snug mt-1 line-clamp-2">
                        {law.title}
                      </h3>
                    </div>
                    {statusBadge(law.status)}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="px-1.5 py-0.5 rounded bg-muted font-medium">
                      {CATEGORIES.find((c) => c.slug === law.category)?.label ?? law.category}
                    </span>
                    <span>{law.organ}</span>
                  </div>

                  {law.summary && (
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 flex-1">
                      {law.summary}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" />
                      {law.publishDate ? formatDate(law.publishDate) : '—'}
                    </span>
                    {law.lastUpdateDate && (
                      <span className="flex items-center gap-1">
                        <RefreshCcw className="h-3 w-3" /> Atualizada em {formatDate(law.lastUpdateDate)}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Verificada em {law.lastVerifiedAt ? formatDate(law.lastVerifiedAt) : '—'}
                    </span>
                  </div>

                  {law.status === 'revogada' && law.replacedBy && (
                    <p className="text-[11px] px-2 py-1.5 rounded-lg bg-muted/60 flex items-start gap-1.5">
                      <ArrowRightLeft className="h-3 w-3 mt-0.5 shrink-0 text-muted-foreground" />
                      <span>
                        Substituída por <strong className="text-foreground">{law.replacedBy.number}</strong>
                      </span>
                    </p>
                  )}

                  <div className="flex items-center gap-2 mt-auto pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(law.officialUrl ?? law.officialPdfUrl ?? undefined, '_blank', 'noopener,noreferrer');
                      }}
                      disabled={!law.officialUrl && !law.officialPdfUrl}
                    >
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Fonte oficial
                    </Button>
                    {law.officialPdfUrl && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Abrir PDF oficial"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(law.officialPdfUrl ?? undefined, '_blank', 'noopener,noreferrer');
                        }}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {/* Detalhe */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-3 pr-8">
                  <div>
                    <DialogTitle className="text-base">{selected.number}</DialogTitle>
                    <DialogDescription className="text-sm font-medium text-foreground mt-0.5">
                      {selected.title}
                    </DialogDescription>
                  </div>
                  {statusBadge(selected.status)}
                </div>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <span><strong className="text-foreground">Órgão:</strong> {selected.organ}</span>
                  <span><strong className="text-foreground">Categoria:</strong>{' '}
                    {CATEGORIES.find((c) => c.slug === selected.category)?.label ?? selected.category}</span>
                  <span><strong className="text-foreground">Publicação:</strong>{' '}
                    {selected.publishDate ? formatDate(selected.publishDate) : '—'}</span>
                  {selected.lastUpdateDate && (
                    <span><strong className="text-foreground">Última atualização:</strong> {formatDate(selected.lastUpdateDate)}</span>
                  )}
                  <span><strong className="text-foreground">Fonte verificada em:</strong>{' '}
                    {selected.lastVerifiedAt ? formatDate(selected.lastVerifiedAt) : '—'}</span>
                </div>

                {selected.summary && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1">Resumo</h4>
                    <p className="text-muted-foreground leading-relaxed">{selected.summary}</p>
                  </div>
                )}

                {selected.objective && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1">Objetivo</h4>
                    <p className="text-muted-foreground leading-relaxed">{selected.objective}</p>
                  </div>
                )}

                {selected.keyRequirements?.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1">Requisitos-chave</h4>
                    <ul className="space-y-1.5">
                      {selected.keyRequirements.map((req, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-muted-foreground">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                          {req}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.applicability && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1">Aplicabilidade</h4>
                    <p className="text-muted-foreground leading-relaxed">{selected.applicability}</p>
                  </div>
                )}

                {selected.status === 'revogada' && selected.replacedBy && (
                  <p className="text-xs px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2">
                    <ArrowRightLeft className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
                    <span>
                      <strong>Norma revogada.</strong> Substituída por{' '}
                      <strong>{selected.replacedBy.number}</strong> — {selected.replacedBy.title}.
                    </span>
                  </p>
                )}
                {selected.replacedLaws && selected.replacedLaws.length > 0 && (
                  <p className="text-xs px-3 py-2 rounded-lg bg-muted/60">
                    Esta norma substituiu:{' '}
                    {selected.replacedLaws.map((l) => l.number).join('; ')}.
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => window.open(selected.officialUrl ?? selected.officialPdfUrl ?? undefined, '_blank', 'noopener,noreferrer')}
                    disabled={!selected.officialUrl && !selected.officialPdfUrl}
                  >
                    <ExternalLink className="h-4 w-4 mr-2" /> Texto oficial
                  </Button>
                  {selected.officialPdfUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(selected.officialPdfUrl ?? undefined, '_blank', 'noopener,noreferrer')}
                    >
                      <FileDown className="h-4 w-4 mr-2" /> PDF oficial
                    </Button>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground border-t pt-3">
                  O conteúdo exibido é um resumo institucional. O texto normativo completo e com
                  força legal é o publicado na fonte oficial — sempre confira o documento original.
                </p>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
