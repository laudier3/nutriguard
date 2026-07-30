'use client';

import { motion } from 'framer-motion';
import { Users, Plus, MoreVertical, Shield, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn, getInitials } from '@/lib/utils';
import { toast } from 'sonner';

const mockTeam = [
  { id: '1', name: 'João Silva', email: 'joao@empresa.com', role: 'ADMIN', status: 'ACTIVE' },
  { id: '2', name: 'Maria Santos', email: 'maria@empresa.com', role: 'CONSULTANT', status: 'ACTIVE' },
  { id: '3', name: 'Pedro Costa', email: 'pedro@empresa.com', role: 'EMPLOYEE', status: 'ACTIVE' },
  { id: '4', name: 'Ana Oliveira', email: 'ana@empresa.com', role: 'CONSULTANT', status: 'INACTIVE' },
];

const roleLabels: Record<string, { label: string; color: string }> = {
  ADMIN: { label: 'Administrador', color: 'bg-violet-500/10 text-violet-500' },
  CONSULTANT: { label: 'Consultor', color: 'bg-blue-500/10 text-blue-500' },
  EMPLOYEE: { label: 'Funcionário', color: 'bg-emerald-500/10 text-emerald-500' },
  SUPERVISOR: { label: 'Supervisor', color: 'bg-amber-500/10 text-amber-500' },
};

export default function TeamSettingsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Equipe</h2>
          <p className="text-muted-foreground mt-1">Gerencie os membros da sua empresa</p>
        </div>
        <Button variant="gradient" size="sm">
          <Plus className="h-4 w-4 mr-2" /> Convidar Membro
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Membros ({mockTeam.length})</CardTitle>
          <CardDescription>Usuários com acesso à sua empresa</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {mockTeam.map((member) => (
            <div key={member.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-lg gradient-brand text-white text-sm font-bold">
                  {getInitials(member.name)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{member.name}</p>
                    <span className={cn('text-xs px-1.5 py-0.5 rounded-full font-medium', roleLabels[member.role]?.color)}>
                      {roleLabels[member.role]?.label || member.role}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{member.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn(
                  'text-xs px-2 py-0.5 rounded-full',
                  member.status === 'ACTIVE' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground',
                )}>
                  {member.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                </span>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </motion.div>
  );
}
