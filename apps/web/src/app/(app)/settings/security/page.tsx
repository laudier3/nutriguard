'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Key, Smartphone, Lock, Loader2, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

export default function SecuritySettingsPage() {
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const { user, refreshUser } = useAuth();

  // 2FA state
  const [show2faSetup, setShow2faSetup] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [twoFactorSecret, setTwoFactorSecret] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [enabling2FA, setEnabling2FA] = useState(false);
  const [verifying2FA, setVerifying2FA] = useState(false);
  const [disabling2FA, setDisabling2FA] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error('Preencha todos os campos');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('A nova senha deve ter pelo menos 8 caracteres');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }
    setIsLoading(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      toast.success('Senha alterada com sucesso! Você receberá um email de confirmação.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao alterar senha');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnable2FA = async () => {
    setEnabling2FA(true);
    try {
      const { data } = await authApi.enable2FA();
      setQrCode(data.qrCode);
      setTwoFactorSecret(data.secret);
      setShow2faSetup(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao gerar QR Code');
    } finally {
      setEnabling2FA(false);
    }
  };

  const handleVerify2FA = async () => {
    if (!verifyToken || verifyToken.length < 6) {
      toast.error('Digite o código de 6 dígitos');
      return;
    }
    setVerifying2FA(true);
    try {
      await authApi.verify2FA(verifyToken);
      toast.success('2FA ativado com sucesso!');
      setShow2faSetup(false);
      setQrCode(null);
      setVerifyToken('');
      await refreshUser();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Código inválido');
    } finally {
      setVerifying2FA(false);
    }
  };

  const handleDisable2FA = async () => {
    setDisabling2FA(true);
    try {
      await authApi.disable2FA();
      toast.success('2FA desabilitado');
      await refreshUser();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao desabilitar 2FA');
    } finally {
      setDisabling2FA(false);
    }
  };

  const cancel2FASetup = () => {
    setShow2faSetup(false);
    setQrCode(null);
    setVerifyToken('');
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
              <Input label="Senha atual" type={showCurrentPassword ? 'text' : 'password'} icon={<Lock className="h-4 w-4" />} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <Input label="Nova senha" type="password" icon={<Lock className="h-4 w-4" />} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <Input label="Confirmar nova senha" type="password" icon={<Lock className="h-4 w-4" />} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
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
        <CardContent className="space-y-4">
          {!show2faSetup ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {user?.twoFactorEnabled ? (
                    <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-success" /> 2FA Ativado</span>
                  ) : (
                    '2FA Desativado'
                  )}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {user?.twoFactorEnabled
                    ? 'Sua conta está protegida com autenticação de 2 fatores'
                    : 'Use um app autenticador como Google Authenticator'}
                </p>
              </div>
              {user?.twoFactorEnabled ? (
                <Button variant="outline" onClick={handleDisable2FA} disabled={disabling2FA}>
                  {disabling2FA ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  Desativar
                </Button>
              ) : (
                <Button variant="gradient" onClick={handleEnable2FA} disabled={enabling2FA}>
                  {enabling2FA ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  Ativar 2FA
                </Button>
              )}
            </div>
          ) : (
            /* 2FA Setup Flow */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-foreground">Configure seu app autenticador</p>
                <Button variant="ghost" size="sm" onClick={cancel2FASetup}><X className="h-4 w-4" /></Button>
              </div>

              {/* QR Code */}
              {qrCode && (
                <div className="flex flex-col items-center gap-4 p-6 bg-white rounded-xl border">
                  <img src={qrCode} alt="QR Code 2FA" className="w-48 h-48" />
                  <p className="text-xs text-muted-foreground text-center">
                    Escaneie o QR code com Google Authenticator, Authy ou Microsoft Authenticator
                  </p>
                  {/* Manual secret fallback */}
                  <div className="w-full p-3 bg-muted rounded-lg text-center">
                    <p className="text-xs text-muted-foreground mb-1">Ou insira o código manualmente:</p>
                    <code className="text-sm font-mono font-bold text-foreground select-all">{twoFactorSecret}</code>
                  </div>
                </div>
              )}

              {/* Token verification */}
              <div className="space-y-3">
                <label className="text-sm font-medium text-foreground">Código de verificação</label>
                <div className="flex gap-2">
                  <Input
                    placeholder="000000"
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    maxLength={6}
                    className="text-center text-lg tracking-widest"
                  />
                  <Button variant="gradient" onClick={handleVerify2FA} disabled={verifying2FA || verifyToken.length < 6}>
                    {verifying2FA ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                    Verificar
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Digite o código de 6 dígitos exibido no seu app autenticador
                </p>
              </div>
            </div>
          )}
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
