'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, CreditCard, Shield, Loader2, AlertCircle, Tag, Sparkles,
  CheckCircle2, Timer,
} from 'lucide-react';
import { PaymentElement } from '@stripe/react-stripe-js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { paymentsApi, subscriptionsApi } from '@/lib/api-services';
import { EnterpriseContactModal } from '@/components/shared/enterprise-contact-modal';
import { formatCurrency } from '@/lib/utils';
import { StripeElements } from '@/components/payments/stripe-elements';
import { PayButton } from '@/components/payments/pay-button';

// ===================================================================
// CHECKOUT TRANSPARENTE — o pagamento roda DENTRO da plataforma.
//
// A API cria a assinatura no Stripe com payment_behavior
// default_incomplete e devolve o client_secret (confirmation_secret do
// invoice) — o Payment Element renderiza cartão, Pix e boleto no próprio
// layout NutriGuards. NADA de número de cartão passa pelo nosso servidor:
// os dados vão direto do navegador para o Stripe (elemento iframe).
//
// TRIAL (teste grátis): nada de assinatura antes do cartão. O cliente
// cadastra o cartão (SetupIntent — o emissor APROVA ou RECUSA em tempo
// real); só com o cartão validado o backend cria a subscription com trial
// e deixa o cartão como padrão da cobrança futura. Sem cartão válido,
// o plano NÃO ativa.
//
// O resultado REAL vem do backend: /payments/status/:id consulta o
// PaymentIntent no Stripe e o status do Payment local (webhook). A tela
// de sucesso só aparece quando o provedor confirma.
// ===================================================================

type Phase = 'summary' | 'paying' | 'awaiting' | 'success' | 'error';

// ── Assistente de confirmação ───────────────────────────────────────────────
// Polling do status real: o webhook atualiza o Payment local; o endpoint
// também consulta o PaymentIntent no Stripe quando ainda PENDING.
function usePaymentResult() {
  const [phase, setPhase] = useState<Phase>('summary');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopRef = useRef(false);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const poll = useCallback((paymentId: string, maxSeconds: number) => {
    stopRef.current = false;
    const started = Date.now();
    const check = async () => {
      if (stopRef.current) return;
      try {
        const { data } = await paymentsApi.getStatus(paymentId);
        const status = data?.status as string | undefined;
        const stripe = data?.stripeIntentStatus as string | undefined;

        if (status === 'APPROVED') {
          stopPolling();
          setPhase('success');
          return;
        }
        if (['REJECTED', 'CANCELLED', 'CHARGED_BACK'].includes(status ?? '')) {
          stopPolling();
          setPhase('error');
          setErrorMessage('O pagamento não foi aprovado. Tente novamente ou escolha outro método.');
          return;
        }
        if (status === 'REFUNDED') {
          stopPolling();
          setPhase('error');
          setErrorMessage('Este pagamento foi estornado. Entre em contato com o suporte se isso foi um engano.');
          return;
        }
        if (status === 'IN_PROCESS' || status === 'AUTHORIZED') {
          // Pix/boleto gerados — aguardando compensação/registro bancário
          setPhase('awaiting');
          setStatusLabel(
            data?.paymentMethod === 'PIX' || (data?.paymentDetails as any)?.pix
              ? 'Aguardando o pagamento do Pix. A confirmação é automática.'
              : 'Aguardando o pagamento do boleto. A confirmação pode levar até 2 dias úteis.',
          );
          // continua polinando (Pix compensa em minutos)
        }
        if (stripe === 'succeeded') {
          // O provedor JÁ confirmou; o webhook local está a caminho —
          // mantém o polling por mais alguns segundos.
        }
        if (Date.now() - started > maxSeconds * 1000) {
          stopPolling();
          if (status === 'IN_PROCESS' || status === 'AUTHORIZED') {
            // Segue aguardando pagamento — sem timeout (Pix/boleto podem
            // demorar dias). O badge informa e o usuário pode sair.
            return;
          }
          setPhase('error');
          setErrorMessage('A confirmação está demorando mais que o esperado. Verifique em Minha Assinatura em instantes — nada será cobrado em dobro.');
          return;
        }
      } catch {
        // falha de rede no polling: tenta de novo no próximo tick
      }
    };
    check();
    pollRef.current = setInterval(check, 2000);
    return stopPolling;
  }, [stopPolling]);

  useEffect(() => () => { stopRef.current = true; stopPolling(); }, [stopPolling]);

  return { phase, setPhase, errorMessage, setErrorMessage, statusLabel, setStatusLabel, poll, stopPolling };
}

// ── Botão de pagamento (dentro do <Elements>) ───────────────────────────────
// PayButton compartilhado: confirmPayment com redirect 'if_required' +
// anti-duplo-clique. O resultado REAL é acompanhado pelo polling do backend.

