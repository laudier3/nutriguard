'use client';

/**
 * Resumo financeiro — cards com dados REAIS agregados pelo backend
 * (faturas pagas + pagamentos aprovados sem fatura, sem dupla contagem).
 */

import { Wallet, CalendarCheck, FileClock, AlertTriangle, CalendarClock } from 'lucide-react';
import { StatCard } from '@/components/ui/stat-card';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';
import { StatusBadge, formatDate } from './shared';

export function ResumoTab({ data, onGoTo }: {
  data: any;
  onGoTo: (tab: string) => void;
}) {
  const sub = data?.subscription;

  return (
    <div className="space-y-6">
      {/* Cards de indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total pago"
          value={formatCurrency(data?.totalPaid ?? 0)}
          description="Desde o início"
          icon={Wallet}
          variant="success"
        />
        <StatCard
          label="Pago neste mês"
          value={formatCurrency(data?.paidThisMonth ?? 0)}
          description="Mês corrente"
          icon={CalendarCheck}
          variant="default"
        />
        <StatCard
          label="Em aberto"
          value={data?.openCount ? `${data.openCount} ${data.openCount === 1 ? 'fatura' : 'faturas'}` : 'Nenhuma'}
          description={data?.openTotal ? formatCurrency(data.openTotal) : 'Tudo em dia'}
          icon={FileClock}
          variant={data?.openCount ? 'warning' : 'default'}
        />
        <StatCard
          label="Em atraso"
          value={data?.overdueCount ? `${data.overdueCount} ${data.overdueCount === 1 ? 'fatura' : 'faturas'}` : 'Nenhuma'}
          description={data?.overdueTotal ? formatCurrency(data.overdueTotal) : 'Sem pendências vencidas'}
          icon={AlertTriangle}
          variant={data?.overdueCount ? 'destructive' : 'default'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Próxima cobrança */}
        <Card>
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CalendarClock className="h-4 w-4 text-primary" /> Próxima cobrança
            </div>
            {data?.nextCharge ? (
              <>
                <div className="flex justify-between items-baseline">
                  <span className="text-2xl font-bold text-foreground">{formatCurrency(data.nextCharge.amount)}</span>
                  <span className="text-sm text-muted-foreground">{formatDate(data.nextCharge.dueDate)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {data.nextCharge.planName} · {data.nextCharge.billingCycle === 'YEARLY' ? 'anual' : 'mensal'}
                </p>
                {data.nextCharge.predicted && (
                  <p className="text-[11px] text-info bg-info/5 border border-info/20 rounded-md px-2 py-1.5">
                    Previsão da renovação — a fatura oficial é emitida pelo provedor na data.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {sub ? 'Sem cobranças futuras programadas.' : 'Nenhuma assinatura ativa no momento.'}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Status da assinatura */}
        <Card>
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground">Sua assinatura</span>
              {sub && <StatusBadge status={sub.status} />}
            </div>
            {sub ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Plano</span>
                  <span className="font-medium text-foreground">{sub.planName ?? '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ciclo</span>
                  <span className="font-medium text-foreground">{sub.billingCycle === 'YEARLY' ? 'Anual' : 'Mensal'}</span>
                </div>
                {sub.currentPeriodEnd && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Vigente até</span>
                    <span className="font-medium text-foreground">{formatDate(sub.currentPeriodEnd)}</span>
                  </div>
                )}
                {sub.trialEndsAt && sub.status === 'TRIALING' && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Teste até</span>
                    <span className="font-medium text-foreground">{formatDate(sub.trialEndsAt)}</span>
                  </div>
                )}
                {sub.cancelAtPeriodEnd && (
                  <p className="text-[11px] text-warning bg-warning/5 border border-warning/20 rounded-md px-2 py-1.5">
                    Cancelamento agendado — o acesso segue ativo até o fim do período pago.
                  </p>
                )}
                <Button variant="outline" size="sm" className="w-full" onClick={() => onGoTo('assinatura')}>
                  Ver detalhes da assinatura
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma assinatura encontrada para esta empresa.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
