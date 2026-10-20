'use client';

/**
 * Carrega o Stripe.js com a chave PÚBLICA fornecida pela API (o segredo sk_
 * nunca sai do servidor) e envolve os filhos no <Elements> com o
 * client_secret do PaymentIntent/SetupIntent.
 *
 * A chave é cacheada no módulo — um único loadStripe por sessão do navegador.
 */

import { loadStripe, Stripe, StripeElementsOptionsClientSecret } from '@stripe/stripe-js';
import { Elements } from '@stripe/react-stripe-js';
import { ReactNode, useEffect, useState } from 'react';
import { paymentsApi } from '@/lib/api-services';

let stripePromise: Promise<Stripe | null> | null = null;
let cachedKey: string | null = null;

function getStripe(): Promise<Stripe | null> {
  if (stripePromise) return stripePromise;
  stripePromise = (async () => {
    try {
      const { data } = await paymentsApi.getStripePublicKey();
      const pk: string | null = data?.publishableKey ?? null;
      if (!pk) {
        console.error('[stripe] Chave pública não configurada no servidor (STRIPE_PUBLISHABLE_KEY)');
        return null;
      }
      cachedKey = pk;
      return await loadStripe(pk);
    } catch (err) {
      console.error('[stripe] Falha ao carregar o Stripe.js', err);
      return null;
    }
  })();
  return stripePromise;
}

export function useStripeReady(): Stripe | null | undefined {
  const [stripe, setStripe] = useState<Stripe | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    getStripe().then((s) => { if (!cancelled) setStripe(s); });
    return () => { cancelled = true; };
  }, []);
  return stripe;
}

export function StripeElements({
  clientSecret,
  options,
  children,
}: {
  clientSecret: string | null;
  options?: StripeElementsOptionsClientSecret;
  children: ReactNode;
}) {
  const stripe = useStripeReady();

  if (!stripe || !clientSecret) {
    // Placeholder enquanto o Stripe.js + secret carregam
    return (
      <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
        Carregando pagamento seguro…
      </div>
    );
  }

  return (
    <Elements
      stripe={stripe}
      options={{
        clientSecret,
        locale: 'pt-BR',
        appearance: {
          theme: 'stripe',
          variables: {
            colorPrimary: '#059669', // emerald-600 — identidade NutriGuards
            colorText: '#0f172a',
            colorBackground: '#ffffff',
            borderRadius: '8px',
          },
        },
        ...options,
      }}
    >
      {children}
    </Elements>
  );
}

export { cachedKey };
