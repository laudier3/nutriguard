'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { DollarSign, TrendingUp, TrendingDown, Plus, Search, ArrowUpDown, CalendarDays, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';

const summary = { revenue: 28450, expenses: 18720, balance: 9730, pendingIncome: 12500, pendingExpenses: 4300 };

const transactions = [
  { id: '1', description: 'Mensalidade - Consultoria Sabor & Arte', type: 'REVENUE', category: 'Consultoria', amount: 2500, dueDate: '2026-07-15', status: 'PAID' },
  { id: '2', description: 'Mensalidade - Padaria Pão Dourado', type: 'REVENUE', category: 'Consultoria', amount: 1800, dueDate: '2026-07-15', status: 'PAID' },
  { id: '3', description: 'Aluguel Sala Comercial', type: 'EXPENSE', category: 'Infraestrutura', amount: 3200, dueDate: '2026-07-10', status: 'PAID' },
  { id: '4', description: 'Material de Escritório', type: 'EXPENSE', category: 'Material', amount: 450, dueDate: '2026-07-20', status: 'PENDING' },
  { id: '5', description: 'Consultoria Extra - Buffet Festas', type: 'REVENUE', category: 'Consultoria', amount: 3500, dueDate: '2026-08-05', status: 'PENDING' },
  { id: '6', description: 'Software Licenças', type: 'EXPENSE', category: 'TI', amount: 890, dueDate: '2026-07-05', status: 'PAID' },
  { id: '7', description: 'Treinamento In Company', type: 'REVENUE', category: 'Treinamento', amount: 4800, dueDate: '2026-07-28', status: 'PAID' },
];

export default function FinancialPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold text-foreground">Financeiro</h1><p className="text-muted-foreground mt-1">Fluxo de caixa, receitas e despesas</p></div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-1" /> Exportar</Button>
          <Button variant="gradient" size="sm"><Plus className="h-4 w-4 mr-2" /> Nova Transação</Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Receitas (mês)', value: formatCurrency(summary.revenue), icon: TrendingUp, color: 'text-success', bg: 'bg-success/10' },
          { label: 'Despesas (mês)', value: formatCurrency(summary.expenses), icon: TrendingDown, color: 'text-destructive', bg: 'bg-destructive/10' },
          { label: 'Saldo', value: formatCurrency(summary.balance), icon: DollarSign, color: 'text-primary', bg: 'bg-primary/10' },
          { label: 'A Receber', value: formatCurrency(summary.pendingIncome), icon: CalendarDays, color: 'text-amber-500', bg: 'bg-amber-500/10' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <Card key={label}><CardContent className="p-4"><div className={cn('flex items-center justify-center w-10 h-10 rounded-xl mb-3', bg)}><Icon className={cn('h-5 w-5', color)} /></div><p className="text-2xl font-bold text-foreground">{value}</p><p className="text-xs text-muted-foreground mt-1">{label}</p></CardContent></Card>
        ))}
      </div>

      {/* Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Transações Recentes</CardTitle>
          <div className="flex gap-2">
            <Input placeholder="Buscar..." icon={<Search className="h-4 w-4" />} className="w-48" />
            <Button variant="outline" size="sm"><ArrowUpDown className="h-4 w-4 mr-1" /> Filtrar</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {transactions.map((t) => (
            <div key={t.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className={cn('flex items-center justify-center w-10 h-10 rounded-lg', t.type === 'REVENUE' ? 'bg-success/10' : 'bg-destructive/10')}>
                  {t.type === 'REVENUE' ? <TrendingUp className="h-5 w-5 text-success" /> : <TrendingDown className="h-5 w-5 text-destructive" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{t.description}</p>
                  <p className="text-xs text-muted-foreground">{t.category} · {new Date(t.dueDate).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={cn('text-sm font-bold', t.type === 'REVENUE' ? 'text-success' : 'text-destructive')}>
                  {t.type === 'REVENUE' ? '+' : '-'}{formatCurrency(t.amount)}
                </span>
                <span className={cn('text-xs px-2 py-0.5 rounded-full', t.status === 'PAID' ? 'bg-success/10 text-success' : 'bg-amber-500/10 text-amber-500')}>
                  {t.status === 'PAID' ? 'Pago' : 'Pendente'}
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </motion.div>
  );
}
