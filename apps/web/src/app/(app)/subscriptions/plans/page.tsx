'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, Sparkles, ArrowRight, Shield, Zap, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn, formatCurrency } from '@/lib/utils';

const plans = [
  {
    name: 'Starter', price: 97, yearlyPrice: 77,
    description: 'Ideal para consultores iniciantes',
    features: ['Até 5 usuários', '100 clientes', '30 checklists', '50 inspeções/mês', '5GB storage', 'Relatórios PDF', 'Assinatura digital', 'App mobile'],
    icon: Zap, highlighted: false, color: 'from-blue-500 to-blue-600',
  },
  {
    name: 'Profissional', price: 247, yearlyPrice: 197,
    description: 'Para consultores e empresas',
    features: ['Até 20 usuários', '1.000 clientes', 'Checklists ilimitados', '500 inspeções/mês', '25GB storage', 'Receitas e Rotulagem', 'Financeiro e CRM', 'Treinamentos', 'API de integração', 'Suporte prioritário'],
    icon: Sparkles, highlighted: true, color: 'from-emerald-500 to-teal-500',
  },
  {
    name: 'Enterprise', price: 597, yearlyPrice: 477,
    description: 'Para grandes operações',
    features: ['Usuários ilimitados', 'Clientes ilimitados', 'Tudo ilimitado', '100GB storage', 'White label', 'SSO / SAML', 'Onboarding dedicado', 'Suporte 24/7', 'SLA 99.9%'],
    icon: Building2, highlighted: false, color: 'from-violet-500 to-purple-600',
  },
];

export default function PlansPage() {
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-foreground">Planos e Preços</h1>
        <p className="text-muted-foreground mt-2">Escolha o plano ideal para sua consultoria</p>
      </div>

      {/* Toggle */}
      <div className="flex items-center justify-center gap-3">
        <span className={cn('text-sm', billingCycle === 'MONTHLY' ? 'text-foreground font-medium' : 'text-muted-foreground')}>Mensal</span>
        <button
          onClick={() => setBillingCycle(billingCycle === 'MONTHLY' ? 'YEARLY' : 'MONTHLY')}
          className="relative w-12 h-6 rounded-full bg-muted transition-colors"
        >
          <div className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-primary transition-all shadow', billingCycle === 'YEARLY' ? 'left-6' : 'left-0.5')} />
        </button>
        <span className={cn('text-sm flex items-center gap-1', billingCycle === 'YEARLY' ? 'text-foreground font-medium' : 'text-muted-foreground')}>
          Anual
          <span className="text-xs px-1.5 py-0.5 rounded-full bg-success/10 text-success font-medium">-20%</span>
        </span>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
        {plans.map((plan, i) => {
          const Icon = plan.icon;
          const price = billingCycle === 'YEARLY' ? plan.yearlyPrice : plan.price;
          return (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <div className={cn(
                'relative rounded-2xl p-6 h-full flex flex-col',
                plan.highlighted
                  ? 'border-2 border-primary bg-card shadow-xl shadow-primary/10 scale-105'
                  : 'border border-border bg-card',
              )}>
                {plan.highlighted && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold">
                    Mais Popular
                  </div>
                )}

                <div className="flex items-center gap-3 mb-4">
                  <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br text-white', plan.color)}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                </div>

                <p className="text-sm text-muted-foreground mb-4">{plan.description}</p>

                <div className="mb-4">
                  <span className="text-4xl font-extrabold text-foreground">{formatCurrency(price)}</span>
                  <span className="text-muted-foreground text-sm">/mês</span>
                  {billingCycle === 'YEARLY' && (
                    <p className="text-xs text-success mt-1">Economize {formatCurrency((plan.price - plan.yearlyPrice) * 12)}/ano</p>
                  )}
                </div>

                <ul className="space-y-2.5 mb-6 flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      <span className="text-muted-foreground">{f}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  variant={plan.highlighted ? 'gradient' : 'outline'}
                  className="w-full mt-auto"
                  onClick={() => router.push(`/subscriptions/checkout?plan=${plan.name.toLowerCase()}&cycle=${billingCycle.toLowerCase()}`)}
                >
                  {plan.name === 'Enterprise' ? 'Falar com Vendas' : 'Começar Agora'}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Enterprise note */}
      <div className="text-center">
        <p className="text-sm text-muted-foreground flex items-center justify-center gap-1">
          <Shield className="h-4 w-4" /> Todos os planos incluem teste grátis de 7 dias.
        </p>
      </div>
    </motion.div>
  );
}
