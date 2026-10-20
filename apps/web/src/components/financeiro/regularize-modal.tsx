'use client';

/**
 * Regularização de fatura pendente: cria (ou reutiliza) o PaymentIntent no
 * backend e abre o Payment Element com o método escolhido. O resultado é
 * SEMPRE o status real do backend — nada é marcado como pago aqui.
 */

import { useState } from 'react';
import { PaymentElement } from '@stripe/react-stripe-js';
import { AlertCircle, Loader2, QrCode } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { paymentsApi } from '@/lib/api-services';
import { formatCurrency } from '@/lib/utils';
import { StripeElements } from '@/components/payments/stripe-elements';
import { PayButton } from '@/components/payments/pay-button';

export function RegularizeModal({
  invoice,
  onClose,
  onPaid,
}: {
  invoice: { id: string; number: string; amount: number } | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const [method, setMethod] = useState<'card' | 'pix' | 'boleto'>('card');
  const [intent, setIntent] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [awaiting, setAwaiting] = useState(false);

  const prepare = async (selected: 'card' | 'pix' | 'boleto') => {
    if (!invoice) return;
    setMethod(selected);
    setLoading(true);
    setError(null);
    setIntent(null);
    setAwaiting(false);
    try {
      const { data } = await paymentsApi.retryInvoice(invoice.id, selected);
      setIntent(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Não foi possível iniciar a regularização.');
    } finally {
      setLoading(false);
    }
  };

  const handleResult = async (_id: string) => {
    // Polling do status REAL no backend — o webhook aprova o pagamento.
    setAwaiting(true);
    if (!intent?.paymentId) return;
    const poll = setInterval(async () => {
      try {
        const { data } = await paymentsApi.getStatus(intent.paymentId);
        if (data?.status === 'APPROVED') {
          clearInterval(poll);
          onPaid();
          onClose();
        } else if (['REJECTED', 'CANCELLED', 'CHARGED_BACK'].includes(data?.status)) {
          clearInterval(poll);
          setAwaiting(false);
          setError('O pagamento não foi aprovado. Tente novamente ou escolha outro método.');
        }
      } catch {
        // rede falhou no tick — segue no próximo
      }
    }, 2500);
  };

  return (
    <Dialog open={!!invoice} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Regularizar fatura {invoice?.number}</DialogTitle>
          <DialogDescription>
            {invoice ? `Valor em aberto: ${formatCurrency(invoice.amount)}` : ''}
          </DialogDescription>
        </DialogHeader>

        {!intent && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Escolha como pagar:</p>
            <div className="grid grid-cols-3 gap-2">
              {(['card', 'pix', 'boleto'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => prepare(m)}
                  disabled={loading}
                  className="rounded-lg border border-border p-3 text-sm font-medium text-foreground hover:border-primary hover:bg-primary/5 transition-colors disabled:opacity-50"
                >
                  {m === 'card' ? '💳 Cartão' : m === 'pix' ? '🔷 Pix' : '🧾 Boleto'}
                </button>
              ))}
            </div>
            {loading && (
              <p className="text-xs text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Preparando o pagamento…
              </p>
            )}
            {error && (
              <p className="text-xs text-destructive flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5" /> {error}
              </p>
            )}
          </div>
        )}

        {intent?.clientSecret && (
          <StripeElements clientSecret={intent.clientSecret}>
            <div className="space-y-4">
              <PaymentElement options={{ layout: 'tabs' }} />
              <PayButton
                label={`Pagar ${formatCurrency(intent.amount ?? invoice?.amount ?? 0)}`}
                onError={(msg) => { setError(msg); setAwaiting(false); }}
                onResult={handleResult}
              />
              {awaiting && (
                <p className="text-xs text-primary flex items-center justify-center gap-1.5">
                  <QrCode className="h-3.5 w-3.5" />
                  Aguardando a confirmação do pagamento… você pode fechar esta janela.
                </p>
              )}
              {error && (
                <p className="text-xs text-destructive flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" /> {error}
                </p>
              )}
            </div>
          </StripeElements>
        )}

        {!loading && !intent?.clientSecret && !error && (
          <p className="text-xs text-muted-foreground">
            O pagamento é processado pelo Stripe dentro da plataforma — nenhum dado de cartão passa pelos nossos servidores.
          </p>
        )}

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
