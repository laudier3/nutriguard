'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, Shield, ArrowRight, ChefHat, Sparkles } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [showTwoFactor, setShowTwoFactor] = useState(false);
  const [twoFactorToken, setTwoFactorToken] = useState('');
  const [twoFactorUserId, setTwoFactorUserId] = useState('');
  const { login, completeTwoFactor } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true);
    try {
      await login(data.email, data.password);

      // Check if 2FA is required
      const stored = localStorage.getItem('access_token');
      if (!stored) {
        // Might need 2FA
        const requiresTwoFactor = searchParams.get('requiresTwoFactor');
        if (requiresTwoFactor) {
          // Find the tempToken
          setTwoFactorUserId(requiresTwoFactor);
          setShowTwoFactor(true);
          setIsLoading(false);
          return;
        }
      }

      toast.success('Login realizado com sucesso!');
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.push(redirect);
    } catch (error: any) {
      const message = error?.response?.data?.message || 'Credenciais inválidas';
      toast.error(message);

      // Handle 2FA requirement
      if (error?.response?.data?.requiresTwoFactor) {
        setTwoFactorUserId(error.response.data.userId);
        setShowTwoFactor(true);
      }
    } finally {
      if (!showTwoFactor) {
        setIsLoading(false);
      }
    }
  };

  const handleTwoFactorSubmit = async () => {
    if (twoFactorToken.length !== 6) {
      toast.error('Digite o código de 6 dígitos');
      return;
    }
    setIsLoading(true);
    try {
      await completeTwoFactor(twoFactorUserId, twoFactorToken);
      toast.success('Login realizado com sucesso!');
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.push(redirect);
    } catch (error: any) {
      toast.error('Código 2FA inválido');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      {/* Background gradient */}
      <div className="absolute inset-0 gradient-hero opacity-90" />
      <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-10" />

      {/* Animated background blobs */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl"
        animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.5, 0.3] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-emerald-400/20 rounded-full blur-3xl"
        animate={{ scale: [1.2, 1, 1.2], opacity: [0.4, 0.2, 0.4] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Content */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl gradient-brand shadow-lg shadow-primary/25 mb-4"
          >
            <ChefHat className="w-8 h-8 text-white" />
          </motion.div>
          <h1 className="text-2xl font-bold text-white">NutriGuard</h1>
          <p className="text-sm text-white/60 mt-1">Gestão de Segurança Alimentar</p>
        </div>

        <Card className="glass-strong border-white/10 shadow-2xl">
          <CardHeader>
            <CardTitle className="text-white">
              <AnimatePresence mode="wait">
                {showTwoFactor ? (
                  <motion.div
                    key="2fa"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                  >
                    Verificação em 2 Fatores
                  </motion.div>
                ) : (
                  <motion.div
                    key="login"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                  >
                    Bem-vindo de volta
                  </motion.div>
                )}
              </AnimatePresence>
            </CardTitle>
            <CardDescription className="text-white/50">
              {showTwoFactor
                ? 'Digite o código do seu aplicativo autenticador'
                : 'Entre na sua conta para continuar'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <AnimatePresence mode="wait">
              {showTwoFactor ? (
                <motion.div
                  key="2fa-form"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-4"
                >
                  <div className="flex justify-center">
                    <Shield className="w-16 h-16 text-primary" />
                  </div>
                  <Input
                    label="Código 2FA"
                    placeholder="000000"
                    maxLength={6}
                    value={twoFactorToken}
                    onChange={(e) => setTwoFactorToken(e.target.value.replace(/\D/g, ''))}
                    className="text-center text-2xl tracking-[0.5em] font-mono"
                    icon={<Shield className="h-4 w-4" />}
                  />
                  <Button
                    variant="gradient"
                    size="lg"
                    className="w-full"
                    loading={isLoading}
                    onClick={handleTwoFactorSubmit}
                  >
                    Verificar
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowTwoFactor(false)}
                    className="w-full text-sm text-white/50 hover:text-white/80 transition-colors"
                  >
                    Voltar ao login
                  </button>
                </motion.div>
              ) : (
                <motion.form
                  key="login-form"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  onSubmit={handleSubmit(onSubmit)}
                  className="space-y-4"
                >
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
                  <div className="flex items-center justify-between">
                    <Link
                      href="/forgot-password"
                      className="text-sm text-primary hover:text-primary/80 transition-colors"
                    >
                      Esqueceu a senha?
                    </Link>
                  </div>
                  <Button
                    variant="gradient"
                    size="lg"
                    type="submit"
                    className="w-full"
                    loading={isLoading}
                  >
                    Entrar
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </motion.form>
              )}
            </AnimatePresence>
          </CardContent>

          <CardFooter className="flex flex-col space-y-2">
            <p className="text-sm text-white/50">
              Não tem uma conta?{' '}
              <Link href="/register" className="text-primary hover:text-primary/80 font-medium transition-colors">
                Criar conta gratuita
              </Link>
            </p>
          </CardFooter>
        </Card>

        {/* Features */}
        <div className="mt-8 grid grid-cols-3 gap-4">
          {[
            { icon: Shield, label: 'Segurança LGPD' },
            { icon: Sparkles, label: 'Checklists IA' },
            { icon: ChefHat, label: 'Conformidade ANVISA' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="text-center">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white/10 mb-2">
                <Icon className="w-5 h-5 text-white/70" />
              </div>
              <p className="text-xs text-white/50">{label}</p>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
