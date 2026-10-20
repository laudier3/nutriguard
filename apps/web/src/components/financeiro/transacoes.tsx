'use client';

/**
 * Histórico de transações — pagamentos e reembolsos reais com filtros de
 * período/método/status e paginação. Mobile: linhas viram cards empilhados.
 */

import { useState } from 'react';
import { Loader2, Receipt, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/ui/empty-state';
import { subscriptionsApi } from '@/lib/api-services';
import { formatCurrency } from '@/lib/utils';
import { StatusBadge, methodLabel, formatDateTime } from './shared';

const PERIODS = [
  { value: '', label: 'Todo o período' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: 'month', label: 'Este mês' },
  { value: 'year', label: 'Este ano' },
];

const METHODS = [
  { value: '', label: 'Todos os métodos' },
  { value: 'card', label: 'Cartão' },
  { value: 'pix', label: 'Pix' },
  { value: 'boleto', label: 'Boleto' },
];

const STATUSES = [
  { value: 'all', label: 'Todos os status' },
  { value: 'APPROVED', label: 'Aprovado' },
  { value: 'PENDING', label: 'Pendente' },
  { value: 'IN_PROCESS', label: 'Em processamento' },
  { value: 'REJECTED', label: 'Recusado' },
  { value: 'REFUNDED', label: 'Reembolsado' },
  { value: 'CANCELLED', label: 'Cancelado' },
];

export function TransacoesTab() {
  const [period, setPeriod] = useState('');
  const [method, setMethod] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = async (p = page, filters = { period, method, status }) => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await subscriptionsApi.getFinanceTransactions({
        period: filters.period || undefined,
        method: filters.method || undefined,
        status: filters.status === 'all' ? undefined : filters.status,
        page: String(p),
        pageSize: '20',
      });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível carregar o histórico.');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (filters: Partial<{ period: string; method: string; status: string }>) => {
    const next = { period, method, status, ...filters };
    setPeriod(next.period);
    setMethod(next.method);
    setStatus(next.status);
    setPage(1);
    fetch(1, next);
  };

  const changePage = (p: number) => {
    setPage(p);
    fetch(p);
  };

  const pagination = data?.pagination;

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
                value={period}
                onChange={(e) => applyFilters({ period: e.target.value })}
              >
                {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
              <select
                className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
                value={method}
                onChange={(e) => applyFilters({ method: e.target.value })}
              >
                {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              <select
                className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
                value={status}
                onChange={(e) => applyFilters({ status: e.target.value })}
              >
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <Button variant="outline" size="sm" onClick={() => fetch(page)} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span className="ml-1.5">Buscar</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* Tabela (desktop) */}
      <div className="hidden md:block">
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Método</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Fatura</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.items ?? []).map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-muted-foreground whitespace-nowrap">{formatDateTime(t.date)}</TableCell>
                    <TableCell>
                      <span className="font-medium text-foreground">{t.description}</span>
                      {t.planName && <span className="block text-xs text-muted-foreground">{t.planName}</span>}
                    </TableCell>
                    <TableCell className={t.status === 'REFUNDED' ? 'text-destructive' : 'font-semibold text-foreground'}>
                      {t.status === 'REFUNDED' ? '-' : ''}{formatCurrency(t.amount)}
                    </TableCell>
                    <TableCell>{methodLabel(t.method)}</TableCell>
                    <TableCell><StatusBadge status={t.status} /></TableCell>
                    <TableCell>
                      {t.invoiceNumber ? (
                        t.invoiceUrl ? (
                          <a href={t.invoiceUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-sm">
                            {t.invoiceNumber}
                          </a>
                        ) : (
                          <span className="text-sm text-foreground">{t.invoiceNumber}</span>
                        )
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Cards (mobile) */}
      <div className="md:hidden space-y-3">
        {(data?.items ?? []).map((t: any) => (
          <Card key={t.id}>
            <CardContent className="p-4 space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-sm font-medium text-foreground">{t.description}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(t.date)}</p>
                </div>
                <span className={`text-sm font-bold ${t.status === 'REFUNDED' ? 'text-destructive' : 'text-foreground'}`}>
                  {t.status === 'REFUNDED' ? '-' : ''}{formatCurrency(t.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <StatusBadge status={t.status} />
                <span className="text-xs text-muted-foreground">{methodLabel(t.method)}</span>
              </div>
              {t.invoiceNumber && t.invoiceUrl && (
                <a href={t.invoiceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                  <Receipt className="h-3 w-3" /> Fatura {t.invoiceNumber}
                </a>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {(data?.items ?? []).length === 0 && !loading && (
        <EmptyState
          icon={Receipt}
          title="Nenhuma transação"
          description="Quando houver pagamentos, reembolsos ou tentativas, eles aparecem aqui."
        />
      )}

      {/* Paginação */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Página {pagination.page} de {pagination.totalPages} · {pagination.total} transações
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => changePage(page - 1)}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pagination.totalPages || loading} onClick={() => changePage(page + 1)}>
              Próxima
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
