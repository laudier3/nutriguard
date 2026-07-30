'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, Search, SearchCheck, Filter, ArrowUpDown,
  CalendarDays, Clock, MapPin, Building2, User,
  AlertTriangle, CheckCircle2, Play, MoreVertical,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { getInitials } from '@/lib/utils';

const mockInspections = [
  {
    id: '1', title: 'Inspeção Sanitária - Sabor & Arte', status: 'COMPLETED', score: 92,
    client: { name: 'Sabor & Arte', segment: 'RESTAURANT' },
    inspector: { name: 'João Silva' },
    scheduledAt: '2026-07-28T09:00:00', completedAt: '2026-07-28T11:30:00',
    locationAddress: 'Rua das Flores, 123',
  },
  {
    id: '2', title: 'Inspeção BPF - Pão Dourado', status: 'IN_PROGRESS', score: null,
    client: { name: 'Padaria Pão Dourado', segment: 'BAKERY' },
    inspector: { name: 'Maria Santos' },
    scheduledAt: '2026-07-30T10:00:00', completedAt: null,
    locationAddress: 'Av. Principal, 456',
  },
  {
    id: '3', title: 'Auditoria HACCP - Bom Preço', status: 'SCHEDULED', score: null,
    client: { name: 'Supermercado Bom Preço', segment: 'SUPERMARKET' },
    inspector: { name: 'João Silva' },
    scheduledAt: '2026-08-01T08:00:00', completedAt: null,
    locationAddress: 'Rua do Comércio, 789',
  },
  {
    id: '4', title: 'Inspeção - QuickBite', status: 'COMPLETED', score: 65,
    client: { name: 'Lanchonete QuickBite', segment: 'SNACK_BAR' },
    inspector: { name: 'Pedro Costa' },
    scheduledAt: '2026-07-25T14:00:00', completedAt: '2026-07-25T16:00:00',
    locationAddress: 'Av. Central, 1000',
  },
  {
    id: '5', title: 'Vistoria - Carnes Nobres', status: 'CANCELLED', score: null,
    client: { name: 'Açougue Carnes Nobres', segment: 'BUTCHERY' },
    inspector: { name: 'Maria Santos' },
    scheduledAt: '2026-07-22T09:00:00', completedAt: null,
    locationAddress: 'Av. Brasil, 100',
  },
];

const statusStyles: Record<string, { label: string; color: string; bg: string; icon: any }> = {
  SCHEDULED: { label: 'Agendada', color: 'text-blue-500', bg: 'bg-blue-500/10', icon: CalendarDays },
  IN_PROGRESS: { label: 'Em Andamento', color: 'text-amber-500', bg: 'bg-amber-500/10', icon: Play },
  COMPLETED: { label: 'Concluída', color: 'text-success', bg: 'bg-success/10', icon: CheckCircle2 },
  CANCELLED: { label: 'Cancelada', color: 'text-muted-foreground', bg: 'bg-muted', icon: AlertTriangle },
};

export default function InspectionsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const router = useRouter();

  const filtered = mockInspections.filter((i) => {
    if (search && !i.title.toLowerCase().includes(search.toLowerCase()) && !i.client.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter && i.status !== statusFilter) return false;
    return true;
  });

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Inspeções</h1>
          <p className="text-muted-foreground mt-1">Gerencie todas as inspeções sanitárias</p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/inspections/new')}>
          <Plus className="h-4 w-4 mr-2" /> Nova Inspeção
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-[200px] max-w-md">
              <Input placeholder="Buscar inspeções..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {['', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((s) => (
              <Button key={s} variant={statusFilter === s ? 'default' : 'outline'} size="sm" onClick={() => setStatusFilter(s)}>
                {s === '' ? 'Todas' : statusStyles[s]?.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {filtered.map((insp, i) => {
          const status = statusStyles[insp.status];
          const StatusIcon = status.icon;
          return (
            <motion.div key={insp.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/inspections/${insp.id}`)}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl', status.bg)}>
                      <StatusIcon className={cn('h-5 w-5', status.color)} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground truncate">{insp.title}</h3>
                        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', status.bg, status.color)}>{status.label}</span>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Building2 className="h-3 w-3" /> {insp.client.name}</span>
                        <span className="flex items-center gap-1"><User className="h-3 w-3" /> {insp.inspector.name}</span>
                        {insp.locationAddress && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {insp.locationAddress}</span>}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      {insp.score !== null ? (
                        <span className={cn('text-lg font-bold', insp.score >= 80 ? 'text-success' : insp.score >= 60 ? 'text-warning' : 'text-destructive')}>
                          {insp.score}%
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(insp.scheduledAt).toLocaleDateString('pt-BR')}
                        </span>
                      )}
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
