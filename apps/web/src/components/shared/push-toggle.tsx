'use client';

// Toggle de notificações push do navegador (Web Push/VAPID).
// Estados: sem suporte · inscrito · não inscrito · permissão negada.

import { useEffect, useState } from 'react';
import { BellRing, BellOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import {
  isPushSupported,
  getCurrentPushSubscription,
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
      setStatus(ok ? 'unsubscribed' : 'subscribed');
      if (ok) toast.success('Notificações do navegador desativadas');
    } else {
      const result = await enablePushNotifications();
      if (result === 'enabled') {
        setStatus('subscribed');
        toast.success('Notificações ativadas! Você receberá os lembretes de água.');
      } else if (result === 'denied') {
        setStatus('denied');
        toast.error('Permissão negada — libere as notificações nas configurações do navegador');
      } else {
        setStatus('unsubscribed');
        toast.error('Não foi possível ativar as notificações');
      }
    }
  };

  // Reteste 23/12 (item 4): o usuário comprova a entrega no próprio
  // aparelho com uma notificação de teste real (endpoint /push/test).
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
    subscribed: 'Ativadas — você recebe lembretes neste dispositivo',
    unsubscribed: 'Desativadas',
    denied: 'Bloqueadas pelo navegador',
    unsupported: '',
  };

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {status === 'subscribed' ? (
          <BellRing className="h-4 w-4 shrink-0 text-emerald-500" />
        ) : status === 'loading' ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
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
  );
}
