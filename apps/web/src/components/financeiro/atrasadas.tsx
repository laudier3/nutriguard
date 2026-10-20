'use client';

/**
 * Faturas em atraso — valor, dias de atraso, plano e instruções de
 * regularização com pagamento dentro da plataforma (ou link hospedado).
 */

import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';
import { formatDate } from './shared';

export function AtrasadasTab({ data, onRegularize }: {
  data: any[] | null;
  onRegularize: (invoice: { id: string; number: string; amount: number }) => void;
}) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Nenhuma fatura em atraso"
        description="Ótimo! Não há cobranças vencidas pendentes de pagamento."
      />
    );
  }

  return (
    <div className="space-y-4">
      {data.map((inv) => (
        <Card key={inv.id} className="border-destructive/30">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-destructive/10 shrink-0">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{inv.number}</p>
                  <p className="text-xs text-muted-foreground">
                    {inv.planName ?? 'Assinatura'} · venceu em {formatDate(inv.dueDate)}
                  </p>
                  <p className="text-xs font-semibold text-destructive mt-0.5">
                    {inv.daysLate} {inv.daysLate === 1 ? 'dia' : 'dias'} em atraso
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-foreground">{formatCurrency(inv.amount)}</span>
                {inv.inProgress ? (
                  <span className="text-xs text-info bg-info/10 border border-info/20 rounded-md px-2 py-1">
                    Pagamento em processamento
                  </span>
                ) : inv.retryable ? (
                  <Button variant="gradient" size="sm" onClick={() => onRegularize(inv)}>
                    Regularizar
                  </Button>
                ) : inv.hostedInvoiceUrl ? (
                  <Button variant="outline" size="sm" asChild>
                    <a href={inv.hostedInvoiceUrl} target="_blank" rel="noopener noreferrer">Pagar pela fatura</a>
                  </Button>
                ) : null}
              </div>
            </div>
            {inv.instructions && (
              <p className="text-xs text-muted-foreground bg-muted rounded-lg px-3 py-2">
                {inv.instructions}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
