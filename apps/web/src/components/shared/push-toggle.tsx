'use client';

// Toggle de notificações push do navegador (Web Push/VAPID).
// Estados: sem suporte · inscrito · não inscrito · permissão negada.
//
// Correções (24/12): o estado nunca fica preso em "Verificando…" (timeouts
// no lib/push); permissão BLOQUEADA é detectada já no carregamento e ganha
// instruções de como liberar (cadeado > Notificações > Permitir); o botão
// "Ativar" funciona depois da liberação manual.

import { useEffect, useState } from 'react';
import { BellRing, BellOff, Loader2, LockKeyhole } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import {
  isPushSupported,
  getCurrentPushSubscription,
  getPushPermissionState,
  enablePushNotifications,
  disablePushNotifications,
} from '@/lib/push';

type Status = 'unsupported' | 'loading' | 'subscribed' | 'unsubscribed' | 'denied';

export function PushToggle() {
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    let mounted = true;
    if (!isPushSupported()) {
      setStatus('unsupported');
      return;
    }
    // Permissão bloqueada é detectada ANTES da inscrição — o usuário vê a
    // orientação de como liberar em vez de um "Desativadas" enganoso.
    if (getPushPermissionState() === 'denied') {
      setStatus('denied');
      return;
    }
    getCurrentPushSubscription().then((sub) => {
      if (mounted) setStatus(sub ? 'subscribed' : 'unsubscribed');
    });
    return () => {
      mounted = false;
    };
  }, []);

  const toggle = async () => {
    if (status === 'loading') return;
    setStatus('loading');
    if (status === 'subscribed') {
      const ok = await disablePushNotifications();
      setStatus(ok ? 'subscribed' : 'unsubscribed');
      if (ok) toast.success('Notificações do navegador desativadas');
      else toast.error('Não foi possível desativar — tente novamente');
    } else {
      // Cobre também o estado 'denied': depois que o usuário libera no
      // navegador (cadeado > Notificações > Permitir), o requestPermission
      // volta 'granted' e a inscrição acontece normalmente.
      const result = await enablePushNotifications();
      if (result === 'enabled') {
        setStatus('subscribed');
        toast.success('Notificações ativadas! Você receberá os avisos neste dispositivo.');
      } else if (result === 'denied') {
        setStatus(getPushPermissionState() === 'denied' ? 'denied' : 'unsubscribed');
        toast.error(
          'Permissão negada. Para liberar: clique no cadeado ao lado do endereço do site → Notificações → Permitir, e depois clique em "Ativar" novamente.',
        );
      } else {
        setStatus('unsubscribed');
        toast.error('Não foi possível ativar as notificações');
      }
    }
  };

  // O usuário comprova a entrega no próprio aparelho com uma notificação
  // de teste real (endpoint /push/test).
  const [sendingTest, setSendingTest] = useState(false);
  const sendTest = async () => {
    setSendingTest(true);
    try {
      const { data } = await api.post('/push/test');
      const sent = data?.sent ?? 0;
      if (sent > 0) {
        toast.success('Notificação de teste enviada — confira no seu aparelho (com o app fechado ela aparece como notificação do sistema).');
      } else {
        toast.error('Nenhum dispositivo inscrito recebeu o teste. Tente ativar novamente.');
      }
    } catch {
      toast.error('Não foi possível enviar o teste. Tente novamente.');
    } finally {
      setSendingTest(false);
    }
  };

  if (status === 'unsupported') {
    return (
      <p className="text-xs text-muted-foreground">
        Seu navegador não suporta notificações push (use Chrome, Edge ou Firefox atualizados).
      </p>
    );
  }

  const labels: Record<Status, string> = {
    loading: 'Verificando…',
    subscribed: 'Ativadas — você recebe os avisos neste dispositivo',
    unsubscribed: 'Desativadas',
    denied: 'Bloqueadas pelo navegador',
    unsupported: '',
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'subscribed' ? (
            <BellRing className="h-4 w-4 shrink-0 text-emerald-500" />
          ) : status === 'loading' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
          ) : status === 'denied' ? (
            <LockKeyhole className="h-4 w-4 shrink-0 text-amber-500" />
          ) : (
            <BellOff className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <p className="text-xs text-muted-foreground truncate">{labels[status]}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {status === 'subscribed' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={sendTest}
              disabled={sendingTest}
            >
              {sendingTest ? 'Enviando…' : 'Enviar teste'}
            </Button>
          )}
          <Button
            variant={status === 'subscribed' ? 'outline' : 'default'}
            size="sm"
            className="shrink-0"
            onClick={toggle}
            disabled={status === 'loading'}
          >
            {status === 'loading' ? '…' : status === 'subscribed' ? 'Desativar' : 'Ativar'}
          </Button>
        </div>
      </div>

      {status === 'denied' && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-xs text-muted-foreground space-y-1">
          <p className="font-medium text-foreground">Como liberar as notificações neste navegador:</p>
          <ol className="list-decimal list-inside space-y-0.5">
            <li>Clique no <strong>cadeado</strong> ao lado do endereço do site;</li>
            <li>Abra <strong>Notificações</strong> e escolha <strong>Permitir</strong>;</li>
            <li>Volte aqui e clique em <strong>Ativar</strong>.</li>
          </ol>
          <p className="pt-1">Mesmo bloqueadas, você continua recebendo todos os avisos aqui em <strong>Notificações</strong> — o push é só um lembrete extra.</p>
        </div>
      )}
    </div>
  );
}
