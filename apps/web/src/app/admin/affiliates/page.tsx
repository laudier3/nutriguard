'use client';

import { motion } from 'framer-motion';
import { Users2, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const mockApplications = [
  { id: '1', name: 'Maria Silva', email: 'maria@email.com', status: 'PENDING', createdAt: '2026-07-28' },
  { id: '2', name: 'João Santos', email: 'joao@email.com', status: 'APPROVED', createdAt: '2026-07-25' },
  { id: '3', name: 'Ana Costa', email: 'ana@email.com', status: 'PENDING', createdAt: '2026-07-22' },
];

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  PENDING: { label: 'Pendente', icon: Clock, className: 'bg-amber-500/10 text-amber-500' },
  APPROVED: { label: 'Aprovado', icon: CheckCircle, className: 'bg-emerald-500/10 text-emerald-500' },
  REJECTED: { label: 'Rejeitado', icon: XCircle, className: 'bg-red-500/10 text-red-500' },
};

export default function AdminAffiliatesPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Afiliados</h2>
        <p className="text-muted-foreground mt-1">Gerenciar solicitações de afiliados</p>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              <th className="text-left p-4 font-medium text-muted-foreground">Nome</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Email</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Data</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
            </tr></thead>
            <tbody>
              {mockApplications.map((app) => {
                const config = STATUS_CONFIG[app.status];
                return (
                  <tr key={app.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    <td className="p-4 font-medium">{app.name}</td>
                    <td className="p-4 text-muted-foreground">{app.email}</td>
                    <td className="p-4">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${config.className}`}>
                        <config.icon className="h-3 w-3 mr-1" />{config.label}
                      </span>
                    </td>
                    <td className="p-4 text-muted-foreground">{new Date(app.createdAt).toLocaleDateString('pt-BR')}</td>
                    <td className="p-4">
                      <div className="flex gap-2">
                        {app.status === 'PENDING' && (
                          <>
                            <Button variant="outline" size="sm" className="text-emerald-500 hover:text-emerald-500">Aprovar</Button>
                            <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">Rejeitar</Button>
                          </>
                        )}
                        {app.status !== 'PENDING' && <Button variant="outline" size="sm">Ver detalhes</Button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
