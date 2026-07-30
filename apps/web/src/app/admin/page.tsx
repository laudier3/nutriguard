'use client';

import { motion } from 'framer-motion';
import { Users, Building2, CreditCard, DollarSign, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const adminStats = [
  { label: 'Total Usuários', value: '1,247', change: '+18%', icon: Users, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
  { label: 'Empresas Ativas', value: '384', change: '+12%', icon: Building2, color: 'text-emerald-500', bgColor: 'bg-emerald-500/10' },
  { label: 'Assinaturas', value: '312', change: '+8%', icon: CreditCard, color: 'text-violet-500', bgColor: 'bg-violet-500/10' },
  { label: 'Receita (MRR)', value: 'R$ 47.280', change: '+22%', icon: DollarSign, color: 'text-amber-500', bgColor: 'bg-amber-500/10' },
];

export default function AdminDashboardPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h2 className="text-2xl font-bold text-foreground">Dashboard Administrativo</h2>
        <p className="text-muted-foreground mt-1">Visão geral da plataforma</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {adminStats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl', stat.bgColor)}>
                  <stat.icon className={cn('h-6 w-6', stat.color)} />
                </div>
                <span className="flex items-center gap-1 text-sm font-medium text-success">
                  <TrendingUp className="h-4 w-4" /> {stat.change}
                </span>
              </div>
              <p className="text-3xl font-bold text-foreground">{stat.value}</p>
              <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="p-6 text-center text-muted-foreground">
          <p>Painel administrativo completo com gráficos, métricas, gestão de usuários e mais.</p>
          <p className="text-sm mt-1">Gráficos detalhados serão carregados com dados reais do backend.</p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
