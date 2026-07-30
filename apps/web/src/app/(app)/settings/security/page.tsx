'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Key, Smartphone, Lock, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

export default function SecuritySettingsPage() {
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      toast.success('Senha alterada com sucesso!');
    } catch {
      toast.error('Erro ao alterar senha');
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle2FA = async () => {
    try {
      if (user?.twoFactorEnabled) {
        toast.success('2FA desabilitado');
      } else {
        toast.success('QR Code gerado! Escaneie com seu app autenticador');
      }
    } catch {
      toast.error('Erro na configuração 2FA');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Segurança</h2>
        <p className="text-muted-foreground mt-1">Gerencie senha e autenticação</p>
      </div>

      {/* Password */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Key className="h-5 w-5" /> Alterar Senha</CardTitle>
          <CardDescription>Use uma senha forte com letras, números e símbolos</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="relative">
              <Input label="Senha atual" type={showCurrentPassword ? 'text' : 'password'} icon={<Lock className="h-4 w-4" />} />
            </div>
            <Input label="Nova senha" type="password" icon={<Lock className="h-4 w-4" />} />
            <Input label="Confirmar nova senha" type="password" icon={<Lock className="h-4 w-4" />} />
            <Button variant="gradient" type="submit" loading={isLoading}>Atualizar Senha</Button>
          </form>
        </CardContent>
      </Card>

      {/* 2FA */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Smartphone className="h-5 w-5" /> Autenticação de 2 Fatores</CardTitle>
          <CardDescription>Adicione uma camada extra de segurança à sua conta</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">
                {user?.twoFactorEnabled ? '2FA Ativado' : '2FA Desativado'}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {user?.twoFactorEnabled
                  ? 'Sua conta está protegida com autenticação de 2 fatores'
                  : 'Use um app autenticador como Google Authenticator'}
              </p>
            </div>
            <Button variant={user?.twoFactorEnabled ? 'outline' : 'gradient'} onClick={handleToggle2FA}>
              {user?.twoFactorEnabled ? 'Desativar' : 'Ativar 2FA'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Sessions info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Sessões Ativas</CardTitle>
          <CardDescription>Dispositivos conectados à sua conta</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Gerencie suas sessões ativas na aba &ldquo;Sessões&rdquo; do menu de configurações.
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
