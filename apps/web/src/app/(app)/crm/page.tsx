'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, TrendingUp, Phone, Mail, DollarSign, User, MoreVertical, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';
import { getInitials } from '@/lib/utils';

const funnelStages = [
  { key: 'LEAD', label: 'Leads', color: 'bg-blue-500', count: 24, value: 0 },
  { key: 'CONTACTED', label: 'Contatados', color: 'bg-violet-500', count: 18, value: 0 },
  { key: 'QUALIFIED', label: 'Qualificados', color: 'bg-amber-500', count: 12, value: 0 },
  { key: 'PROPOSAL', label: 'Proposta', color: 'bg-orange-500', count: 8, value: 45200 },
  { key: 'NEGOTIATION', label: 'Negociação', color: 'bg-rose-500', count: 5, value: 28700 },
  { key: 'WON', label: 'Ganhos', color: 'bg-emerald-500', count: 4, value: 23500 },
];

const mockLeads = [
  { id: '1', name: 'Restaurante Italia', email: 'contato@italia.com', phone: '(11) 95555-1234', company: 'Italia Restaurantes', stage: 'PROPOSAL', value: 18000, assignedTo: 'João Silva' },
  { id: '2', name: 'Ana Beatriz - Chef', email: 'ana@chef.com', phone: '(21) 96666-5678', company: 'Chef Consultoria', stage: 'QUALIFIED', value: 9500, assignedTo: 'Maria Santos' },
  { id: '3', name: 'Supermercado Econômico', email: 'compras@economico.com', phone: '(31) 97777-9012', company: 'Econômico Ltda', stage: 'NEGOTIATION', value: 24000, assignedTo: 'João Silva' },
  { id: '4', name: 'Padaria Bella Vista', email: 'admin@bellavista.com', phone: '(41) 98888-3456', company: 'Bella Vista', stage: 'LEAD', value: null, assignedTo: 'Pedro Costa' },
  { id: '5', name: 'Carlos Hotel Fazenda', email: 'carlos@fazenda.com', phone: '(51) 94444-7890', company: 'Hotel Fazenda', stage: 'PROPOSAL', value: 32000, assignedTo: 'Maria Santos' },
];

const stageLabels: Record<string, string> = {
  LEAD: 'Lead', CONTACTED: 'Contatado', QUALIFIED: 'Qualificado', PROPOSAL: 'Proposta', NEGOTIATION: 'Negociação', WON: 'Ganho', LOST: 'Perdido',
};

export default function CrmPage() {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'funnel' | 'list'>('list');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold text-foreground">CRM</h1><p className="text-muted-foreground mt-1">Gerencie leads e pipeline de vendas</p></div>
        <div className="flex gap-2">
          <Button variant={viewMode === 'list' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('list')}>Lista</Button>
          <Button variant={viewMode === 'funnel' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('funnel')}>Funil</Button>
          <Button variant="gradient" size="sm"><Plus className="h-4 w-4 mr-2" /> Novo Lead</Button>
        </div>
      </div>

      {/* Funnel View */}
      {viewMode === 'funnel' && (
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-foreground mb-6">Pipeline de Vendas</h3>
            <div className="space-y-2">
              {funnelStages.map((stage, i) => {
                const maxCount = Math.max(...funnelStages.map((s) => s.count), 1);
                const width = (stage.count / maxCount) * 100;
                return (
                  <div key={stage.key} className="flex items-center gap-3">
                    <span className="text-xs font-medium text-muted-foreground w-24 text-right">{stage.label}</span>
                    <div className="flex-1 h-8 bg-muted rounded-lg overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${width}%` }}
                        transition={{ duration: 0.8, delay: i * 0.1 }}
                        className={cn('h-full rounded-lg flex items-center justify-end px-3', stage.color)}
                      >
                        <span className="text-white text-xs font-bold">{stage.count}</span>
                      </motion.div>
                    </div>
                    {stage.value > 0 && <span className="text-xs text-muted-foreground w-20">{formatCurrency(stage.value)}</span>}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {funnelStages.filter(s => s.key !== 'WON').slice(0, 4).map((stage) => (
          <Card key={stage.key}><CardContent className="p-4 text-center">
            <div className={cn('inline-flex items-center justify-center w-8 h-8 rounded-lg mb-2', stage.color, 'text-white')}><span className="text-xs font-bold">{stage.count}</span></div>
            <p className="text-xs text-muted-foreground">{stage.label}</p>
          </CardContent></Card>
        ))}
      </div>

      {/* Leads List */}
      <Card><CardContent className="p-4">
        <Input placeholder="Buscar leads..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
      </CardContent></Card>

      <div className="space-y-2">
        {mockLeads.map((lead, i) => (
          <motion.div key={lead.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/crm/leads/${lead.id}`)}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-10 h-10 rounded-xl gradient-brand text-white text-sm font-bold">{getInitials(lead.name)}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">{lead.name}</h3>
                      <span className="text-xs px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">{stageLabels[lead.stage]}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {lead.email}</span>
                      <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {lead.phone}</span>
                      <span className="flex items-center gap-1"><User className="h-3 w-3" /> {lead.assignedTo}</span>
                    </div>
                  </div>
                  {lead.value && <span className="text-sm font-bold text-foreground">{formatCurrency(lead.value)}</span>}
                  <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
