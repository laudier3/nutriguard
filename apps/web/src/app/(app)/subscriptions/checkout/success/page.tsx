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

function SuccessInner() {
  const router = useRouter();
  const params = useSearchParams();
  const paymentId = params.get('paymentId') || '';
  const [phase, setPhase] = useState<'checking' | 'success' | 'error'>('checking');
  const [message, setMessage] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (!paymentId) {
      // Sem id local (ex.: usuário voltou manualmente) — manda para o
      // dashboard: a assinatura reflete o estado real do webhook.
      router.replace('/dashboard');
      return;
    }
    try {
      const { data } = await paymentsApi.getStatus(paymentId);
      const status = data?.status;
      const stripe = data?.stripeIntentStatus;
      if (status === 'APPROVED' || stripe === 'succeeded') {
        setPhase('success');
        return;
      }
      if (['REJECTED', 'CANCELLED', 'CHARGED_BACK', 'REFUNDED'].includes(status)) {
        setPhase('error');
        setMessage('O pagamento não foi aprovado. Nenhum valor foi cobrado — tente novamente.');
        return;
      }
      // Ainda aguardando (webhook a caminho / Pix compensando) — reconsulta
      setTimeout(check, 2000);
    } catch {
      setPhase('error');
      setMessage('Não foi possível consultar o status do pagamento. Verifique Meu Financeiro em instantes.');
    }
  }, [paymentId, router]);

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
              <h1 className="text-2xl font-bold text-foreground">Pagamento confirmado! 🎉</h1>
              <p className="text-sm text-muted-foreground max-w-md">
                Sua assinatura está ativa. A fatura e o comprovante ficam disponíveis em Meu Financeiro.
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
