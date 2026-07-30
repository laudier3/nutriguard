'use client';

import { motion } from 'framer-motion';
import { CreditCard, CheckCircle2, Download, ExternalLink, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

const currentPlan = {
  name: 'Profissional',
  price: 247,
  status: 'ACTIVE',
  nextBilling: '2026-08-15',
  billingCycle: 'MONTHLY',
};

const invoices = [
  { id: 'inv1', number: 'INV-2026-00042', amount: 247.00, dueDate: '2026-07-15', paidAt: '2026-07-14', status: 'paid' },
  { id: 'inv2', number: 'INV-2026-00028', amount: 247.00, dueDate: '2026-06-15', paidAt: '2026-06-14', status: 'paid' },
  { id: 'inv3', number: 'INV-2026-00014', amount: 247.00, dueDate: '2026-05-15', paidAt: '2026-05-15', status: 'paid' },
];

export default function BillingSettingsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Cobrança</h2>
        <p className="text-muted-foreground mt-1">Gerencie seu plano e faturas</p>
      </div>

      {/* Current Plan */}
      <Card className="border-2 border-primary/20">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-primary" />
                Plano {currentPlan.name}
              </CardTitle>
              <CardDescription>
                {currentPlan.billingCycle === 'MONTHLY' ? 'Cobrança mensal' : 'Cobrança anual'}
              </CardDescription>
            </div>
            <span className="px-3 py-1 rounded-full bg-success/10 text-success text-sm font-medium">
              Ativo
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-baseline gap-1 mb-4">
            <span className="text-3xl font-bold text-foreground">{formatCurrency(currentPlan.price)}</span>
            <span className="text-muted-foreground">/mês</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-6">
            <Clock className="h-4 w-4" />
            Próxima cobrança: {formatDate(currentPlan.nextBilling)}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="gradient" size="sm">Fazer Upgrade</Button>
            <Button variant="outline" size="sm" className="text-destructive">Cancelar Plano</Button>
          </div>
        </CardContent>
      </Card>

      {/* Features */}
      <Card>
        <CardHeader>
          <CardTitle>Recursos do Plano</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              'Até 20 usuários', '1.000 clientes', 'Checklists ilimitados',
              '500 inspeções/mês', '25GB de storage', 'Receitas e Rotulagem',
              'Financeiro e CRM', 'Contratos digitais', 'Treinamentos',
              'API de integração', 'Suporte prioritário',
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
                <span className="text-muted-foreground">{feature}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Invoices */}
      <Card>
        <CardHeader>
          <CardTitle>Histórico de Faturas</CardTitle>
          <CardDescription>Últimas faturas e pagamentos</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {invoices.map((invoice) => (
              <div key={invoice.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
                <div>
                  <p className="text-sm font-medium text-foreground">{invoice.number}</p>
                  <p className="text-xs text-muted-foreground">
                    Vencimento: {formatDate(invoice.dueDate)} · Pago em: {formatDate(invoice.paidAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-foreground">{formatCurrency(invoice.amount)}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success">Pago</span>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
