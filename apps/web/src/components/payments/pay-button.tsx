'use client';

/**
 * Botão de confirmação dentro do <Elements> — funciona para PaymentIntent
 * (checkout/regularização) e SetupIntent (cadastro de cartão).
 *
 * - anti-duplo-clique: trava de reentrância além do estado visual;
 * - redirect 'if_required': cartão (3DS), Pix e boleto resolvem inline;
 * - o RESULTADO REAL nunca é presumido aqui: quem chama recebe o
 *   PaymentIntent/SetupIntent devolvido e segue com o polling no backend.
 */

import { useState, useRef } from 'react';
import { useStripe, useElements } from '@stripe/react-stripe-js';
import { Loader2, CreditCard, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PayButton({
  mode = 'payment',
  label,
  disabled,
  returnUrl,
  onError,
  onResult,
}: {
  mode?: 'payment' | 'setup';
  label: string;
  disabled?: boolean;
  returnUrl?: string;
  onError: (message: string) => void;
  onResult: (id: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [confirming, setConfirming] = useState(false);
  const locked = useRef(false); // anti-duplo-clique (promise não basta)

  const handleConfirm = async () => {
    if (!stripe || !elements || locked.current) return;
    locked.current = true;
    setConfirming(true);
    try {
      const result =
        mode === 'setup'
          ? await stripe.confirmSetup({
              elements,
              redirect: 'if_required',
              confirmParams: returnUrl ? { return_url: returnUrl } : undefined,
            })
          : await stripe.confirmPayment({
              elements,
              redirect: 'if_required',
              confirmParams: returnUrl ? { return_url: returnUrl } : undefined,
            });

      if (result.error) {
        onError(result.error.message || 'Não foi possível concluir. Verifique os dados e tente novamente.');
        locked.current = false;
        setConfirming(false);
        return;
      }

      const resolved =
        mode === 'setup'
          ? (result as any).setupIntent?.id
          : (result as any).paymentIntent?.id;

      onResult(resolved || '');
    } catch (err: any) {
      onError(err?.message || 'Falha ao processar. Tente novamente.');
      locked.current = false;
      setConfirming(false);
    }
  };

  return (
    <Button variant="gradient" className="w-full" onClick={handleConfirm} disabled={disabled || confirming || !stripe || !elements}>
      {confirming
        ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        : mode === 'setup' ? <ShieldCheck className="h-4 w-4 mr-2" /> : <CreditCard className="h-4 w-4 mr-2" />}
      {confirming ? 'Processando…' : label}
    </Button>
  );
}
