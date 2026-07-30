'use client';

import { motion } from 'framer-motion';
import {
  Users, ClipboardCheck, SearchCheck, FileText,
  AlertTriangle, TrendingUp, TrendingDown,
  DollarSign, CalendarDays, ArrowRight,
  ChefHat, Bell,
} from 'lucide-react';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Mock data
const stats = [
  {
    label: 'Total de Clientes',
    value: '248',
    change: '+12%',
    changeType: 'positive' as const,
    icon: Users,
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  {
    label: 'Checklists Ativos',
    value: '45',
    change: '+8%',
    changeType: 'positive' as const,
    icon: ClipboardCheck,
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
  },
  {
    label: 'Inspeções este mês',
    value: '127',
    change: '+24%',
    changeType: 'positive' as const,
    icon: SearchCheck,
    color: 'text-violet-500',
    bgColor: 'bg-violet-500/10',
  },
  {
    label: 'Pendências',
    value: '23',
    change: '-5%',
    changeType: 'negative' as const,
    icon: AlertTriangle,
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
  },
];

const recentInspections = [
  { client: 'Restaurante Sabor & Arte', date: '2026-07-28', score: 92, status: 'completed' },
  { client: 'Padaria Pão Dourado', date: '2026-07-28', score: 78, status: 'completed' },
  { client: 'Supermercado Bom Preço', date: '2026-07-27', score: 85, status: 'completed' },
  { client: 'Lanchonete QuickBite', date: '2026-07-29', score: null, status: 'scheduled' },
  { client: 'Açougue Carnes Nobres', date: '2026-07-26', score: 65, status: 'completed' },
];

const upcomingEvents = [
  { title: 'Inspeção - Restaurante Itália', date: '2026-07-30', time: '09:00' },
  { title: 'Reunião - Prefeitura', date: '2026-07-30', time: '14:00' },
  { title: 'Treinamento BPF - Equipe Cozinha', date: '2026-07-31', time: '10:00' },
  { title: 'Inspeção - Padaria Central', date: '2026-08-01', time: '08:30' },
];

export default function DashboardPage() {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      {/* Page header */}
      <motion.div variants={itemVariants} className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Bem-vindo de volta! Aqui está o resumo do seu dia.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm">
            <CalendarDays className="h-4 w-4 mr-2" />
            Hoje
          </Button>
          <Button variant="gradient" size="sm">
            <SearchCheck className="h-4 w-4 mr-2" />
            Nova Inspeção
          </Button>
        </div>
      </motion.div>

      {/* Stats cards */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {stats.map((stat) => (
          <Card key={stat.label} className="hover:scale-[1.02] transition-transform duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl', stat.bgColor)}>
                  <stat.icon className={cn('h-6 w-6', stat.color)} />
                </div>
                <div className={cn(
                  'flex items-center gap-1 text-sm font-medium',
                  stat.changeType === 'positive' ? 'text-success' : 'text-destructive',
                )}>
                  {stat.changeType === 'positive' ? (
                    <TrendingUp className="h-4 w-4" />
                  ) : (
                    <TrendingDown className="h-4 w-4" />
                  )}
                  {stat.change}
                </div>
              </div>
              <p className="text-3xl font-bold text-foreground">{stat.value}</p>
              <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </motion.div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent inspections */}
        <motion.div variants={itemVariants} className="lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Inspeções Recentes</CardTitle>
                <CardDescription>Últimas inspeções realizadas</CardDescription>
              </div>
              <Button variant="ghost" size="sm">
                Ver todas <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentInspections.map((inspection) => (
                  <div
                    key={inspection.client}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        'flex items-center justify-center w-10 h-10 rounded-lg',
                        inspection.status === 'scheduled' ? 'bg-amber-500/10' : 'bg-emerald-500/10',
                      )}>
                        {inspection.status === 'scheduled' ? (
                          <CalendarDays className="h-5 w-5 text-amber-500" />
                        ) : (
                          <SearchCheck className="h-5 w-5 text-emerald-500" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{inspection.client}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(inspection.date).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {inspection.score !== null ? (
                        <span className={cn(
                          'text-sm font-bold',
                          inspection.score >= 80 ? 'text-success' :
                          inspection.score >= 60 ? 'text-warning' : 'text-destructive',
                        )}>
                          {inspection.score}%
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-1 rounded-full bg-amber-500/10 text-amber-500 font-medium">
                          Agendada
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Upcoming events */}
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle>Próximos Compromissos</CardTitle>
              <CardDescription>Agenda dos próximos dias</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {upcomingEvents.map((event) => (
                  <div key={event.title} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className="w-2 h-2 rounded-full bg-primary mt-1.5" />
                      <div className="w-px flex-1 bg-border" />
                    </div>
                    <div className="pb-4">
                      <p className="text-sm font-medium text-foreground">{event.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(event.date).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                        })}{' '}
                        às {event.time}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <Button variant="outline" className="w-full mt-2" size="sm">
                <CalendarDays className="h-4 w-4 mr-2" />
                Ver Agenda Completa
              </Button>
            </CardContent>
          </Card>

          {/* Quick actions */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">Ações Rápidas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full justify-start" size="sm">
                <SearchCheck className="h-4 w-4 mr-2" /> Nova Inspeção
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm">
                <ClipboardCheck className="h-4 w-4 mr-2" /> Criar Checklist
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm">
                <Users className="h-4 w-4 mr-2" /> Novo Cliente
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm">
                <FileText className="h-4 w-4 mr-2" /> Gerar Relatório
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}
