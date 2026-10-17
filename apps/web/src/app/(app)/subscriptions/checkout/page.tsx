'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, CreditCard, Shield, Loader2, AlertCircle, Tag, Sparkles, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { paymentsApi, subscriptionsApi } from '@/lib/api-services';
import { formatCurrency } from '@/lib/utils';

// ===================================================================
// Stripe EMBEDDED CHECKOUT — pagamento dentro da própria plataforma.
// A API devolve {mode:'embedded', clientSecret} quando a chave pública
// está configurada; sem ela, cai no fallback hospedado (data.url).
// ===================================================================

const STRIPE_JS_SRC = 'https://js.stripe.com/v3/';

// Tipagem mínima do Stripe.js (não há dependência @stripe/stripe-js no projeto)
interface StripeEmbeddedCheckout {
  mount: (selector: string) => void;
  destroy: () => void;
}
interface StripeJs {
  initEmbeddedCheckout: (opts: { clientSecret: string; onComplete: () => void }) => Promise<StripeEmbeddedCheckout>;
}
declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeJs;
  }
}

// Singleton no módulo: o <script> do Stripe é injetado UMA vez por página
// (StrictMode monta/desmonta duas vezes; a promise dedup evita carga dupla).
let stripeJsPromise: Promise<void> | null = null;
function loadStripeJs(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
  if (stripeJsPromise) return stripeJsPromise;
  stripeJsPromise = new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${STRIPE_JS_SRC}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = STRIPE_JS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('stripe-js-load-failed'));
    document.head.appendChild(s);
  });
  return stripeJsPromise;
}

