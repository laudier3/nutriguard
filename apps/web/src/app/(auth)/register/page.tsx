'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Mail, Lock, User, Building2, ArrowRight, ChefHat, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { affiliatesApi } from '@/lib/api-services';
import { GoogleAuthButton } from '@/components/shared/google-auth-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { fireSignupEvents } from '@/lib/ga';

const registerSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
  email: z.string().email('Email inválido'),
  password: z
    .string()
    .min(8, 'A senha deve ter no mínimo 8 caracteres')
    .regex(/[A-Z]/, 'A senha deve conter pelo menos uma letra maiúscula')
    .regex(/[0-9]/, 'A senha deve conter pelo menos um número'),
  confirmPassword: z.string(),
  companyName: z.string().optional(),
  acceptTerms: z.boolean().refine((v) => v === true, {
    message: 'Você precisa aceitar os Termos de Uso e a Política de Privacidade',
  }),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'As senhas não conferem: os campos "Senha" e "Confirmar senha" precisam ser idênticos.',
  path: ['confirmPassword'],
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  const { register: registerUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Captura o código de afiliado do link (?ref=AFF-...) e registra o clique
  useEffect(() => {
    const refParam = searchParams.get('ref');
    if (refParam) {
      localStorage.setItem('affiliate_ref', refParam);
      affiliatesApi.click(refParam).catch(() => {}); // fire-and-forget
    }
  }, [searchParams]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const password = watch('password');

  const passwordChecks = [
    { label: 'Mínimo 8 caracteres', valid: (password || '').length >= 8 },
    { label: 'Letra maiúscula', valid: /[A-Z]/.test(password || '') },
    { label: 'Número', valid: /[0-9]/.test(password || '') },
  ];

  const onSubmit = async (data: RegisterForm) => {
    setIsLoading(true);
    try {
      const ref = searchParams.get('ref') || localStorage.getItem('affiliate_ref') || undefined;
      const created = await registerUser({
        email: data.email,
        name: data.name,
        password: data.password,
        companyName: data.companyName,
        ref,
        acceptTerms: data.acceptTerms,
      });
      localStorage.removeItem('affiliate_ref');
      // Conversão de cadastro (24/12/2026): conta CRIADA de verdade no
      // servidor (o await acima só resolve com sucesso) — nunca em login,
      // erro de validação, reload ou volta à tela. fireSignupEvents dispara
      // UMA vez por conta o sign_up (GA4) e a conversão do Google Ads, com
      // trava por conta (localStorage) contra duplicidade.
      fireSignupEvents((created as any)?.id || data.email);
      setRegistered(true);
      toast.success('Conta criada com sucesso!');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao criar conta');
    } finally {
      setIsLoading(false);
    }
  };

  if (registered) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-4">
        <div className="absolute inset-0 gradient-hero opacity-90" />
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative text-center"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring' }}
            className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/20 mb-6"
          >
            <CheckCircle2 className="w-10 h-10 text-primary" />
          </motion.div>
          <h1 className="text-3xl font-bold text-white mb-2">Conta criada!</h1>
          <p className="text-white/60 mb-8">
            Verifique seu email para ativar sua conta.
          </p>
          <Button
            variant="gradient"
            size="lg"
            onClick={() => router.push('/login')}
          >
            Ir para o Login
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <div className="absolute inset-0 gradient-hero opacity-90" />
      <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-10" />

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
          <h1 className="text-2xl font-bold text-white">Criar Conta</h1>
          <p className="text-sm text-white/60 mt-1">Comece seu teste gratuito de 14 dias</p>
        </div>

        <Card className="glass-strong border-white/10 shadow-2xl">
          <CardHeader>
            <CardTitle className="text-white">Cadastro</CardTitle>
            <CardDescription className="text-white/50">
              Preencha os dados para criar sua conta
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <Input
                label="Nome completo"
                placeholder="João Silva"
                icon={<User className="h-4 w-4" />}
                error={errors.name?.message}
                {...register('name')}
              />
              <Input
                label="Email"
                type="email"
                placeholder="seu@email.com"
                icon={<Mail className="h-4 w-4" />}
                error={errors.email?.message}
                {...register('email')}
              />
              <Input
                label="Senha"
                type="password"
                placeholder="••••••••"
                icon={<Lock className="h-4 w-4" />}
                error={errors.password?.message}
                {...register('password')}
              />
              {password && (
                <div className="space-y-1">
                  {passwordChecks.map((check) => (
                    <div key={check.label} className="flex items-center gap-2 text-xs">
                      <div className={`w-1.5 h-1.5 rounded-full ${check.valid ? 'bg-success' : 'bg-muted-foreground'}`} />
                      <span className={check.valid ? 'text-success' : 'text-muted-foreground'}>
                        {check.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <Input
                label="Confirmar senha"
                type="password"
                placeholder="••••••••"
                icon={<Lock className="h-4 w-4" />}
                error={errors.confirmPassword?.message}
                {...register('confirmPassword')}
              />
              <Input
                label="Nome da empresa (opcional)"
                placeholder="Minha Empresa Ltda"
                icon={<Building2 className="h-4 w-4" />}
                error={errors.companyName?.message}
                {...register('companyName')}
              />

              {/* Aceite de Termos/Privacidade (item 15) */}
              <div>
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-white/30 bg-white/10 accent-emerald-500"
                    {...register('acceptTerms')}
                  />
                  <span className="text-xs text-white/70 leading-relaxed">
                    Li e aceito os{' '}
                    <Link href="/terms" target="_blank" className="text-primary underline hover:text-primary/80">
                      Termos de Uso
                    </Link>{' '}
                    e a{' '}
                    <Link href="/privacy" target="_blank" className="text-primary underline hover:text-primary/80">
                      Política de Privacidade
                    </Link>
                    .
                  </span>
                </label>
                {errors.acceptTerms?.message && (
                  <p className="text-xs text-red-400 mt-1.5">{errors.acceptTerms.message}</p>
                )}
              </div>
              <Button
                variant="gradient"
                size="lg"
                type="submit"
                className="w-full"
                loading={isLoading}
              >
                Criar conta gratuita
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>

            {/* Cadastro social — o backend cria a conta na hora quando o
                email ainda não existe (mesmo fluxo OAuth do login) */}
            <div className="relative flex items-center gap-3 pt-2">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-white/40">ou cadastre-se com</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
            <GoogleAuthButton label="Cadastrar com Google" />
          </CardContent>

          <CardFooter>
            <p className="text-sm text-white/50 text-center w-full">
              Já tem uma conta?{' '}
              <Link href="/login" className="text-primary hover:text-primary/80 font-medium transition-colors">
                Fazer login
              </Link>
            </p>
          </CardFooter>
        </Card>
      </motion.div>
    </div>
  );
}
