'use client';

/**
 * Faturas da plataforma (admin) — somente LEITURA. O status vem do Stripe
 * via webhooks; esta tela nunca altera estado de pagamento.
 */

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Receipt, Loader2, Search, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorState } from '@/components/ui/error-state';
import { adminApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  PAID: 'Paga',
  VOID: 'Cancelada',
  UNCOLLECTIBLE: 'Incobrável',
};

function statusBadge(status: string) {
  const colors: Record<string, string> = {
    PENDING: 'bg-amber-500/10 text-amber-600',
    PAID: 'bg-emerald-500/10 text-emerald-600',
    VOID: 'bg-muted text-muted-foreground',
    UNCOLLECTIBLE: 'bg-red-500/10 text-red-600',
  };
  return cn(
    'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
    colors[status] || 'bg-muted text-muted-foreground',
  );
}

export default function AdminInvoicesPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getInvoices({
        page,
        limit: 10,
        status: status || undefined,
        search: search || undefined,
      });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const meta = data?.meta;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Faturas</h1>
        <p className="text-muted-foreground mt-1">
          Gestão de cobranças da plataforma — somente leitura; o status vem do Stripe via webhooks.
        </p>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9 w-64"
            placeholder="Buscar por número da fatura"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
        >
          <option value="">Todos os status</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <Button variant="outline" size="sm" onClick={fetchData} disabled={loading}>
          <RefreshCw className={cn('h-4 w-4 mr-1.5', loading && 'animate-spin')} />
          Atualizar
        </Button>
      </div>

      {error && <ErrorState title="Erro ao carregar" message={error} onRetry={fetchData} />}

      {!error && (
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
            ) : (data?.data?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left font-medium px-4 py-3">Número</th>
                      <th className="text-left font-medium px-4 py-3">Empresa</th>
                      <th className="text-left font-medium px-4 py-3">Plano</th>
                      <th className="text-right font-medium px-4 py-3">Valor</th>
                      <th className="text-left font-medium px-4 py-3">Vencimento</th>
                      <th className="text-left font-medium px-4 py-3">Pago em</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map((inv: any) => (
                      <tr key={inv.id} className="border-b border-border/60 hover:bg-muted/40">
                        <td className="px-4 py-3 font-medium">{inv.number}</td>
                        <td className="px-4 py-3">{inv.company?.name ?? '—'}</td>
                        <td className="px-4 py-3">{inv.subscription?.plan?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-right">{formatCurrency(inv.amount)}</td>
                        <td className="px-4 py-3">{inv.dueDate ? formatDate(inv.dueDate) : '—'}</td>
                        <td className="px-4 py-3">{inv.paidAt ? formatDate(inv.paidAt) : '—'}</td>
                        <td className="px-4 py-3">{statusBadge(inv.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Paginação */}
                {meta && meta.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                    <p className="text-sm text-muted-foreground">
                      {meta.total} fatura(s) · página {meta.page} de {meta.totalPages}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={meta.page <= 1} onClick={() => setPage((p) => p - 1)}>
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" disabled={meta.page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <Receipt className="h-10 w-10 mb-2 opacity-40" />
                <p className="text-sm">Nenhuma fatura encontrada</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
