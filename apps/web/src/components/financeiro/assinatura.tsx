'use client';

/**
 * Detalhes da assinatura: plano, valores, período, método de pagamento,
 * status, histórico de mudanças (auditoria) e ações (trocar plano,
 * atualizar cartão, cancelar/reativar).
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CreditCard, History, CalendarClock, RefreshCw, Ban, Sparkles, Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { subscriptionsApi } from '@/lib/api-services';
import { formatCurrency } from '@/lib/utils';
import { StatusBadge, methodLabel, formatDate, formatDateTime } from './shared';
import { PaymentMethodModal } from './payment-method-modal';

const ACTION_LABELS: Record<string, string> = {
  'subscription.cancel': 'Cancelamento da assinatura',
  'subscription.reactivate': 'Reativação da assinatura',
  'subscription.plan_change': 'Troca de plano',
};

export function AssinaturaTab({ data, onRefresh }: {
  data: any | null;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const [methodModalOpen, setMethodModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!data) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Nenhuma assinatura"
        description="Sua empresa ainda não possui assinatura. Escolha um plano para começar."
        action={{ label: 'Ver planos', onClick: () => router.push('/subscriptions/plans') }}
      />
    );
  }

  const pm = data.paymentMethod;
  const pmLabel = pm
    ? `${pm.brand ? pm.brand.toUpperCase() + ' ' : ''}•••• ${pm.last4 ?? ''}`
    : null;

  const handleCancel = async () => {
    if (!window.confirm('Tem certeza que deseja cancelar sua assinatura? O acesso permanece ativo até o fim do período pago.')) return;
    setActionLoading('cancel');
    setActionError(null);
    try {
      await subscriptionsApi.cancel({});
      onRefresh();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || 'Não foi possível cancelar. Tente novamente.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReactivate = async () => {
    setActionLoading('reactivate');
    setActionError(null);
    try {
      await subscriptionsApi.reactivate({});
      onRefresh();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || 'Não foi possível reativar. Tente novamente.');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cartão principal */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Plano atual</p>
              <div className="flex items-center gap-2 mt-1">
                <h3 className="text-xl font-bold text-foreground">{data.plan?.name ?? '—'}</h3>
                <StatusBadge status={data.status} />
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-muted-foreground">Valor {data.billingCycle === 'YEARLY' ? 'anual' : 'mensal'}</p>
              <p className="text-lg font-bold text-foreground">
                {data.billingCycle === 'YEARLY'
                  ? formatCurrency(data.yearlyValue ?? 0)
                  : formatCurrency(data.monthlyValue ?? 0)}
                <span className="text-xs font-normal text-muted-foreground">/{data.billingCycle === 'YEARLY' ? 'ano' : 'mês'}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">Início do período atual</p>
              <p className="font-medium text-foreground">{formatDate(data.startDate)}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">Vigente até</p>
              <p className="font-medium text-foreground">{formatDate(data.currentPeriodEnd)}</p>
            </div>
            {data.trialEndsAt && (
              <div className="rounded-lg bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground">Teste grátis até</p>
                <p className="font-medium text-foreground">{formatDate(data.trialEndsAt)}</p>
              </div>
            )}
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">Método de pagamento</p>
              <p className="font-medium text-foreground">{pmLabel ?? methodLabel(pm?.type) ?? '—'}</p>
            </div>
          </div>

          {data.nextRenewal && (
            <p className="text-xs text-foreground bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-primary shrink-0" />
              Próxima renovação prevista: {formatCurrency(data.nextRenewal.amount)} em {formatDate(data.nextRenewal.dueDate)}
            </p>
          )}

          {data.cancelAtPeriodEnd && (
            <p className="text-xs text-warning bg-warning/5 border border-warning/20 rounded-lg px-3 py-2">
              Cancelamento agendado — o acesso permanece ativo até o fim do período pago. Reative a qualquer momento.
            </p>
          )}

          {actionError && <p className="text-xs text-destructive">{actionError}</p>}

          {/* Ações */}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push('/subscriptions/plans')}>
              <Sparkles className="h-4 w-4 mr-1.5" /> Trocar de plano
            </Button>
            {['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(data.status) && (
              <Button variant="outline" size="sm" onClick={() => setMethodModalOpen(true)}>
                <CreditCard className="h-4 w-4 mr-1.5" /> Atualizar cartão
              </Button>
            )}
            {data.status === 'ACTIVE' && !data.cancelAtPeriodEnd && (
              <Button variant="outline" size="sm" className="text-destructive border-destructive/30 hover:bg-destructive/5" onClick={handleCancel} disabled={actionLoading === 'cancel'}>
                {actionLoading === 'cancel' ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Ban className="h-4 w-4 mr-1.5" />}
                Cancelar assinatura
              </Button>
            )}
            {(data.status === 'CANCELLED' || (data.status === 'ACTIVE' && data.cancelAtPeriodEnd)) && (
              <Button variant="gradient" size="sm" onClick={handleReactivate} disabled={actionLoading === 'reactivate'}>
                {actionLoading === 'reactivate' ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1.5" />}
                Reativar assinatura
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Histórico de mudanças (auditoria) */}
      <Card>
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <History className="h-4 w-4 text-primary" /> Histórico de mudanças
          </div>
          {(data.changeHistory ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma mudança registrada ainda.</p>
          ) : (
            <ul className="space-y-2">
              {data.changeHistory.map((h: any, i: number) => {
                const changes = h.changes ?? {};
                const direction = changes.direction;
                return (
                  <li key={i} className="flex items-start justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium text-foreground">
                        {ACTION_LABELS[h.action] ?? h.action}
                        {direction === 'upgrade' && <span className="text-success"> (upgrade)</span>}
                        {direction === 'downgrade' && <span className="text-warning"> (downgrade)</span>}
                      </p>
                      {changes.before && changes.after && (
                        <p className="text-xs text-muted-foreground">
                          {changes.before} → {changes.after}
                          {changes.billingCycle ? ` · ${changes.billingCycle === 'YEARLY' ? 'anual' : 'mensal'}` : ''}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(h.at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <PaymentMethodModal
        open={methodModalOpen}
        onClose={() => setMethodModalOpen(false)}
        onSaved={onRefresh}
      />
    </div>
  );
}
