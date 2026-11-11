'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, TrendingUp, Phone, Mail, DollarSign, User, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { crmApi } from '@/lib/api-services';
import { cn, formatCurrency, getInitials } from '@/lib/utils';

const STAGE_LABELS: Record<string, string> = {
  LEAD: 'Lead', CONTACTED: 'Contatado', QUALIFIED: 'Qualificado',
  PROPOSAL: 'Proposta', NEGOTIATION: 'Negociação', WON: 'Ganho', LOST: 'Perdido',
};

const STAGE_COLORS: Record<string, string> = {
  LEAD: 'bg-blue-500', CONTACTED: 'bg-violet-500', QUALIFIED: 'bg-amber-500',
  PROPOSAL: 'bg-orange-500', NEGOTIATION: 'bg-rose-500', WON: 'bg-emerald-500', LOST: 'bg-slate-500',
};

const STAGE_ORDER = ['LEAD', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON'];

export default function CrmPage() {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<'funnel' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');

  const [leads, setLeads] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [funnel, setFunnel] = useState<any[]>([]);
  const [funnelLoading, setFunnelLoading] = useState(false);

  const [page, setPage] = useState(1);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await crmApi.getLeads({
        page, limit: 20,
        search: search || undefined,
        stage: stageFilter || undefined,
      });
      setLeads(data.data || []);
      setMeta(data.meta);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar leads');
    } finally {
      setLoading(false);
    }
  }, [page, search, stageFilter]);

  const fetchFunnel = useCallback(async () => {
    setFunnelLoading(true);
    try {
      const { data } = await crmApi.getFunnel();
      setFunnel(data || []);
    } catch {
      // Silent — funnel is optional
    } finally {
      setFunnelLoading(false);
    }
  }, []);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);
  useEffect(() => { if (viewMode === 'funnel') fetchFunnel(); }, [viewMode, fetchFunnel]);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div><h1 className="text-2xl sm:text-3xl font-bold text-foreground">CRM</h1><p className="text-muted-foreground mt-1">Gerencie leads e pipeline de vendas</p></div>
        <div className="flex gap-2 flex-wrap">
          <Button variant={viewMode === 'list' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('list')}>Lista</Button>
          <Button variant={viewMode === 'funnel' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('funnel')}>Funil</Button>
          <Button variant="gradient" size="sm" onClick={() => router.push('/crm/new')}>
            <Plus className="h-4 w-4 mr-2" /> Novo Lead
          </Button>
        </div>
      </div>

      {/* Funnel View */}
      {viewMode === 'funnel' && (
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-foreground mb-6">Pipeline de Vendas</h3>
            {funnelLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : (
              <div className="space-y-2">
                {STAGE_ORDER.map((stage, i) => {
                  const stageData = funnel.find((f: any) => f.stage === stage) || { count: 0, value: 0 };
                  const count = stageData.count || 0;
                  const value = stageData.value || 0;
                  const maxCount = Math.max(...funnel.map((f: any) => f.count || 0), 1);
                  const width = (count / maxCount) * 100;
                  return (
                    <div key={stage} className="flex items-center gap-3">
                      <span className="text-xs font-medium text-muted-foreground w-24 text-right">{STAGE_LABELS[stage]}</span>
                      <div className="flex-1 h-8 bg-muted rounded-lg overflow-hidden">
                        <motion.div initial={{ width: 0 }} animate={{ width: `${width}%` }} transition={{ duration: 0.5, delay: i * 0.08 }}
                          className={cn('h-full rounded-lg flex items-center justify-end px-3', STAGE_COLORS[stage])}>
                          <span className="text-white text-xs font-bold">{count}</span>
                        </motion.div>
                      </div>
                      {value > 0 && <span className="text-xs text-muted-foreground w-20 text-right">{formatCurrency(value)}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Quick Stats */}
      {funnel.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {funnel.filter((f: any) => f.stage !== 'WON' && f.stage !== 'LOST').slice(0, 4).map((f: any) => (
            <Card key={f.stage}>
              <CardContent className="p-4 text-center">
                <div className={cn('inline-flex items-center justify-center w-8 h-8 rounded-lg mb-2 text-white', STAGE_COLORS[f.stage] || 'bg-muted')}>
                  <span className="text-xs font-bold">{f.count || 0}</span>
                </div>
                <p className="text-xs text-muted-foreground">{STAGE_LABELS[f.stage]}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar leads..." className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            {['', ...STAGE_ORDER, 'LOST'].map((s) => (
              <Button key={s} variant={stageFilter === s ? 'default' : 'outline'} size="sm" onClick={() => { setStageFilter(s); setPage(1); }}>
                {s === '' ? 'Todos' : STAGE_LABELS[s]}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Loading */}
      {loading && <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}

      {/* Error */}
      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div><p className="text-sm font-medium text-destructive">Erro ao carregar</p><p className="text-sm text-muted-foreground">{error}</p></div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchLeads}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {/* Empty */}
      {!loading && !error && leads.length === 0 && (
        <Card>
          <CardContent className="p-12 flex flex-col items-center text-center">
            <TrendingUp className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-sm font-medium">Nenhum lead encontrado</p>
            <p className="text-sm text-muted-foreground mt-1">{search || stageFilter ? 'Tente alterar os filtros.' : 'Crie seu primeiro lead.'}</p>
          </CardContent>
        </Card>
      )}

      {/* Leads List */}
      {!loading && !error && leads.length > 0 && (
        <>
          <div className="space-y-2">
            {leads.map((lead, i) => (
              <motion.div key={lead.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/crm/leads/${lead.id}`)}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center justify-center w-10 h-10 rounded-xl gradient-brand text-white text-sm font-bold">{getInitials(lead.name)}</div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground">{lead.name}</h3>
                          <span className={cn('text-xs px-1.5 py-0.5 rounded-full text-white', STAGE_COLORS[lead.stage] || 'bg-muted')}>
                            {STAGE_LABELS[lead.stage] || lead.stage}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          {lead.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {lead.email}</span>}
                          {lead.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {lead.phone}</span>}
                          {lead.assignedTo?.name && <span className="flex items-center gap-1"><User className="h-3 w-3" /> {lead.assignedTo.name}</span>}
                        </div>
                      </div>
                      {lead.value > 0 && <span className="text-sm font-bold text-foreground">{formatCurrency(lead.value)}</span>}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Página {meta.page} de {meta.totalPages} · {meta.total} leads</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
