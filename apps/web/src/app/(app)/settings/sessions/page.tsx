'use client';

import { motion } from 'framer-motion';
import { Monitor, Smartphone, Tablet, X, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

const sessions = [
  { id: 's1', device: 'Mac', browser: 'Chrome 126', ip: '192.168.1.1', location: 'São Paulo, SP', lastActive: new Date().toISOString(), isCurrent: true },
  { id: 's2', device: 'iPhone', browser: 'Safari 18', ip: '192.168.1.1', location: 'São Paulo, SP', lastActive: new Date(Date.now() - 3600000).toISOString(), isCurrent: false },
  { id: 's3', device: 'Windows', browser: 'Edge 126', ip: '10.0.0.1', location: 'Rio de Janeiro, RJ', lastActive: new Date(Date.now() - 86400000).toISOString(), isCurrent: false },
];

const deviceIcons: Record<string, any> = {
  Mac: Monitor, Windows: Monitor, Linux: Monitor,
  iPhone: Smartphone, Android: Smartphone,
  iPad: Tablet,
};

export default function SessionsSettingsPage() {
  const revokeSession = (id: string) => {
    toast.success('Sessão encerrada');
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Sessões Ativas</h2>
        <p className="text-muted-foreground mt-1">Gerencie os dispositivos conectados à sua conta</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dispositivos Conectados</CardTitle>
          <CardDescription>{sessions.length} sessão(s) ativa(s)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sessions.map((session) => {
            const Icon = deviceIcons[session.device] || Monitor;
            return (
              <div key={session.id} className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-background border border-border">
                    <Icon className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {session.device} · {session.browser}
                      </p>
                      {session.isCurrent && (
                        <span className="text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                          Atual
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span>IP: {session.ip}</span>
                      <span>{session.location}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {session.isCurrent ? 'Ativo agora' : new Date(session.lastActive).toLocaleString('pt-BR')}
                      </span>
                    </div>
                  </div>
                </div>
                {!session.isCurrent && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => revokeSession(session.id)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Encerrar Todas as Sessões</CardTitle>
          <CardDescription>Isso desconectará todos os dispositivos, exceto o atual</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="text-destructive hover:bg-destructive/10">
            Encerrar todas as outras sessões
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
