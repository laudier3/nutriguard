'use client';

/**
 * Visão financeira de UMA empresa (admin > Empresas > Financeiro).
 * Dados reais do backend — nunca dados de outras empresas.
 */

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Wallet } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/error-state';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

const SUB_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativa',
  TRIALING: 'Trial',
  PAST_DUE: 'Inadimplente',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Expirada',
};

const INVOICE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  PAID: 'Paga',
  VOID: 'Cancelada',
  UNCOLLECTIBLE: 'Incobrável',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CREDIT_CARD: 'Cartão',
  PIX: 'Pix',
  BOLETO: 'Boleto',
};

export function CompanyFinanceModal({
  company,
  onClose,
}: {
  company: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!company) return;
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getCompanyFinance(company.id);
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [company]);

  useEffect(() => {
    if (company) {
      setData(null);
      fetchData();
    }
  }, [company, fetchData]);

  return (
    <Dialog open={!!company} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Financeiro — {company?.name}</DialogTitle>
          <DialogDescription>
            Resumo, faturas e pagamentos desta empresa (somente leitura).
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && error && (
          <ErrorState title="Erro ao carregar" message={error} onRetry={fetchData} />
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            {/* Resumo */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Total pago</p>
                <p className="text-lg font-bold text-emerald-600 mt-1">{formatCurrency(data.summary.totalPaid)}</p>
              </div>
              <div className="rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Em aberto</p>
                <p className="text-lg font-bold text-amber-600 mt-1">{formatCurrency(data.summary.openTotal)}</p>
              </div>
              <div className="rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Em atraso</p>
                <p className="text-lg font-bold text-red-600 mt-1">{formatCurrency(data.summary.overdueTotal)}</p>
              </div>
            </div>

            {/* Assinatura */}
            {data.subscription && (
              <div className="rounded-lg border border-border p-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <p>
                  <span className="text-muted-foreground">Plano: </span>
                  <span className="font-medium">{data.subscription.plan?.name ?? '—'}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">Ciclo: </span>
                  <span className="font-medium">
                    {data.subscription.billingCycle === 'YEARLY' ? 'Anual' : 'Mensal'}
                  </span>
                </p>
                <p>
                  <span className="text-muted-foreground">Status: </span>
                  <span className={cn('font-medium',
                    data.subscription.status === 'PAST_DUE' && 'text-red-600',
                    data.subscription.status === 'ACTIVE' && 'text-emerald-600',
                  )}>
                    {SUB_STATUS_LABELS[data.subscription.status] ?? data.subscription.status}
                  </span>
                </p>
                {data.subscription.trialEndsAt && (
                  <p>
                    <span className="text-muted-foreground">Trial até: </span>
                    <span className="font-medium">{formatDate(data.subscription.trialEndsAt)}</span>
                  </p>
                )}
              </div>
            )}

            {/* Faturas */}
            {(['openInvoices', 'overdueInvoices', 'paidInvoices'] as const).map((key) => {
              const list = data[key] ?? [];
              if (!list.length) return null;
              const titles = {
                openInvoices: 'Faturas em aberto',
                overdueInvoices: 'Faturas em atraso',
                paidInvoices: 'Faturas pagas',
              } as const;
              return (
                <div key={key}>
                  <h3 className="text-sm font-semibold mb-2">{titles[key]}</h3>
                  <div className="rounded-lg border border-border divide-y divide-border/60">
                    {list.map((inv: any) => (
                      <div key={inv.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                        <div>
                          <p className="font-medium">{inv.number}</p>
                          <p className="text-xs text-muted-foreground">
                            {key === 'paidInvoices'
                              ? `Paga em ${inv.paidAt ? formatDate(inv.paidAt) : '—'}`
                              : `Vence em ${inv.dueDate ? formatDate(inv.dueDate) : '—'}`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium">{formatCurrency(inv.amount)}</p>
                          <p className="text-xs text-muted-foreground">{INVOICE_STATUS_LABELS[inv.status] ?? inv.status}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Pagamentos recentes */}
            {data.recentPayments?.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2">Pagamentos recentes</h3>
                <div className="rounded-lg border border-border divide-y divide-border/60">
                  {data.recentPayments.map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div>
                        <p className="font-medium">
                          {PAYMENT_METHOD_LABELS[p.paymentMethod] ?? p.paymentMethod ?? '—'}
                        </p>
                        <p className="text-xs text-muted-foreground">{formatDate(p.createdAt)}</p>
                      </div>
                      <div className="text-right">
                        <p className={cn('font-medium', p.status === 'APPROVED' ? 'text-emerald-600' : p.status === 'REJECTED' ? 'text-red-600' : '')}>
                          {formatCurrency(p.amount)}
                        </p>
                        <p className="text-xs text-muted-foreground">{p.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!data.subscription && data.openInvoices?.length === 0 && data.recentPayments?.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                <Wallet className="h-10 w-10 mb-2 opacity-40" />
                <p className="text-sm">Nenhum dado financeiro para esta empresa ainda</p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
