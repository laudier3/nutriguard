'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users2, CheckCircle, XCircle, Clock, Loader2, AlertCircle, RefreshCw, Wallet, Banknote } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { affiliatesApi } from '@/lib/api-services';
import { cn, formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  PENDING: { label: 'Pendente', icon: Clock, className: 'bg-amber-500/10 text-amber-500' },
  APPROVED: { label: 'Aprovado', icon: CheckCircle, className: 'bg-emerald-500/10 text-emerald-500' },
  REJECTED: { label: 'Rejeitado', icon: XCircle, className: 'bg-red-500/10 text-red-500' },
  SUSPENDED: { label: 'Suspenso', icon: XCircle, className: 'bg-red-500/10 text-red-500' },
};

const FILTERS = [
  { value: '', label: 'Todas' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'APPROVED', label: 'Aprovadas' },
  { value: 'REJECTED', label: 'Rejeitadas' },
];

export default function AdminAffiliatesPage() {
  const [tab, setTab] = useState<'applications' | 'payouts'>('applications');
  const [applications, setApplications] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ type: 'approve' | 'reject' | 'pay'; id: string; name?: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [apps, pays] = await Promise.all([
        affiliatesApi.adminGetApplications(filter ? { status: filter } : undefined),
        affiliatesApi.adminGetPayouts({ status: 'PENDING' }),
      ]);
      setApplications(apps.data);
      setPayouts(pays.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleConfirm = async () => {
    if (!confirm) return;
    setActionLoading(true);
    try {
      if (confirm.type === 'approve') {
        await affiliatesApi.adminApprove(confirm.id);
        toast.success('Afiliado aprovado!');
      } else if (confirm.type === 'reject') {
        await affiliatesApi.adminReject(confirm.id);
        toast.success('Afiliado rejeitado.');
      } else {
        await affiliatesApi.adminProcessPayout(confirm.id, { status: 'PAID' });
        toast.success('Saque marcado como pago!');
      }
      setConfirm(null);
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao executar ação');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Afiliados</h2>
        <p className="text-muted-foreground mt-1">Gerenciar solicitações de afiliados e saques</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <Button variant={tab === 'applications' ? 'default' : 'outline'} size="sm" onClick={() => setTab('applications')}>
          <Users2 className="h-4 w-4 mr-2" />Solicitações
        </Button>
        <Button variant={tab === 'payouts' ? 'default' : 'outline'} size="sm" onClick={() => setTab('payouts')}>
          <Wallet className="h-4 w-4 mr-2" />Saques Pendentes
        </Button>
      </div>

      {/* Filter */}
      {tab === 'applications' && (
        <div className="flex gap-2">
          {FILTERS.map((f) => (
            <Button key={f.value} variant={filter === f.value ? 'default' : 'outline'} size="sm" onClick={() => setFilter(f.value)}>
              {f.label}
            </Button>
          ))}
        </div>
      )}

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

      {!loading && !error && tab === 'applications' && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border">
                <th className="text-left p-4 font-medium text-muted-foreground">Nome</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Email</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Dados de recebimento</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Saldo</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Data</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
              </tr></thead>
              <tbody>
                {applications.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">Nenhuma solicitação encontrada.</td></tr>
                ) : applications.map((app: any) => {
                  const config = STATUS_CONFIG[app.status] || STATUS_CONFIG.PENDING;
                  return (
                    <tr key={app.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                      <td className="p-4 font-medium">{app.user?.name}</td>
                      <td className="p-4 text-muted-foreground">{app.user?.email}</td>
                      <td className="p-4 text-xs text-muted-foreground">
                        PIX: {app.pixKey || '—'}
                        {app.bankName && <span className="block">{app.bankName}{app.bankAgency ? ` · Ag. ${app.bankAgency}` : ''}{app.bankAccount ? ` · CC ${app.bankAccount}` : ''}</span>}
                      </td>
                      <td className="p-4 font-medium">{formatCurrency(app.balance)}</td>
                      <td className="p-4">
                        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', config.className)}>
                          <config.icon className="h-3 w-3 mr-1" />{config.label}
                        </span>
                      </td>
                      <td className="p-4 text-muted-foreground">{new Date(app.createdAt).toLocaleDateString('pt-BR')}</td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          {app.status === 'PENDING' && (
                            <>
                              <Button variant="outline" size="sm" className="text-emerald-500 hover:text-emerald-500" onClick={() => setConfirm({ type: 'approve', id: app.id, name: app.user?.name })}>Aprovar</Button>
                              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirm({ type: 'reject', id: app.id, name: app.user?.name })}>Rejeitar</Button>
                            </>
                          )}
                          {app.status === 'SUSPENDED' && (
                            <Button variant="outline" size="sm" className="text-emerald-500 hover:text-emerald-500" onClick={() => setConfirm({ type: 'approve', id: app.id, name: app.user?.name })}>Reaprovar</Button>
                          )}
                          {app.status === 'APPROVED' && <span className="text-xs text-muted-foreground py-2">—</span>}
                          {app.status === 'REJECTED' && <span className="text-xs text-muted-foreground py-2">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!loading && !error && tab === 'payouts' && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border">
                <th className="text-left p-4 font-medium text-muted-foreground">Afiliado</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Valor</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Chave PIX</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Solicitado em</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
              </tr></thead>
              <tbody>
                {payouts.length === 0 ? (
                  <tr><td colSpan={6} className="p-8 text-center text-sm text-muted-foreground">Nenhum saque pendente.</td></tr>
                ) : payouts.map((p: any) => (
                  <tr key={p.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    <td className="p-4">
                      <p className="font-medium">{p.affiliate?.user?.name}</p>
                      <p className="text-xs text-muted-foreground">{p.affiliate?.user?.email}</p>
                    </td>
                    <td className="p-4 font-semibold">{formatCurrency(p.amount)}</td>
                    <td className="p-4 text-xs text-muted-foreground">{p.pixKey}</td>
                    <td className="p-4 text-muted-foreground">{new Date(p.createdAt).toLocaleDateString('pt-BR')}</td>
                    <td className="p-4">
                      <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                        p.status === 'PAID' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500')}>
                        {p.status === 'PAID' ? 'Pago' : 'Pendente'}
                      </span>
                    </td>
                    <td className="p-4">
                      {p.status === 'PENDING' && (
                        <Button variant="outline" size="sm" className="text-emerald-500 hover:text-emerald-500" onClick={() => setConfirm({ type: 'pay', id: p.id, name: p.affiliate?.user?.name })}>
                          <Banknote className="h-4 w-4 mr-1" />Marcar como pago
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

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={!!confirm && confirm.type === 'approve'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Aprovar afiliado${confirm?.name ? ` ${confirm.name}` : ''}?`}
        description="O afiliado terá acesso ao link de indicação e passará a receber R$ 50 por cliente indicado que ativar um plano pago."
        confirmLabel="Aprovar"
        onConfirm={handleConfirm}
        loading={actionLoading}
      />
      <ConfirmDialog
        open={!!confirm && confirm.type === 'reject'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Rejeitar solicitação${confirm?.name ? ` de ${confirm.name}` : ''}?`}
        description="A solicitação será rejeitada e o usuário não participará do programa."
        confirmLabel="Rejeitar"
        variant="destructive"
        onConfirm={handleConfirm}
        loading={actionLoading}
      />
      <ConfirmDialog
        open={!!confirm && confirm.type === 'pay'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Marcar saque como pago?"
        description={`Confirme que o pagamento foi enviado para a chave PIX do afiliado${confirm?.name ? ` ${confirm.name}` : ''}.`}
        confirmLabel="Marcar como pago"
        onConfirm={handleConfirm}
        loading={actionLoading}
      />
    </motion.div>
  );
}
