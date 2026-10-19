'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { ChefHat, Lock, MailCheck, Shield, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { usersApi } from '@/lib/api-services';
import { toast } from 'sonner';

const claimSchema = z.object({
  name: z.string().min(2, 'Informe seu nome completo'),
  password: z
    .string()
    .min(8, 'A senha deve ter pelo menos 8 caracteres')
    .regex(/[A-Z]/, 'A senha deve conter uma letra maiúscula')
    .regex(/[0-9]/, 'A senha deve conter um número'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'As senhas não conferem',
  path: ['confirmPassword'],
});

type ClaimForm = z.infer<typeof claimSchema>;

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <AcceptInviteForm />
    </Suspense>
  );
}

function AcceptInviteForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ClaimForm>({ resolver: zodResolver(claimSchema) });

  const onSubmit = async (data: ClaimForm) => {
    if (!token) {
      toast.error('Link de convite inválido.');
      return;
    }
    setIsLoading(true);
    try {
      await usersApi.claimInvite({ token, name: data.name, password: data.password });
      setClaimed(true);
      toast.success('Conta ativada! Faça login para começar.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Não foi possível aceitar o convite');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh overflow-hidden p-4 sm:p-6">
      {/* Background (gradiente + padrão de pontos + blobs) — mesmo padrão do login */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute inset-0 gradient-hero opacity-90" />
        <div className="absolute inset-0 opacity-10 [background-image:radial-gradient(rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:24px_24px]" />
        <motion.div
          className="absolute -top-16 left-1/4 h-64 w-64 rounded-full bg-primary/20 blur-3xl sm:top-1/4 sm:h-96 sm:w-96"
          animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.5, 0.3] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute -bottom-16 right-1/4 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl sm:bottom-1/4 sm:h-80 sm:w-80"
          animate={{ scale: [1.2, 1, 1.2], opacity: [0.4, 0.2, 0.4] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 m-auto w-full max-w-md py-6 sm:py-8"
      >
        {/* Logo */}
        <div className="text-center mb-6 sm:mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl gradient-brand shadow-lg shadow-primary/25 mb-4"
          >
            <ChefHat className="w-8 h-8 text-white" />
          </motion.div>
          <h1 className="text-2xl font-bold text-white">NutriGuards</h1>
          <p className="text-sm text-white/60 mt-1">Gestão de Segurança Alimentar</p>
        </div>

        <Card className="glass-strong border-white/10 shadow-2xl">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <MailCheck className="h-5 w-5 text-primary" /> Aceitar Convite
            </CardTitle>
            <CardDescription className="text-white/50">
              {claimed
                ? 'Sua conta está pronta'
                : 'Defina seu nome e senha para ativar sua conta'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {!token ? (
              <div className="space-y-4 text-center py-4">
                <Shield className="h-14 w-14 text-muted-foreground/50 mx-auto" />
                <p className="text-sm text-white/70">
                  Link de convite inválido ou incompleto. Peça ao administrador da
                  sua empresa para reenviar o convite.
                </p>
                <Link href="/login" className="inline-block">
                  <Button variant="outline" type="button">Ir para o login</Button>
                </Link>
              </div>
            ) : claimed ? (
              <div className="space-y-4 text-center py-4">
                <MailCheck className="h-14 w-14 text-success mx-auto" />
                <p className="text-sm text-white/70">
                  Conta ativada com sucesso! Você já pode acessar a plataforma.
                </p>
                <Button variant="gradient" type="button" onClick={() => router.push('/login')}>
                  Fazer login
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <Input
                  label="Nome completo"
                  placeholder="Seu nome"
                  icon={<User className="h-4 w-4" />}
                  error={errors.name?.message}
                  {...register('name')}
                />
                <Input
                  label="Senha"
                  type="password"
                  placeholder="Mínimo de 8 caracteres"
                  icon={<Lock className="h-4 w-4" />}
                  error={errors.password?.message}
                  {...register('password')}
                />
                <Input
                  label="Confirmar senha"
                  type="password"
                  placeholder="Repita a senha"
                  icon={<Lock className="h-4 w-4" />}
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />
                <Button type="submit" variant="gradient" className="w-full" loading={isLoading}>
                  Ativar minha conta
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
