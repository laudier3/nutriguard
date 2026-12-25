'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Bell, CheckCheck, SearchCheck, FileText, CreditCard, Users, GraduationCap, Clock, Trash2, ExternalLink, Loader2, AlertCircle, RefreshCw, ArrowRight, Scale, Droplets, MessageSquareText, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { PushToggle } from '@/components/shared/push-toggle';
import { notificationsApi } from '@/lib/api-services';
import { api } from '@/lib/api';
import { isPushSupported, getCurrentPushSubscription } from '@/lib/push';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const typeStyles: Record<string, { icon: any; color: string; bg: string }> = {
  inspection: { icon: SearchCheck, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  document: { icon: FileText, color: 'text-violet-500', bg: 'bg-violet-500/10' },
  payment: { icon: CreditCard, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  client: { icon: Users, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  training: { icon: GraduationCap, color: 'text-rose-500', bg: 'bg-rose-500/10' },
  patient_weight: { icon: Scale, color: 'text-teal-500', bg: 'bg-teal-500/10' },
  patient_water: { icon: Droplets, color: 'text-sky-500', bg: 'bg-sky-500/10' },
  patient_note: { icon: MessageSquareText, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
};

const formatTimeAgo = (dateStr: string) => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 60) return `Há ${minutes} min`;
  if (hours < 24) return `Há ${hours}h`;
  if (days < 7) return `Há ${days}d`;
  return new Date(dateStr).toLocaleDateString('pt-BR');
};

// Rotas internas conhecidas do app — o botão "Ir para a página" só aparece
// para estas; URLs externas (ex.: PDF de fatura no Stripe) não são navegadas.
const ALLOWED_ACTION_PREFIXES = [
  '/dashboard', '/clients', '/patients', '/calendar', '/checklists', '/inspections',
  '/reports', '/documents', '/planilhas', '/sheets', '/feedback', '/recipes',
  '/labeling', '/suppliers', '/inventory', '/financeiro', '/financial', '/crm',
  '/contracts', '/training', '/affiliates', '/subscriptions', '/settings', '/portal',
];

// Notificações antigas apontavam para rotas que nunca existiram (404).
const LEGACY_ACTION_FIXES: Record<string, string> = {
  '/financeiro/assinatura': '/subscriptions/plans',
  '/financeiro/faturas': '/subscriptions/invoices',
};

/** Devolve uma rota interna válida (ou null) para o actionUrl da notificação. */
function resolveActionUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof window === 'undefined') return null;
  let path = raw;
  let search = '';
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return null; // externo — não navega
    path = url.pathname;
    search = url.search; // preserva ?tab=... (aba certa da ficha do paciente)
  } catch {
    // já é um caminho relativo
  }
  path = LEGACY_ACTION_FIXES[path] ?? path;
  if (!path.startsWith('/')) return null;
  return ALLOWED_ACTION_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))
    ? path + search
    : null;
}