export default function CheckoutPage() {
  const router = useRouter();
  const params = useSearchParams();
  const planId = params.get('plan') || '';
  const cycle = (params.get('cycle') || 'MONTHLY') as 'MONTHLY' | 'YEARLY';

  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponValid, setCouponValid] = useState<boolean | null>(null);
  const [coupon, setCoupon] = useState<{ type: string; value: number; discountAmount: number; message: string } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  // Intenção de assinatura (transparente)
  const [intent, setIntent] = useState<any>(null);
  const [creatingIntent, setCreatingIntent] = useState(false);

  const result = usePaymentResult();
  const { phase, setPhase, errorMessage, statusLabel, setStatusLabel, setErrorMessage, poll } = result;
  const [orderTotal, setOrderTotal] = useState<number | null>(null);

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

  const handleValidateCoupon = async () => {
    if (!couponCode.trim() || !plan) return;
    setValidatingCoupon(true);
    try {
      const { data } = await subscriptionsApi.validateCoupon({ code: couponCode.trim(), planId: plan.id, billingCycle: cycle });
      setCouponValid(true);
      setCoupon({ type: data.type, value: data.value, discountAmount: data.discountAmount || 0, message: data.message });
    } catch {
      setCouponValid(false);
      setCoupon(null);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleContinue = async () => {
    if (!plan || creatingIntent) return;
    setCreatingIntent(true);
    setError(null);
    try {
      // Sem chave pública do Stripe no servidor não dá para renderizar o
      // Payment Element — cai para o Checkout hospedado do Stripe.
      const { data: keyData } = await paymentsApi.getStripePublicKey();
      if (!keyData?.publishableKey) {
        const { data: hosted } = await paymentsApi.createCheckout({
          planId: plan.id,
          billingCycle: cycle,
          couponCode: couponValid ? couponCode : undefined,
        });
        window.location.href = hosted.url;
        return;
      }

      const { data } = await paymentsApi.createSubscriptionIntent({
        planId: plan.id,
        billingCycle: cycle,
        couponCode: couponValid ? couponCode : undefined,
      });
      setIntent(data);
      setOrderTotal(data.amount ?? null);

      if (data.setupIntentClientSecret) {
        // Trial: a assinatura AINDA NÃO existe — o cartão precisa ser
        // validado pelo emissor (SetupIntent) para o plano ativar.
        setPhase('paying');
        return;
      }
      if (!data.clientSecret) {
        // (fallback de segurança — trial sem elemento de cartão)
        setPhase('awaiting');
        poll(data.paymentId, 120);
        return;
      }
      setPhase('paying');
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao iniciar o pagamento');
    } finally {
      setCreatingIntent(false);
    }
  };

  const handleResult = useCallback((paymentId: string) => {
    // paymentId aqui pode ser o PI do Stripe; o id local vem do intent.
    // O polling usa SEMPRE o Payment local (fonte da verdade do webhook).
    poll(intent?.paymentId, 600); // até 10 min (Pix compensa em minutos)
  }, [intent, poll]);

  // ── Trial: cartão confirmado no Payment Element ─────────────────────────
  // confirmSetup devolve o SetupIntent `succeeded` (o emissor validou o
  // cartão — recusado falha inline e nada é ativado). O backend então cria
  // a subscription com trial e define o cartão como padrão da cobrança.
  const handleSetupResult = useCallback(async (setupIntentId: string) => {
    if (!setupIntentId || !intent?.paymentId) return;
    setPhase('awaiting');
    setStatusLabel('Cartão validado! Ativando seu teste grátis…');
    try {
      await paymentsApi.confirmSetupIntent(setupIntentId, intent.paymentId);
      poll(intent.paymentId, 120);
    } catch (err: any) {
      setPhase('error');
      setErrorMessage(
        err?.response?.data?.message ||
        'O cartão não foi aprovado pelo emissor. Use outro cartão para ativar o teste grátis.',
      );
    }
  }, [intent, poll]);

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
  const total = cycle === 'YEARLY' ? finalYearlyTotal : finalPrice;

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
            <Button variant="gradient" onClick={() => setEnterpriseOpen(true)}>
              Falar com vendas
            </Button>
            <EnterpriseContactModal
              open={enterpriseOpen}
              onClose={() => setEnterpriseOpen(false)}
              source="checkout"
            />
            <Button variant="ghost" size="sm" onClick={() => router.push('/subscriptions/plans')}>Ver todos os planos</Button>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  // ── Tela de SUCESSO (provedor confirmou) ──────────────────────────────────
  if (phase === 'success') {
    const isTrial = !intent?.requiresPayment || (orderTotal ?? 0) === 0;
    return (
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="max-w-xl mx-auto py-10">
        <Card className="border-success/30 bg-success/5">
          <CardContent className="p-8 flex flex-col items-center text-center gap-4">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.1 }}>
              <CheckCircle2 className="h-16 w-16 text-success" />
            </motion.div>
            <h1 className="text-2xl font-bold text-foreground">
              {isTrial ? 'Teste grátis iniciado! 🎉' : 'Pagamento confirmado! 🎉'}
            </h1>
            <p className="text-sm text-muted-foreground max-w-md">
              {isTrial
                ? `Seu período de teste do plano ${plan.name} começou — o cartão foi validado e fica salvo para a cobrança automática após ${plan.trialDays} dias. Você pode trocar o cartão quando quiser em Meu Financeiro, e cancelar antes do fim sem custo algum.`
                : `O pagamento de ${formatCurrency(total ?? 0)} do plano ${plan.name} foi aprovado. Sua assinatura está ativa e todos os recursos já estão liberados.`}
            </p>
            <div className="text-xs text-muted-foreground bg-background rounded-lg px-3 py-2 border">
              {isTrial
                ? 'O cartão cadastrado e as próximas cobranças ficam em Meu Financeiro.'
                : 'O comprovante e a fatura ficam disponíveis em Meu Financeiro.'}
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="gradient" onClick={() => router.push('/dashboard')}>Ir para o Dashboard</Button>
              <Button variant="outline" onClick={() => router.push('/financeiro')}>Ver Meu Financeiro</Button>
            </div>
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
          <p className="text-muted-foreground mt-1">Pagamento seguro dentro da plataforma</p>
        </div>
      </div>

      {phase === 'error' && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="text-sm text-destructive font-medium">{errorMessage}</p>
              <Button variant="outline" size="sm" onClick={() => { setPhase(intent?.clientSecret || intent?.setupIntentClientSecret ? 'paying' : 'summary'); }}>
                Tentar novamente
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {phase === 'awaiting' && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4 flex items-start gap-3">
            <Timer className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Aguardando confirmação do pagamento</p>
              <p className="text-xs text-muted-foreground">{statusLabel || 'Aguardando a confirmação do provedor de pagamento…'}</p>
              <p className="text-xs text-muted-foreground">Você pode sair desta tela — a assinatura ativa automaticamente assim que o pagamento for confirmado. Acompanhe em Meu Financeiro.</p>
            </div>
          </CardContent>
        </Card>
      )}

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
          {phase === 'summary' && (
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
          )}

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

          {/* ── Etapa de pagamento ───────────────────────────────────────── */}
          {phase === 'summary' && (
            <Button variant="gradient" className="w-full" onClick={handleContinue} disabled={creatingIntent}>
              {creatingIntent ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CreditCard className="h-4 w-4 mr-2" />}
              {creatingIntent ? 'Preparando pagamento…' : 'Continuar para o pagamento'}
            </Button>
          )}

          {intent?.setupIntentClientSecret && (phase === 'paying' || phase === 'awaiting') && (
            <StripeElements clientSecret={intent.setupIntentClientSecret}>
              <div className="space-y-4">
                <PaymentElement
                  options={{
                    layout: 'tabs',
                    paymentMethodOrder: ['card'], // trial é ativado com cartão
                    terms: { card: 'always' },
                  }}
                />
                <PayButton
                  mode="setup"
                  label="Salvar cartão e iniciar teste grátis"
                  returnUrl={`${window.location.origin}/subscriptions/checkout/success?paymentId=${intent?.paymentId ?? ''}&setupIntentId=${intent?.setupIntentId ?? ''}`}
                  onError={(msg) => { result.setErrorMessage(msg); setPhase('error'); }}
                  onResult={handleSetupResult}
                />
                <p className="text-xs text-muted-foreground text-center flex items-center justify-center gap-1">
                  <Shield className="h-3 w-3" /> Seu cartão é validado pelo emissor agora — nada é cobrado hoje.
                  A cobrança acontece automaticamente após {plan.trialDays} dias.
                </p>
              </div>
            </StripeElements>
          )}

          {intent?.clientSecret && (phase === 'paying' || phase === 'awaiting') && (
            <StripeElements clientSecret={intent.clientSecret}>
              <div className="space-y-4">
                <PaymentElement
                  options={{
                    layout: 'tabs', // seleção de método (cartão/Pix/boleto) dentro da plataforma
                    paymentMethodOrder: ['card', 'pix', 'boleto'],
                    terms: { card: 'always' },
                  }}
                />
                <PayButton
                  label={`Pagar ${formatCurrency(total)}`}
                  returnUrl={`${window.location.origin}/subscriptions/checkout/success?paymentId=${intent?.paymentId ?? ''}`}
                  onError={(msg) => { result.setErrorMessage(msg); setPhase('error'); }}
                  onResult={handleResult}
                />
                <p className="text-xs text-muted-foreground text-center flex items-center justify-center gap-1">
                  <Shield className="h-3 w-3" /> Seus dados de pagamento vão direto para o Stripe — nunca passam pelos nossos servidores.
                </p>
              </div>
            </StripeElements>
          )}

          {error && phase !== 'error' && (
            <p className="text-xs text-destructive text-center flex items-center justify-center gap-1">
              <AlertCircle className="h-3 w-3" /> {error}
            </p>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
