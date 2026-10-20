'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Building2, Loader2, AlertCircle, RefreshCw, Search, Wallet } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/api-services';
import { cn, formatDate } from '@/lib/utils';
import { CompanyFinanceModal } from '@/components/admin/company-finance-modal';

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativo', SUSPENDED: 'Suspenso', CANCELLED: 'Cancelado', TRIALING: 'Trial',
};

function statusBadge(status: string) {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-500', SUSPENDED: 'bg-red-500/10 text-red-500',
    CANCELLED: 'bg-red-500/10 text-red-500', TRIALING: 'bg-blue-500/10 text-blue-500',
  };
  return cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', colors[status] || 'bg-muted text-muted-foreground');
}

export default function AdminCompaniesPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [financeCompany, setFinanceCompany] = useState<{ id: string; name: string } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getCompanies({ page, limit: 10, search: search || undefined });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Empresas</h2>
        <p className="text-muted-foreground mt-1">Gerenciar todas as empresas da plataforma</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por nome..." className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
      </div>

      {loading && <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}
      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div><p className="text-sm font-medium text-destructive">Erro ao carregar</p><p className="text-sm text-muted-foreground">{error}</p></div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && data && (
        <>
          {data.data.length === 0 ? (
            <Card><CardContent className="p-12 flex flex-col items-center text-center">
              <Building2 className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium">Nenhuma empresa encontrada</p>
              <p className="text-sm text-muted-foreground mt-1">{search ? 'Tente alterar os termos da busca.' : 'Nenhuma empresa cadastrada.'}</p>
            </CardContent></Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border">
                    <th className="text-left p-4 font-medium text-muted-foreground">Empresa</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Segmento</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Usuários</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Criada em</th>
                    <th className="text-right p-4 font-medium text-muted-foreground">Ações</th>
                  </tr></thead>
                  <tbody>
                    {data.data.map((company: any) => (
                      <tr key={company.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium">{company.name}</td>
                        <td className="p-4 text-muted-foreground">{company.segment || '—'}</td>
                        <td className="p-4"><span className={statusBadge(company.status)}>{STATUS_LABELS[company.status] || company.status}</span></td>
                        <td className="p-4 text-muted-foreground">{company._count?.users || 0}</td>
                        <td className="p-4 text-muted-foreground">{formatDate(company.createdAt)}</td>
                        <td className="p-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setFinanceCompany({ id: company.id, name: company.name })}
                          >
                            <Wallet className="h-4 w-4 mr-1.5" />
                            Financeiro
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Mostrando {((data.meta.page - 1) * data.meta.limit) + 1} a {Math.min(data.meta.page * data.meta.limit, data.meta.total)} de {data.meta.total}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}

      <CompanyFinanceModal company={financeCompany} onClose={() => setFinanceCompany(null)} />
    </motion.div>
  );
}
