'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell, CheckCheck, SearchCheck, FileText, CreditCard,
  Users, GraduationCap, Clock, Trash2, ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const mockNotifications = [
  {
    id: '1',
    type: 'inspection',
    title: 'Inspeção concluída',
    body: 'Inspeção no Restaurante Sabor & Arte foi concluída com score 92%.',
    read: false,
    createdAt: '2026-07-28T09:30:00',
    actionUrl: '/inspections/i1',
  },
  {
    id: '2',
    type: 'document',
    title: 'Documento atualizado',
    body: 'O Manual de Boas Práticas foi atualizado para a versão 3.2.',
    read: false,
    createdAt: '2026-07-28T08:15:00',
    actionUrl: '/documents/d1',
  },
  {
    id: '3',
    type: 'payment',
    title: 'Fatura disponível',
    body: 'Sua fatura do mês de Agosto/2026 no valor de R$ 247,00 está disponível.',
    read: true,
    createdAt: '2026-07-27T14:00:00',
    actionUrl: '/subscriptions/invoices',
  },
  {
    id: '4',
    type: 'client',
    title: 'Novo cliente cadastrado',
    body: 'João Silva cadastrou o cliente Padaria Central.',
    read: true,
    createdAt: '2026-07-26T16:45:00',
    actionUrl: '/clients/4',
  },
  {
    id: '5',
    type: 'training',
    title: 'Treinamento disponível',
    body: 'Novo curso "Boas Práticas de Fabricação" já está disponível na plataforma.',
    read: true,
    createdAt: '2026-07-25T11:00:00',
    actionUrl: '/training/courses/bpf',
  },
];

const typeStyles: Record<string, { icon: any; color: string; bg: string }> = {
  inspection: { icon: SearchCheck, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  document: { icon: FileText, color: 'text-violet-500', bg: 'bg-violet-500/10' },
  payment: { icon: CreditCard, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  client: { icon: Users, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  training: { icon: GraduationCap, color: 'text-rose-500', bg: 'bg-rose-500/10' },
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState(mockNotifications);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  };

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success('Todas notificações marcadas como lidas');
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    toast.success('Notificação removida');
  };

  const filtered = filter === 'unread'
    ? notifications.filter((n) => !n.read)
    : notifications;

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

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Notificações</h1>
          <p className="text-muted-foreground mt-1">
            {unreadCount > 0 ? `${unreadCount} não lida(s)` : 'Todas lidas'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            Todas
          </Button>
          <Button
            variant={filter === 'unread' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('unread')}
          >
            Não lidas
          </Button>
          <Button variant="ghost" size="sm" onClick={markAllAsRead} disabled={unreadCount === 0}>
            <CheckCheck className="h-4 w-4 mr-1" /> Marcar todas lidas
          </Button>
        </div>
      </div>

      {/* Notification list */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <Bell className="h-16 w-16 text-muted-foreground/20 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">Nenhuma notificação</h3>
            <p className="text-muted-foreground">Você está em dia!</p>
          </div>
        ) : (
          filtered.map((notification, index) => {
            const style = typeStyles[notification.type] || typeStyles.document;
            const Icon = style.icon;
            return (
              <motion.div
                key={notification.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
              >
                <Card
                  className={cn(
                    'hover:shadow-md transition-all duration-200 cursor-pointer',
                    !notification.read && 'border-l-4 border-l-primary',
                  )}
                  onClick={() => markAsRead(notification.id)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4">
                      <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl flex-shrink-0', style.bg)}>
                        <Icon className={cn('h-5 w-5', style.color)} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className={cn('text-sm font-semibold', !notification.read ? 'text-foreground' : 'text-muted-foreground')}>
                            {notification.title}
                          </p>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground flex-shrink-0 ml-2">
                            <Clock className="h-3 w-3" />
                            {formatTimeAgo(notification.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">{notification.body}</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {notification.actionUrl && (
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); deleteNotification(notification.id); }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
