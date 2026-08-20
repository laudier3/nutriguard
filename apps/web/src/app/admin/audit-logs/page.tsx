'use client';

import { motion } from 'framer-motion';
import { ScrollText, Search } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const mockLogs = [
  { id: '1', action: 'LOGIN', user: 'admin@nutriguards.com', target: '—', createdAt: '2026-08-01T10:30:00Z' },
  { id: '2', action: 'CREATE_USER', user: 'admin@nutriguards.com', target: 'joao@email.com', createdAt: '2026-08-01T09:15:00Z' },
  { id: '3', action: 'UPDATE_COMPANY', user: 'admin@nutriguards.com', target: 'Empresa ABC', createdAt: '2026-07-31T16:45:00Z' },
  { id: '4', action: 'DELETE_INSPECTION', user: 'supervisor@email.com', target: 'INS-001', createdAt: '2026-07-31T14:20:00Z' },
  { id: '5', action: 'CANCEL_SUBSCRIPTION', user: 'admin@nutriguards.com', target: 'SUB-042', createdAt: '2026-07-31T11:00:00Z' },
];

const ACTION_COLORS: Record<string, string> = {
  LOGIN: 'bg-blue-500/10 text-blue-500',
  CREATE_USER: 'bg-emerald-500/10 text-emerald-500',
  UPDATE_COMPANY: 'bg-amber-500/10 text-amber-500',
  DELETE_INSPECTION: 'bg-red-500/10 text-red-500',
  CANCEL_SUBSCRIPTION: 'bg-violet-500/10 text-violet-500',
};

export default function AdminAuditLogsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Auditoria</h2>
        <p className="text-muted-foreground mt-1">Registro de todas as ações na plataforma</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por usuário ou ação..." className="pl-9" />
        </div>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              <th className="text-left p-4 font-medium text-muted-foreground">Ação</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Usuário</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Alvo</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Data/Hora</th>
            </tr></thead>
            <tbody>
              {mockLogs.map((log) => (
                <tr key={log.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="p-4">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${ACTION_COLORS[log.action] || 'bg-muted text-muted-foreground'}`}>
                      {log.action.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="p-4 text-muted-foreground font-mono text-xs">{log.user}</td>
                  <td className="p-4 text-muted-foreground">{log.target}</td>
                  <td className="p-4 text-muted-foreground">{new Date(log.createdAt).toLocaleString('pt-BR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
