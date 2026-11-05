'use client';

/**
 * Página de retorno do Stripe (redirect:'if_required' — só usada quando o
 * fluxo exige redirecionamento, ex.: autenticação forte do banco).
 *
 * NUNCA marca nada como pago aqui: o status REAL vem do backend
 * (/payments/status/:id consulta o PaymentIntent no Stripe + webhook local).
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { paymentsApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';

function SuccessInner() {
  const router = useRouter();
  const params = useSearchParams();
  const paymentId = params.get('paymentId') || '';
  const setupIntentId = params.get('setupIntentId') || '';
  const [phase, setPhase] = useState<'checking' | 'success' | 'error'>('checking');
  const [message, setMessage] = useState<string | null>(null);
  const [isTrial, setIsTrial] = useState(false);
  const { refreshUser } = useAuth();

  const check = useCallback(async () => {
    if (!paymentId) {
      // Sem id local (ex.: usuário voltou manualmente) — manda para o
      // dashboard: a assinatura reflete o estado real do webhook.
      router.replace('/dashboard');
      return;
    }
    try {
      // Retorno do 3DS no cadastro do cartão (trial): confirma o
      // SetupIntent no backend (idempotente) — é aqui que a subscription
      // com teste grátis é criada e o cartão vira o padrão da cobrança.
      if (setupIntentId) {
        await paymentsApi.confirmSetupIntent(setupIntentId, paymentId);
      }
      const { data } = await paymentsApi.getStatus(paymentId);
      const status = data?.status;
      const stripe = data?.stripeIntentStatus;
      if (status === 'APPROVED' || stripe === 'succeeded') {
        setIsTrial((data?.paymentDetails as any)?.mode === 'trial-setup');
        setPhase('success');
        // Atualiza o usuário no store AGORA: o plano recém-ativado desbloqueia
        // todos os recursos contratados sem precisar recarregar a página.
        refreshUser().catch(() => undefined);
        return;
      }
      if (['REJECTED', 'CANCELLED', 'CHARGED_BACK', 'REFUNDED'].includes(status)) {
        setPhase('error');
        setMessage('O pagamento não foi aprovado. Nenhum valor foi cobrado — tente novamente.');
        return;
      }
      // Ainda aguardando (webhook a caminho / Pix compensando) — reconsulta
      setTimeout(check, 2000);
    } catch (err: any) {
      setPhase('error');
      setMessage(
        err?.response?.data?.message ||
        'Não foi possível consultar o status do pagamento. Verifique Meu Financeiro em instantes.',
      );
    }
  }, [paymentId, setupIntentId, router, refreshUser]);

  useEffect(() => {
    check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check]);

  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="max-w-xl mx-auto py-10">
      <Card className="border-border">
        <CardContent className="p-8 flex flex-col items-center text-center gap-4">
          {phase === 'checking' && (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
              <h1 className="text-xl font-bold text-foreground">Confirmando seu pagamento…</h1>
              <p className="text-sm text-muted-foreground">Consultando o status real no provedor de pagamento. Isso leva poucos segundos.</p>
            </>
          )}
          {phase === 'success' && (
            <>
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}>
                <CheckCircle2 className="h-16 w-16 text-success" />
              </motion.div>
              <h1 className="text-2xl font-bold text-foreground">
                {isTrial ? 'Teste grátis iniciado! 🎉' : 'Pagamento confirmado! 🎉'}
              </h1>
              <p className="text-sm text-muted-foreground max-w-md">
                {isTrial
                  ? 'Seu cartão foi validado e fica salvo para a cobrança automática ao fim do teste — você pode trocá-lo quando quiser em Meu Financeiro.'
                  : 'Sua assinatura está ativa. A fatura e o comprovante ficam disponíveis em Meu Financeiro.'}
              </p>
              <div className="flex gap-3 mt-2">
                <Button variant="gradient" onClick={() => router.push('/dashboard')}>Ir para o Dashboard</Button>
                <Button variant="outline" onClick={() => router.push('/financeiro')}>Ver Meu Financeiro</Button>
              </div>
            </>
          )}
          {phase === 'error' && (
            <>
              <AlertCircle className="h-12 w-12 text-destructive" />
              <h1 className="text-xl font-bold text-foreground">Algo deu errado</h1>
              <p className="text-sm text-muted-foreground max-w-md">{message}</p>
              <div className="flex gap-3 mt-2">
                <Button variant="gradient" onClick={() => router.push('/subscriptions/plans')}><ArrowLeft className="h-4 w-4 mr-2" />Voltar aos planos</Button>
                <Button variant="outline" onClick={() => router.push('/financeiro')}>Ver Meu Financeiro</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}>
      <SuccessInner />
    </Suspense>
  );
}
