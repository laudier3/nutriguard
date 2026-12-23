'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, Shield, ArrowRight, ChefHat, Sparkles, Smartphone, WifiOff } from 'lucide-react';
import { useAuth, type LoginResult } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { GoogleAuthButton } from '@/components/shared/google-auth-button';

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [showTwoFactor, setShowTwoFactor] = useState(false);
  const [twoFactorToken, setTwoFactorToken] = useState('');
  const [twoFactorUserId, setTwoFactorUserId] = useState('');
  // Painel "encerrar sessão e entrar" (limite atingido — senha já validada)
  const [sessionLimitInfo, setSessionLimitInfo] = useState<LoginResult | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  // tempToken do fluxo OAuth do Google (vem do sessionStorage via google-handler)
  const [twoFactorTempToken, setTwoFactorTempToken] = useState('');
  const { login, completeTwoFactor, resolveSessionLogin } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Offline: permite continuar com a sessão salva neste aparelho
  const [isOffline, setIsOffline] = useState(
    typeof navigator === 'undefined' ? false : !navigator.onLine,
  );
  const [hasStoredSession, setHasStoredSession] = useState(false);

  useEffect(() => {
    const update = () => {
      setIsOffline(!navigator.onLine);
      setHasStoredSession(
        !!localStorage.getItem('access_token') && !!localStorage.getItem('user_data'),
      );
    };
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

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
      const result = await login(data.email, data.password);

      if (result.requiresTwoFactor) {
        setTwoFactorUserId(result.userId!);
        setShowTwoFactor(true);
        setIsLoading(false);
        return;
      }

      if (result.sessionLimitReached) {
        setSessionLimitInfo(result);
        setSelectedSessionId(result.sessions?.[result.sessions.length - 1]?.id ?? null); // mais antiga pré-selecionada
        setIsLoading(false);
        return;
      }

      toast.success('Login realizado com sucesso!');
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.push(redirect);
    } catch (error: any) {
      const message = error?.response?.data?.message || 'Credenciais inválidas';
      toast.error(message);
      setIsLoading(false);
    }
  };

  const handleTwoFactorSubmit = async () => {
    if (twoFactorToken.length !== 6) {
      toast.error('Digite o código de 6 dígitos');
      return;
    }
    setIsLoading(true);
    try {
      const result = await completeTwoFactor(twoFactorUserId, twoFactorToken, twoFactorTempToken || undefined);
      if (result.sessionLimitReached) {
        setSessionLimitInfo(result);
        setSelectedSessionId(result.sessions?.[result.sessions.length - 1]?.id ?? null);
        setShowTwoFactor(false);
        setIsLoading(false);
        return;
      }
      toast.success('Login realizado com sucesso!');
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.push(redirect);
    } catch (error: any) {
      toast.error('Código 2FA inválido');
    } finally {
      setIsLoading(false);
    }
  };

  // Encerra a sessão escolhida e entra
  const handleResolveSessions = async () => {
    if (!sessionLimitInfo?.resolveToken || !selectedSessionId) return;
    setResolving(true);
    try {
      const result = await resolveSessionLogin(sessionLimitInfo.resolveToken, [selectedSessionId]);
      if (result.sessionLimitReached) {
        setSessionLimitInfo(result);
        setSelectedSessionId(result.sessions?.[result.sessions.length - 1]?.id ?? null);
        return;
      }
      toast.success('Login realizado com sucesso!');
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.push(redirect);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível encerrar a sessão. Tente novamente.');
    } finally {
      setResolving(false);
    }
  };

  // Resultado do fluxo OAuth do Google (redirect):
  // - ?google=denied → usuário negou o consentimento no Google
  // - ?google=error  → falha no fluxo (state inválido, code reutilizado etc.)
  // - sessionStorage pending_google_2fa → conta tem 2FA: exibe o formulário
  //   de código deixado por /login/google-handler
  useEffect(() => {
    const reason = searchParams.get('google');
    if (reason === 'denied') {
      toast.error('Login com Google cancelado');
    } else if (reason === 'error') {
      toast.error('Não foi possível entrar com o Google. Tente novamente.');
    }

    try {
      const pending = sessionStorage.getItem('pending_google_2fa');
      if (pending) {
        sessionStorage.removeItem('pending_google_2fa');
        const { userId, tempToken } = JSON.parse(pending);
        if (userId) {
          setTwoFactorUserId(userId);
          setTwoFactorTempToken(typeof tempToken === 'string' ? tempToken : '');
          setShowTwoFactor(true);
        }
      }
    } catch {
      // sessionStorage indisponível (modo privado etc.) — segue o fluxo normal
    }
  }, [searchParams]);

  return (
    <div className="relative flex min-h-dvh overflow-hidden p-4 sm:p-6">
      {/* Background (gradiente + padrão de pontos + blobs) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute inset-0 gradient-hero opacity-90" />
        <div className="absolute inset-0 opacity-10 [background-image:radial-gradient(rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:24px_24px]" />

        {/* Animated background blobs */}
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

      {/* Content */}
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

          {isOffline && (
            <div className="mx-6 -mt-2 mb-2 rounded-lg bg-amber-500/10 border border-amber-400/30 px-4 py-3 text-sm">
              <p className="flex items-center gap-2 font-medium text-amber-200">
                <WifiOff className="h-4 w-4" /> Você está sem conexão
              </p>
              {hasStoredSession ? (
                <div className="mt-2 space-y-2">
                  <p className="text-white/70">
                    Este aparelho já tem uma sessão salva — você pode continuar usando o app offline.
                  </p>
                  <Button
                    type="button"
                    onClick={() => router.push('/dashboard')}
                    className="w-full"
                  >
                    Entrar sem conexão
                  </Button>
                </div>
              ) : (
                <p className="mt-1 text-white/70">
                  Para entrar pela primeira vez neste aparelho, conecte-se à internet.
                </p>
              )}
            </div>
          )}

          <CardContent>
            <AnimatePresence mode="wait">
              {sessionLimitInfo ? (
                <motion.div
                  key="session-limit"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-4"
                >
                  <div className="flex justify-center">
                    <Smartphone className="w-14 h-14 text-primary" />
                  </div>
                  <div className="text-center">
                    <h3 className="text-white font-semibold text-lg">Muitos aparelhos conectados</h3>
                    <p className="text-white/60 text-sm mt-1">
                      {sessionLimitInfo.message ||
                        'Você já está conectada em outros aparelhos. Quer encerrar um dos acessos e entrar aqui?'}
                    </p>
                    <p className="text-white/40 text-xs mt-1">
                      Sua senha já foi verificada. Escolha qual acesso encerrar — nenhum upgrade é necessário.
                    </p>
                  </div>

                  {/* Lista de sessões ativas (mais antiga primeiro) */}
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {[...(sessionLimitInfo.sessions ?? [])].reverse().map((session) => {
                      const selected = selectedSessionId === session.id;
                      const oldest = session.id === sessionLimitInfo.sessions?.[sessionLimitInfo.sessions.length - 1]?.id;
                      return (
                        <label
                          key={session.id}
                          className={cn(
                            'flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                            selected
                              ? 'border-primary bg-primary/10'
                              : 'border-white/10 hover:border-white/25',
                          )}
                        >
                          <input
                            type="radio"
                            name="session"
                            className="accent-emerald-500"
                            checked={selected}
                            onChange={() => setSelectedSessionId(session.id)}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-white font-medium truncate">
                              {session.device || 'Dispositivo'}
                              {oldest && (
                                <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                                  mais antigo
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-white/50 truncate">
                              Último acesso: {new Date(session.lastActiveAt).toLocaleString('pt-BR', {
                                day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                              })}
                              {session.location ? ` · ${session.location}` : ''}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex gap-3 pt-1">
                    <Button
                      variant="outline"
                      size="lg"
                      type="button"
                      className="flex-1"
                      onClick={() => {
                        setSessionLimitInfo(null);
                        setSelectedSessionId(null);
                      }}
                      disabled={resolving}
                    >
                      Cancelar
                    </Button>
                    <Button
                      variant="gradient"
                      size="lg"
                      type="button"
                      className="flex-1"
                      loading={resolving}
                      disabled={!selectedSessionId}
                      onClick={handleResolveSessions}
                    >
                      Encerrar e entrar
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </motion.div>
              ) : showTwoFactor ? (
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
                <motion.div
                  key="login-form"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-4"
                >
                  <motion.form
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

                  {/* Login social */}
                  <div className="relative flex items-center gap-3">
                    <div className="h-px flex-1 bg-white/10" />
                    <span className="text-xs text-white/40">ou continue com</span>
                    <div className="h-px flex-1 bg-white/10" />
                  </div>
                  <GoogleAuthButton />
                </motion.div>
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
        <div className="mt-8 grid grid-cols-3 gap-2 sm:gap-4">
          {[
            { icon: Shield, label: 'Segurança LGPD' },
            { icon: Sparkles, label: 'Checklists IA' },
            { icon: ChefHat, label: 'Conformidade ANVISA' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="text-center">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white/10 mb-2">
                <Icon className="w-5 h-5 text-white/70" />
              </div>
              <p className="text-[11px] sm:text-xs text-white/50">{label}</p>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
