'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChefHat, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

type Status = 'verifying' | 'success' | 'error';

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<Status>('verifying');
  const [errorMessage, setErrorMessage] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (!token) {
      setStatus('error');
      setErrorMessage('Link de confirmação inválido.');
      return;
    }

    authApi
      .verifyEmail(token)
      .then(() => {
        setStatus('success');
        toast.success('Email confirmado com sucesso!');
      })
      .catch(() => {
        setStatus('error');
        setErrorMessage('Link inválido ou expirado.');
      });
  }, [token]);

  // Após a confirmação, redireciona para o login automaticamente
  useEffect(() => {
    if (status !== 'success') return;
    const timer = setTimeout(() => router.push('/login'), 3000);
    return () => clearTimeout(timer);
  }, [status, router]);

  const content = {
    verifying: {
      icon: <Loader2 className="h-10 w-10 text-primary animate-spin" />,
      title: 'Confirmando seu email...',
      description: 'Aguarde um instante enquanto ativamos sua conta.',
    },
    success: {
      icon: <CheckCircle2 className="h-10 w-10 text-success" />,
      title: 'Email confirmado!',
      description:
        'Sua conta foi ativada com sucesso. Você será redirecionado para o login em instantes.',
    },
    error: {
      icon: <AlertCircle className="h-10 w-10 text-destructive" />,
      title: 'Não foi possível confirmar',
      description: errorMessage || 'Link inválido ou expirado.',
    },
  }[status];

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <div className="absolute inset-0 gradient-hero opacity-90" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative w-full max-w-md"
      >
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl gradient-brand shadow-lg shadow-primary/25 mb-4"
          >
            <ChefHat className="w-8 h-8 text-white" />
          </motion.div>
          <h1 className="text-2xl font-bold text-white">Verificação de email</h1>
          <p className="text-sm text-white/60 mt-1">NutriGuards</p>
        </div>

        <Card className="glass-strong border-white/10 shadow-2xl">
          <CardContent className="p-6 flex flex-col items-center text-center gap-3">
            {content.icon}
            <CardTitle className="text-lg">{content.title}</CardTitle>
            <CardDescription className="text-sm">{content.description}</CardDescription>

            {status === 'success' && (
              <Button variant="gradient" size="lg" className="mt-2" onClick={() => router.push('/login')}>
                Ir para o Login
              </Button>
            )}

            {status === 'error' && (
              <Button variant="gradient" size="lg" className="mt-2" onClick={() => router.push('/login')}>
                Ir para o Login
              </Button>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="relative min-h-screen flex items-center justify-center p-4">
          <div className="absolute inset-0 gradient-hero opacity-90" />
          <p className="relative text-white/70">Carregando...</p>
        </div>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
