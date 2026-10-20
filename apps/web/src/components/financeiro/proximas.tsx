'use client';

/**
 * Próximas cobranças: faturas PENDING reais emitidas pelo provedor + a
 * PREVISÃO da renovação (marcada como previsão — nunca exibida como fatura).
 */

import { CalendarClock, FileClock, Info } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';
import { formatDate } from './shared';

export function ProximasTab({ data, onRegularize }: {
  data: { items: any[]; predicted: any | null } | null;
  onRegularize: (invoice: { id: string; number: string; amount: number }) => void;
}) {
  const items = data?.items ?? [];
  const predicted = data?.predicted ?? null;
  const empty = items.length === 0 && !predicted;

  if (empty) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Nenhuma cobrança futura"
        description="Sem faturas em aberto e sem renovações previstas no momento."
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Previsão da próxima renovação */}
      {predicted && (
        <Card className="border-dashed border-info/40 bg-info/5">
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-info" />
                  Próxima renovação — {predicted.planName}
                </p>
                <p className="text-xs text-muted-foreground">
                  Vencimento previsto em {formatDate(predicted.dueDate)} · cobrança {predicted.billingCycle === 'YEARLY' ? 'anual' : 'mensal'}
                </p>
                <p className="text-[11px] text-info flex items-center gap-1">
                  <Info className="h-3 w-3" /> Previsão baseada no ciclo atual — a fatura oficial é emitida na data pelo provedor.
                </p>
              </div>
              <span className="text-lg font-bold text-foreground whitespace-nowrap">{formatCurrency(predicted.amount)}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Faturas em aberto (emitidas) */}
      {items.map((inv) => (
        <Card key={inv.id}>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-warning/10 shrink-0">
                  <FileClock className="h-5 w-5 text-warning" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{inv.number}</p>
                  <p className="text-xs text-muted-foreground">
                    {inv.planName ?? 'Assinatura'} · vence em {formatDate(inv.dueDate)}
                  </p>
                  {inv.inProgress && (
                    <p className="text-[11px] text-info mt-0.5">Pagamento em processamento no provedor — aguardando confirmação.</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-foreground">{formatCurrency(inv.amount)}</span>
                {inv.retryable && (
                  <Button variant="gradient" size="sm" onClick={() => onRegularize(inv)}>
                    Pagar agora
                  </Button>
                )}
                {!inv.retryable && inv.hostedInvoiceUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={inv.hostedInvoiceUrl} target="_blank" rel="noopener noreferrer">Ver fatura</a>
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
