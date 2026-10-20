'use client';

/**
 * Cadastro/atualização do cartão da assinatura via SetupIntent — SEM cobrar
 * nada agora. O cartão novo vira o método padrão das próximas renovações
 * (confirmSetupIntent no backend define default_for_currency).
 */

import { useState } from 'react';
import { PaymentElement } from '@stripe/react-stripe-js';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { paymentsApi } from '@/lib/api-services';
import { StripeElements } from '@/components/payments/stripe-elements';
import { PayButton } from '@/components/payments/pay-button';

export function PaymentMethodModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [setup, setSetup] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prepare = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await paymentsApi.createSetupIntent();
      setSetup(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Não foi possível preparar o cadastro do cartão.');
    } finally {
      setLoading(false);
    }
  };

  const handleResult = async (setupIntentId: string) => {
    if (!setupIntentId) return;
    setLoading(true);
    try {
      await paymentsApi.confirmSetupIntent(setupIntentId);
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'O cartão foi salvo no provedor, mas não conseguimos defini-lo como padrão. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Atualizar método de pagamento</DialogTitle>
          <DialogDescription>
            O novo cartão será usado nas próximas renovações. Nada é cobrado agora.
          </DialogDescription>
        </DialogHeader>

        {!setup && !error && (
          <div className="flex justify-center py-4">
            <Button variant="gradient" onClick={prepare} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              {loading ? 'Preparando…' : 'Cadastrar novo cartão'}
            </Button>
          </div>
        )}

        {setup?.clientSecret && (
          <StripeElements clientSecret={setup.clientSecret}>
            <div className="space-y-4">
              <PaymentElement options={{ layout: 'tabs' }} />
              <PayButton
                mode="setup"
                label="Salvar cartão"
                onError={(msg) => setError(msg)}
                onResult={handleResult}
              />
            </div>
          </StripeElements>
        )}

        {error && (
          <p className="text-xs text-destructive flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5" /> {error}
          </p>
        )}

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
