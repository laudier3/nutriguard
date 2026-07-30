'use client';

import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Play, FileText, Edit, Trash2, CheckCircle2,
  Clock, MapPin, Building2, User, AlertTriangle,
  CalendarDays, TrendingUp, ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const mockInspection = {
  id: '1',
  title: 'Inspeção Sanitária - Restaurante Sabor & Arte',
  status: 'COMPLETED', score: 92, totalWeight: 60, maxScore: 60,
  generalNotes: 'Estabelecimento bem organizado. Pequenas melhorias na área de armazenamento.',
  scheduledAt: '2026-07-28T09:00:00',
  startedAt: '2026-07-28T09:15:00',
  completedAt: '2026-07-28T11:30:00',
  locationAddress: 'Rua das Flores, 123 - Centro, São Paulo/SP',
  client: { id: 'c1', name: 'Restaurante Sabor & Arte', segment: 'RESTAURANT' },
  inspector: { name: 'João Silva', email: 'joao@nutriguard.com.br' },
  checklist: { name: 'Checklist BPF - Restaurantes', sectionsCount: 8, questionsCount: 52 },
  nonConformities: [
    {
      id: 'nc1', description: 'Temperatura da geladeira de laticínios acima do recomendado (9°C)',
      severity: 'HIGH', category: 'Temperatura', status: 'PENDING',
      deadline: '2026-08-04', photos: [],
    },
    {
      id: 'nc2', description: 'Ausência de registro de limpeza do exaustor',
      severity: 'MEDIUM', category: 'Documentação', status: 'PENDING',
      deadline: '2026-08-10', photos: [],
    },
    {
      id: 'nc3', description: 'Ralo sem tampa de proteção na área de cocção',
      severity: 'LOW', category: 'Estrutura', status: 'COMPLETED',
      deadline: '2026-07-30', photos: [],
      resolvedAt: '2026-07-29', resolvedNotes: 'Tampa instalada e verificada.',
    },
  ],
  actionPlans: [
    { id: 'ap1', description: 'Regularizar temperatura da geladeira de laticínios', responsibleName: 'Maria Silva', deadline: '2026-08-04', status: 'PENDING' },
    { id: 'ap2', description: 'Implementar registro diário de limpeza do exaustor', responsibleName: 'João Chef', deadline: '2026-08-10', status: 'IN_PROGRESS' },
  ],
};

const severityStyles: Record<string, { color: string; bg: string; label: string }> = {
  CRITICAL: { color: 'text-red-500', bg: 'bg-red-500/10', label: 'Crítica' },
  HIGH: { color: 'text-amber-500', bg: 'bg-amber-500/10', label: 'Alta' },
  MEDIUM: { color: 'text-blue-500', bg: 'bg-blue-500/10', label: 'Média' },
  LOW: { color: 'text-success', bg: 'bg-success/10', label: 'Baixa' },
};

export default function InspectionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const insp = mockInspection;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{insp.title}</h1>
            <p className="text-sm text-muted-foreground">{insp.client.name} · {insp.checklist.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {insp.status === 'SCHEDULED' && (
            <Button variant="gradient" size="sm" onClick={() => router.push(`/inspections/${params.id}/conduct`)}>
              <Play className="h-4 w-4 mr-1" /> Iniciar
            </Button>
          )}
          <Button variant="outline" size="sm"><FileText className="h-4 w-4 mr-1" /> Relatório</Button>
          <Button variant="outline" size="sm"><Edit className="h-4 w-4 mr-1" /> Editar</Button>
        </div>
      </div>

      {/* Score card */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="md:col-span-1">
          <CardContent className="p-6 text-center">
            <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-primary/10 mb-4">
              <span className={cn('text-4xl font-extrabold', insp.score! >= 80 ? 'text-success' : insp.score! >= 60 ? 'text-warning' : 'text-destructive')}>
                {insp.score}%
              </span>
            </div>
            <p className="text-sm font-medium text-foreground">Score Final</p>
            <p className="text-xs text-muted-foreground mt-1">{insp.totalWeight} pontos</p>
          </CardContent>
        </Card>

        {[
          { label: 'Início', value: new Date(insp.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), icon: Clock },
          { label: 'Duração', value: '2h 15min', icon: TrendingUp },
          { label: 'Não Conformidades', value: insp.nonConformities.length.toString(), icon: AlertTriangle },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="p-4 text-center">
              <Icon className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
              <p className="text-xl font-bold text-foreground">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Non-conformities */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500" /> Não Conformidades</CardTitle>
            <CardDescription>{insp.nonConformities.length} encontradas nesta inspeção</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {insp.nonConformities.map((nc) => (
            <div key={nc.id} className="flex items-start justify-between p-4 rounded-lg bg-muted/30">
              <div className="flex items-start gap-3 flex-1">
                <div className={cn('px-2 py-1 rounded text-xs font-bold', severityStyles[nc.severity].bg, severityStyles[nc.severity].color)}>
                  {severityStyles[nc.severity].label}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{nc.description}</p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                    <span>Categoria: {nc.category}</span>
                    <span>Prazo: {new Date(nc.deadline).toLocaleDateString('pt-BR')}</span>
                  </div>
                </div>
              </div>
              <span className={cn('text-xs px-2 py-1 rounded-full font-medium', nc.status === 'COMPLETED' ? 'bg-success/10 text-success' : 'bg-amber-500/10 text-amber-500')}>
                {nc.status === 'COMPLETED' ? 'Resolvida' : 'Pendente'}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Action Plans */}
      <Card>
        <CardHeader>
          <CardTitle>Planos de Ação</CardTitle>
          <CardDescription>Ações corretivas registradas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {insp.actionPlans.map((ap) => (
            <div key={ap.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div>
                <p className="text-sm font-medium text-foreground">{ap.description}</p>
                <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                  <span>Responsável: {ap.responsibleName}</span>
                  <span>Prazo: {new Date(ap.deadline).toLocaleDateString('pt-BR')}</span>
                </div>
              </div>
              <span className={cn('text-xs px-2 py-1 rounded-full', ap.status === 'COMPLETED' ? 'bg-success/10 text-success' : ap.status === 'IN_PROGRESS' ? 'bg-blue-500/10 text-blue-500' : 'bg-amber-500/10 text-amber-500')}>
                {ap.status === 'COMPLETED' ? 'Concluído' : ap.status === 'IN_PROGRESS' ? 'Em Andamento' : 'Pendente'}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </motion.div>
  );
}
