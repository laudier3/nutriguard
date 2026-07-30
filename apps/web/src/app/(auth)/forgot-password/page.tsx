'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Mail, ArrowLeft, ChefHat, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription } from '@/components/ui/card';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error('Digite seu email');
      return;
    }
    setIsLoading(true);
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch {
      toast.error('Erro ao enviar email de recuperação');
    } finally {
      setIsLoading(false);
    }
  };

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
        </div>

        <Card className="glass-strong border-white/10 shadow-2xl">
          {sent ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-6 text-center"
            >
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/20 mb-4">
                <CheckCircle2 className="w-8 h-8 text-primary" />
              </div>
              <CardTitle className="text-white mb-2">Email enviado!</CardTitle>
              <CardDescription className="text-white/50">
                Se o email existe, você receberá um link para redefinir sua senha.
              </CardDescription>
              <Link href="/login" className="inline-flex items-center text-primary hover:text-primary/80 mt-4 text-sm">
                <ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao login
              </Link>
            </motion.div>
          ) : (
            <>
              <CardHeader>
                <CardTitle className="text-white">Recuperar Senha</CardTitle>
                <CardDescription className="text-white/50">
                  Digite seu email para receber o link de recuperação
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Input
                    label="Email"
                    type="email"
                    placeholder="seu@email.com"
                    icon={<Mail className="h-4 w-4" />}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Button
                    variant="gradient"
                    size="lg"
                    type="submit"
                    className="w-full"
                    loading={isLoading}
                  >
                    Enviar link de recuperação
                  </Button>
                </form>
              </CardContent>
              <CardFooter>
                <Link
                  href="/login"
                  className="flex items-center text-sm text-white/50 hover:text-white/80 transition-colors mx-auto"
                >
                  <ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao login
                </Link>
              </CardFooter>
            </>
          )}
        </Card>
      </motion.div>
    </div>
  );
}