export default function NotificationsPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [selected, setSelected] = useState<any | null>(null);

  const fetchNotifications = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await notificationsApi.getAll();
      setNotifications(data.data || data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar notificações');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAsRead = async (id: string) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch { toast.error('Erro ao marcar como lida'); }
  };

  const markAllAsRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      toast.success('Todas notificações marcadas como lidas');
    } catch { toast.error('Erro ao marcar todas como lidas'); }
  };

  const deleteNotification = async (id: string) => {
    try {
      await notificationsApi.delete(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      toast.success('Notificação removida');
    } catch { toast.error('Erro ao remover notificação'); }
  };

  const filtered = filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const selectedStyle = selected ? typeStyles[selected.type] || typeStyles.document : null;
  const SelectedIcon = selectedStyle?.icon;
  const selectedRoute = selected ? resolveActionUrl(selected.actionUrl) : null;

  // Abre a notificação: se tiver destino interno válido, navega direto para
  // a página certa (ex.: ficha do paciente na aba Evolução/Água); senão,
  // mostra a mensagem completa no modal.
  const openNotification = (notification: any) => {
    markAsRead(notification.id);
    const route = resolveActionUrl(notification.actionUrl);
    if (route) {
      router.push(route);
    } else {
      setSelected(notification);
    }
  };

  // Botão de teste de push na tela de notificações (confirma no aparelho)
  const [sendingTest, setSendingTest] = useState(false);
  const sendTestNotification = async () => {
    if (!isPushSupported()) {
      toast.error('Seu navegador não suporta notificações push.');
      return;
    }
    const sub = await getCurrentPushSubscription();
    if (!sub) {
      toast.error('Ative as notificações acima antes de enviar o teste.');
      return;
    }
    setSendingTest(true);
    try {
      const { data } = await api.post('/push/test');
      const sent = data?.sent ?? 0;
      if (sent > 0) {
        toast.success('Notificação de teste enviada — confira no seu aparelho.');
      } else {
        toast.error('Nenhum dispositivo recebeu o teste. Ative as notificações e tente de novo.');
      }
    } catch {
      toast.error('Não foi possível enviar o teste. Tente novamente.');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-3xl font-bold text-foreground">Notificações</h1><p className="text-muted-foreground mt-1">{unreadCount > 0 ? `${unreadCount} não lida(s)` : 'Todas lidas'}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={filter === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('all')}>Todas</Button>
          <Button variant={filter === 'unread' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('unread')}>Não lidas</Button>
          <Button variant="ghost" size="sm" onClick={markAllAsRead} disabled={unreadCount === 0}><CheckCheck className="h-4 w-4 mr-1" /> Marcar todas lidas</Button>
        </div>
      </div>

      {loading && <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}
      {error && <Card className="border-destructive/50 bg-destructive/5"><CardContent className="p-6 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3 min-w-0"><AlertCircle className="h-5 w-5 text-destructive flex-shrink-0" /><p className="text-sm">{error}</p></div><Button variant="outline" size="sm" onClick={fetchNotifications}><RefreshCw className="h-4 w-4 mr-2" />Tentar</Button></CardContent></Card>}

      <Card>
        <CardContent className="p-4 space-y-3">
          <PushToggle />
          <div className="flex justify-end border-t pt-3">
            <Button variant="outline" size="sm" onClick={sendTestNotification} disabled={sendingTest}>
              <Send className="h-4 w-4 mr-1" />
              {sendingTest ? 'Enviando…' : 'Enviar notificação de teste'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {!loading && !error && filtered.length === 0 && (
        <div className="text-center py-16"><Bell className="h-16 w-16 text-muted-foreground/20 mx-auto mb-4" /><h3 className="text-lg font-semibold text-foreground mb-2">Nenhuma notificação</h3><p className="text-muted-foreground">Você está em dia!</p></div>
      )}

      {!loading && !error && filtered.map((notification, index) => {
        const style = typeStyles[notification.type] || typeStyles.document;
        const Icon = style.icon;
        return (
          <motion.div key={notification.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.03 }}>
            <Card className={cn('hover:shadow-md transition-all duration-200 cursor-pointer', !notification.read && 'border-l-4 border-l-primary')} onClick={() => openNotification(notification)}>
              <CardContent className="p-4"><div className="flex items-start gap-4">
                <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl flex-shrink-0', style.bg)}><Icon className={cn('h-5 w-5', style.color)} /></div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between"><p className={cn('text-sm font-semibold', !notification.read ? 'text-foreground' : 'text-muted-foreground')}>{notification.title}</p><span className="flex items-center gap-1 text-xs text-muted-foreground flex-shrink-0 ml-2"><Clock className="h-3 w-3" />{formatTimeAgo(notification.createdAt)}</span></div>
                  <p className="text-sm text-muted-foreground mt-1">{notification.body}</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {notification.actionUrl && <Button variant="ghost" size="icon" className="h-8 w-8" title="Ver mensagem" onClick={(e) => { e.stopPropagation(); openNotification(notification); }}><ExternalLink className="h-4 w-4" /></Button>}
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); deleteNotification(notification.id); }}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div></CardContent>
            </Card>
          </motion.div>
        );
      })}

      {/* Modal com a mensagem completa — evita navegar para páginas que não existem */}
      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-w-md">
          {selected && selectedStyle && SelectedIcon && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl flex-shrink-0', selectedStyle.bg)}>
                    <SelectedIcon className={cn('h-5 w-5', selectedStyle.color)} aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <DialogTitle className="text-left">{selected.title}</DialogTitle>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" aria-hidden /> {formatTimeAgo(selected.createdAt)}
                    </p>
                  </div>
                </div>
              </DialogHeader>

              <p className="text-sm leading-relaxed text-muted-foreground">{selected.body}</p>

              {selectedRoute && (
                <DialogFooter>
                  <Button size="sm" onClick={() => { router.push(selectedRoute); setSelected(null); }}>
                    Ir para a página <ArrowRight className="h-4 w-4 ml-2" aria-hidden />
                  </Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
