'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Monitor, Smartphone, Tablet, X, Clock, Loader2, ShieldCheck, History, MonitorSmartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { authApi } from '@/lib/api';
import { useAuth } from '@/stores/auth-store';
import { toast } from 'sonner';

type Session = {
  id: string;
  device?: string | null;
  ip?: string | null;
  location?: string | null;
  userAgent?: string | null;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
};

const deviceIcons: Record<string, any> = {
  Mac: Monitor, Windows: Monitor, Linux: Monitor,
  iPhone: Smartphone, Android: Smartphone,
  iPad: Tablet,
};

// Extrai o navegador do user agent ("Chrome 126", "Safari 18", "Firefox 128"…)
function parseBrowser(userAgent?: string | null): string {
  if (!userAgent) return 'Navegador desconhecido';
  const match = userAgent.match(/(Chrome|Safari|Firefox|Edge|Edg|Opera|OPR)\/([\d.]+)/);
  if (!match) return 'Navegador desconhecido';
  const name = match[1] === 'Edg' ? 'Edge' : match[1] === 'OPR' ? 'Opera' : match[1];
  return `${name} ${match[2].split('.')[0]}`;
}

// Limite de sessões simultâneas por plano (espelho da regra da API)
const SESSION_LIMITS: Record<string, number> = {
  FREE: 2,
  START: 3,
  PRO: 4,
  BUSINESS: 5,
  ENTERPRISE: 6,
};

export default function SessionsSettingsPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [closedFromLogin, setClosedFromLogin] = useState<Array<{ device: string; location: string | null; closedAt: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<Session | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const { data } = await authApi.getSessions();
      setSessions(Array.isArray(data?.sessions) ? data.sessions : Array.isArray(data) ? data : []);
      setClosedFromLogin(data?.closedFromLoginHistory ?? []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao carregar sessões');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleRevoke = async () => {
    if (!sessionToRevoke) return;
    setRevoking(true);
    try {
      await authApi.revokeSession(sessionToRevoke.id);
      toast.success('Sessão encerrada');
      setSessionToRevoke(null);
      await loadSessions();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao encerrar sessão');
    } finally {
      setRevoking(false);
    }
  };

  const handleRevokeAll = async () => {
    setRevoking(true);
    try {
      const { data } = await authApi.revokeAllSessions();
      toast.success(data?.message || 'Outras sessões encerradas');
      setConfirmAll(false);
      await loadSessions();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao encerrar sessões');
    } finally {
      setRevoking(false);
    }
  };

  const othersCount = sessions.filter((s) => !s.isCurrent).length;
  const sessionLimit = SESSION_LIMITS[user?.plan?.plan || 'FREE'] ?? 2;
  const atLimit = sessions.length >= sessionLimit;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Sessões Ativas</h2>
        <p className="text-muted-foreground mt-1">Gerencie os dispositivos conectados à sua conta</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dispositivos Conectados</CardTitle>
          <CardDescription>
            {sessions.length} de {sessionLimit} sessão(ões) usada(s) no seu plano
            {atLimit && (
              <span className="block mt-1 text-amber-600 font-medium">
                Limite do plano atingido — encerre uma sessão para conectar um novo dispositivo.
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Nenhuma sessão ativa encontrada.
            </p>
          ) : (
            sessions.map((session) => {
              const device = session.device || 'Dispositivo';
              const Icon = deviceIcons[device] || Monitor;
              return (
                <div key={session.id} className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-background border border-border">
                      <Icon className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-foreground">
                          {device} · {parseBrowser(session.userAgent)}
                        </p>
                        {session.isCurrent && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                            Atual
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        {session.ip && <span>IP: {session.ip}</span>}
                        {session.location && <span>{session.location}</span>}
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {session.isCurrent
                            ? 'Ativo agora'
                            : new Date(session.lastActiveAt).toLocaleString('pt-BR')}
                        </span>
                      </div>
                    </div>
                  </div>
                  {!session.isCurrent && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => setSessionToRevoke(session)}
                      title="Encerrar sessão"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" /> Encerrar Todas as Sessões
          </CardTitle>
          <CardDescription>Isso desconectará todos os dispositivos, exceto o atual</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            className="text-destructive hover:bg-destructive/10"
            disabled={othersCount === 0 || loading}
            onClick={() => setConfirmAll(true)}
          >
            Encerrar todas as outras sessões{othersCount > 0 ? ` (${othersCount})` : ''}
          </Button>
        </CardContent>
      </Card>

      {/* Histórico: sessões encerradas pela tela de login (item 6 do prompt) */}
      {closedFromLogin.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-muted-foreground" /> Sessões encerradas na tela de login
            </CardTitle>
            <CardDescription>Quando o limite de dispositivos é atingido, você pode encerrar um acesso direto no login</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {closedFromLogin.map((entry, i) => (
              <div key={i} className="flex items-center justify-between gap-3 text-sm rounded-lg bg-muted/40 px-3 py-2">
                <span className="flex items-center gap-2 min-w-0">
                  <MonitorSmartphone className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  <span className="truncate">{entry.device}</span>
                  {entry.location && <span className="text-xs text-muted-foreground">· {entry.location}</span>}
                </span>
                <span className="text-xs text-muted-foreground flex-shrink-0">
                  {new Date(entry.closedAt).toLocaleString('pt-BR', {
                    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Confirmação de encerrar uma sessão */}
      <ConfirmDialog
        open={!!sessionToRevoke}
        onOpenChange={(open) => !open && setSessionToRevoke(null)}
        title="Encerrar sessão?"
        description={
          sessionToRevoke
            ? `O dispositivo ${sessionToRevoke.device || 'desconhecido'} será desconectado e precisará fazer login novamente.`
            : ''
        }
        confirmLabel="Encerrar sessão"
        variant="warning"
        icon={X}
        loading={revoking}
        onConfirm={handleRevoke}
      />

      {/* Confirmação de encerrar todas */}
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Encerrar todas as outras sessões?"
        description={`${othersCount} dispositivo(s) serão desconectados e precisarão fazer login novamente. Sua sessão atual continua ativa.`}
        confirmLabel="Encerrar todas"
        variant="warning"
        icon={X}
        loading={revoking}
        onConfirm={handleRevokeAll}
      />
    </motion.div>
  );
}