export default function CheckoutPage() {
  const router = useRouter();
  const params = useSearchParams();
  const planId = params.get('plan') || '';
  const cycle = (params.get('cycle') || 'MONTHLY') as 'MONTHLY' | 'YEARLY';

  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponValid, setCouponValid] = useState<boolean | null>(null);
  const [coupon, setCoupon] = useState<{ type: string; value: number; discountAmount: number; message: string } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  // Checkout embutido
  const [embeddedActive, setEmbeddedActive] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const embeddedRef = useRef<StripeEmbeddedCheckout | null>(null);

  useEffect(() => {
    const fetchPlan = async () => {
      if (!planId) {
        setError('Plano não especificado');
        setLoading(false);
        return;
      }
      try {
        const { data } = await subscriptionsApi.getPlanById(planId);
        setPlan(data);
      } catch {
        setError('Plano não encontrado');
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, [planId]);

  // Limpa a instância embutida se a página for desmontada
  useEffect(() => {
    return () => {
      try {
        embeddedRef.current?.destroy();
      } catch {
        // Stripe.js já descarregado
      }
    };
  }, []);

  const handleValidateCoupon = async () => {
    if (!couponCode.trim() || !plan) return;
    setValidatingCoupon(true);
    try {
      const { data } = await subscriptionsApi.validateCoupon({ code: couponCode.trim(), planId: plan.id, billingCycle: cycle });
      setCouponValid(true);
      setCoupon({
        type: data.type,
        value: data.value,
        discountAmount: data.discountAmount || 0,
        message: data.message,
      });
    } catch {
      setCouponValid(false);
      setCoupon(null);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const mountEmbeddedCheckout = useCallback(
    async (clientSecret: string) => {
      try {
        await loadStripeJs();
        const pkRes = await paymentsApi.getStripePublicKey();
        const pk = pkRes.data?.publishableKey;
        if (!pk) {
          throw new Error('Chave pública do Stripe não configurada no servidor');
        }
        if (!window.Stripe) {
          throw new Error('Falha ao carregar o Stripe.js');
        }
        const stripe = window.Stripe(pk);
        embeddedRef.current = await stripe.initEmbeddedCheckout({
          clientSecret,
          // Dispara quando o pagamento termina (sucesso ou falha).
          // A assinatura é ativada pelo webhook no backend — ao voltar,
          // a tela de assinaturas já reflete o estado real.
          onComplete: () => router.replace('/subscriptions'),
        });
        embeddedRef.current.mount('#embedded-checkout');
        setEmbeddedActive(true);
      } catch (err: any) {
        setCheckoutError(err?.response?.data?.message || err?.message || 'Não foi possível abrir o pagamento');
      } finally {
        setSubmitting(false);
      }
    },
    [router],
  );

  const handleCheckout = async () => {
    if (!plan) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const { data } = await paymentsApi.createCheckout({
        planId: plan.id,
        billingCycle: cycle,
        couponCode: couponValid ? couponCode : undefined,
      });

      // Fallback: sessão HOSPEDADA no Stripe (chave pública não configurada
      // no servidor) — mantém o redirect de antes.
      if (data.url) {
        window.location.href = data.url;
        return;
      }

      // Checkout EMBUTIDO: o pagamento roda dentro da plataforma.
      if (data.mode === 'embedded' && data.clientSecret) {
        await mountEmbeddedCheckout(data.clientSecret);
        return;
      }

      throw new Error('Servidor não retornou uma sessão de pagamento válida');
    } catch (err: any) {
      setCheckoutError(err?.response?.data?.message || err?.message || 'Erro ao iniciar checkout');
      setSubmitting(false);
    }
  };

  const handleCancelEmbedded = () => {
    try {
      embeddedRef.current?.destroy();
    } catch {
      // instância já destruída
    }
    embeddedRef.current = null;
    setEmbeddedActive(false);
    setCheckoutError('Pagamento cancelado. Você pode tentar novamente.');
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error || !plan) {
    return (
      <div className="max-w-2xl mx-auto py-10">
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex flex-col items-center text-center gap-4">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <p className="text-sm font-medium text-destructive">{error || 'Plano não encontrado'}</p>
            <Button variant="ghost" onClick={() => router.push('/subscriptions/plans')}><ArrowLeft className="h-4 w-4 mr-2" />Ver Planos</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const price = cycle === 'YEARLY' ? (plan.yearlyPrice || plan.monthlyPrice * 0.8) : plan.monthlyPrice;
  const yearlyTotal = cycle === 'YEARLY' ? price * 12 : 0;
  const discountAmount = coupon ? coupon.discountAmount : 0;
  const finalPrice = Math.max(0, price - discountAmount);
  const finalYearlyTotal = cycle === 'YEARLY' ? finalPrice * 12 : 0;
  const annualSavings = cycle === 'YEARLY' ? Math.max(0, Math.round(plan.monthlyPrice * 12 - finalYearlyTotal)) : 0;

  // ENTERPRISE é contratado sob medida — sem checkout público
  if (plan.plan === 'ENTERPRISE') {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/subscriptions/plans')}><ArrowLeft className="h-5 w-5" /></Button>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Plano ENTERPRISE</h1>
            <p className="text-muted-foreground mt-1">Contratação sob medida</p>
          </div>
        </div>
        <Card>
          <CardContent className="p-6 flex flex-col items-center text-center gap-4">
            <AlertCircle className="h-10 w-10 text-primary" />
            <p className="text-sm text-muted-foreground">
              O plano <span className="font-semibold text-foreground">ENTERPRISE</span> é contratado sob medida
              para a sua operação: usuários ilimitados, SSO, SLA, gerente de conta e suporte dedicado.
            </p>
            <Button variant="gradient" onClick={() => { window.location.href = 'mailto:contato@nutriguards.com.br?subject=Quero%20conhecer%20o%20plano%20ENTERPRISE'; }}>
              Falar com vendas
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push('/subscriptions/plans')}>Ver todos os planos</Button>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Finalizar Assinatura</h1>
          <p className="text-muted-foreground mt-1">Pagamento seguro via Stripe</p>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Sparkles className="h-4 w-4" /> Resumo do Pedido</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Plano</span>
            <span className="font-medium text-foreground">{plan.name}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Ciclo</span>
            <span className="font-medium text-foreground">{cycle === 'YEARLY' ? 'Anual' : 'Mensal'}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Valor base</span>
            <span className="font-medium text-foreground">{formatCurrency(price)}/mês</span>
          </div>
          {cycle === 'YEARLY' && (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal anual (12 meses)</span>
                <span className="font-bold text-foreground">{formatCurrency(yearlyTotal)}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/20 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary shrink-0" />
                <p className="text-xs text-foreground">
                  <span className="font-semibold">Pague 10 meses e use por 12.</span>{' '}
                  Você economiza {formatCurrency(annualSavings)} por ano.
                </p>
              </div>
            </>
          )}
          {plan.trialDays > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Teste grátis</span>
              <span className="font-medium text-success">{plan.trialDays} dias</span>
            </div>
          )}
          <hr className="border-border" />

          {/* Coupon */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground flex items-center gap-1"><Tag className="h-3.5 w-3.5" /> Cupom de desconto</label>
            <div className="flex gap-2">
              <Input placeholder="Código do cupom" value={couponCode} onChange={(e) => { setCouponCode(e.target.value); setCouponValid(null); setCoupon(null); }} disabled={couponValid === true} />
              <Button variant="outline" size="sm" onClick={handleValidateCoupon} disabled={validatingCoupon || !couponCode.trim() || couponValid === true}>
                {validatingCoupon ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Aplicar'}
              </Button>
            </div>
            {couponValid === true && coupon && <p className="text-xs text-success">{coupon.message} aplicado!</p>}
            {couponValid === false && <p className="text-xs text-destructive">Cupom inválido ou expirado.</p>}
          </div>

          <hr className="border-border" />
          {couponValid === true && coupon && coupon.discountAmount > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Desconto (cupom {couponCode})</span>
              <span className="font-medium text-success">- {formatCurrency(coupon.discountAmount)}/mês</span>
            </div>
          )}
          {cycle === 'YEARLY' ? (
            <>
              <div className="flex justify-between text-lg font-bold">
                <span className="text-foreground">Total anual</span>
                <span className="text-foreground">{formatCurrency(finalYearlyTotal)}</span>
              </div>
              <p className="text-xs text-muted-foreground text-right">
                Cobrado uma vez por ano — o equivalente a {formatCurrency(finalPrice)}/mês
              </p>
            </>
          ) : (
            <div className="flex justify-between text-lg font-bold">
              <span className="text-foreground">Total</span>
              <span className="text-foreground">{formatCurrency(finalPrice)}<span className="text-sm font-normal text-muted-foreground">/mês</span></span>
            </div>
          )}

          {embeddedActive ? (
            <div className="space-y-3">
              {/* O Stripe injeta o formulário de pagamento aqui */}
              <div id="embedded-checkout" className="min-h-[120px]" />
              <Button variant="ghost" size="sm" className="w-full" onClick={handleCancelEmbedded}>
                <XCircle className="h-4 w-4 mr-2" />
                Cancelar pagamento
              </Button>
            </div>
          ) : (
            <Button variant="gradient" className="w-full" onClick={handleCheckout} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CreditCard className="h-4 w-4 mr-2" />}
              {submitting ? 'Abrindo pagamento…' : 'Finalizar Pagamento via Stripe'}
            </Button>
          )}
          {checkoutError && (
            <p className="text-xs text-destructive text-center flex items-center justify-center gap-1">
              <AlertCircle className="h-3 w-3" /> {checkoutError}
            </p>
          )}
          <p className="text-xs text-muted-foreground text-center flex items-center justify-center gap-1">
            <Shield className="h-3 w-3" /> Pagamento seguro processado pelo Stripe
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
