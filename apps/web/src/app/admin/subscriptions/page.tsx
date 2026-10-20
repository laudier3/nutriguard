'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { CreditCard, Loader2, AlertCircle, RefreshCw, Ban } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { adminApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativo', CANCELLED: 'Cancelado', TRIALING: 'Trial', PAST_DUE: 'Atrasado',
};

function statusBadge(status: string) {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-500', CANCELLED: 'bg-red-500/10 text-red-500',
    TRIALING: 'bg-blue-500/10 text-blue-500', PAST_DUE: 'bg-amber-500/10 text-amber-500',
  };
  return cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', colors[status] || 'bg-muted text-muted-foreground');
}

export default function AdminSubscriptionsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [canceling, setCanceling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCanceling(true);
    setActionError(null);
    try {
      await adminApi.cancelSubscription(cancelTarget.id, cancelReason.trim() || undefined);
      setCancelTarget(null);
      setCancelReason('');
      fetchData();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || err?.message || 'Erro ao cancelar');
    } finally {
      setCanceling(false);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getSubscriptions({ page, limit: 10, status: statusFilter || undefined });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Assinaturas</h2>
        <p className="text-muted-foreground mt-1">Gerenciar todas as assinaturas da plataforma</p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {['', 'ACTIVE', 'CANCELLED', 'TRIALING'].map((s) => (
          <Button key={s} variant={statusFilter === s ? 'default' : 'outline'} size="sm" onClick={() => { setStatusFilter(s); setPage(1); }}>
            {s ? STATUS_LABELS[s] || s : 'Todas'}
          </Button>
        ))}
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
              <CreditCard className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium">Nenhuma assinatura encontrada</p>
              <p className="text-sm text-muted-foreground mt-1">Nenhuma assinatura corresponde ao filtro.</p>
            </CardContent></Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border">
                    <th className="text-left p-4 font-medium text-muted-foreground">Empresa</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Plano</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Valor</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Criada em</th>
                    <th className="text-right p-4 font-medium text-muted-foreground">Ações</th>
                  </tr></thead>
                  <tbody>
                    {data.data.map((sub: any) => (
                      <tr key={sub.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium">{sub.company?.name || '—'}</td>
                        <td className="p-4 text-muted-foreground">{sub.plan?.name || '—'}</td>
                        <td className="p-4 text-muted-foreground">{formatCurrency(sub.plan?.monthlyPrice || sub.plan?.yearlyPrice || 0)}</td>
                        <td className="p-4"><span className={statusBadge(sub.status)}>{STATUS_LABELS[sub.status] || sub.status}</span></td>
                        <td className="p-4 text-muted-foreground">{formatDate(sub.createdAt)}</td>
                        <td className="p-4 text-right">
                          {['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(sub.status) && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-red-600 hover:text-red-600"
                              onClick={() => { setCancelTarget(sub); setCancelReason(''); setActionError(null); }}
                            >
                              <Ban className="h-4 w-4 mr-1.5" />
                              Cancelar
                            </Button>
                          )}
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

      {/* Confirmação de cancelamento (Stripe primeiro, estado local depois, AuditLog) */}
      <Dialog open={!!cancelTarget} onOpenChange={(open) => { if (!open && !canceling) setCancelTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar assinatura</DialogTitle>
            <DialogDescription>
              Assinatura de <span className="font-medium text-foreground">{cancelTarget?.company?.name}</span> —
              plano {cancelTarget?.plan?.name}. O cancelamento é sincronizado com o Stripe e fica
              registrado na auditoria.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block">
              <span className="text-sm text-muted-foreground">Motivo (opcional)</span>
              <Input
                className="mt-1"
                placeholder="Ex.: solicitação do cliente"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </label>
            {actionError && <p className="text-sm text-destructive">{actionError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={canceling}>
              Voltar
            </Button>
            <Button variant="destructive" onClick={confirmCancel} disabled={canceling}>
              {canceling && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
