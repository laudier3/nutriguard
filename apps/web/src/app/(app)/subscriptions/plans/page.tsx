'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, Sparkles, ArrowRight, Shield, Zap, Building2, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { subscriptionsApi } from '@/lib/api-services';
import { cn, formatCurrency } from '@/lib/utils';

const PLAN_ICONS: Record<string, any> = {
  FREE: Zap,
  STARTER: Zap,
  PROFESSIONAL: Sparkles,
  ENTERPRISE: Building2,
};

const PLAN_COLORS: Record<string, string> = {
  FREE: 'from-slate-500 to-slate-600',
  STARTER: 'from-blue-500 to-blue-600',
  PROFESSIONAL: 'from-emerald-500 to-teal-500',
  ENTERPRISE: 'from-violet-500 to-purple-600',
};

export default function PlansPage() {
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchPlans = async () => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await subscriptionsApi.getPlans();
        setPlans(data || []);
      } catch (err: any) {
        setError(err?.response?.data?.message || err?.message || 'Erro ao carregar planos');
      } finally {
        setLoading(false);
      }
    };
    fetchPlans();
  }, []);

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto py-10">
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex flex-col items-center text-center gap-4">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <div><p className="text-sm font-medium text-destructive">Erro ao carregar planos</p><p className="text-sm text-muted-foreground">{error}</p></div>
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const displayPlans = plans.length > 0 ? plans.filter((p: any) => p.plan !== 'FREE') : [];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-foreground">Planos para cada necessidade</h1>
        <p className="text-muted-foreground mt-2">Do consultor individual à grande rede de restaurantes</p>
      </div>

      <div className="flex items-center justify-center gap-3">
        <span className={cn('text-sm', billingCycle === 'MONTHLY' ? 'text-foreground font-medium' : 'text-muted-foreground')}>Mensal</span>
        <button onClick={() => setBillingCycle(billingCycle === 'MONTHLY' ? 'YEARLY' : 'MONTHLY')} className="relative w-12 h-6 rounded-full bg-muted transition-colors">
          <div className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-primary transition-all shadow', billingCycle === 'YEARLY' ? 'left-6' : 'left-0.5')} />
        </button>
        <span className={cn('text-sm flex items-center gap-1', billingCycle === 'YEARLY' ? 'text-foreground font-medium' : 'text-muted-foreground')}>
          Anual <span className="text-xs px-1.5 py-0.5 rounded-full bg-success/10 text-success font-medium">-20%</span>
        </span>
      </div>

      <div className={cn('grid gap-6 max-w-5xl mx-auto', displayPlans.length === 1 ? 'grid-cols-1 max-w-sm' : displayPlans.length === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-3')}>
        {displayPlans.length === 0 ? (
          <div className="col-span-full text-center py-10"><p className="text-muted-foreground">Nenhum plano disponível no momento.</p></div>
        ) : (
          displayPlans.map((plan: any, i: number) => {
            const Icon = PLAN_ICONS[plan.plan] || Sparkles;
            const price = billingCycle === 'YEARLY' ? (plan.yearlyPrice || plan.monthlyPrice * 0.8) : plan.monthlyPrice;
            const features: string[] = Array.isArray(plan.features) ? plan.features
              : typeof plan.features === 'object' ? Object.entries(plan.features).map(([k, v]) => typeof v === 'boolean' ? (v ? k : null) : `${k}: ${v}`).filter(Boolean) as string[]
              : [];

            return (
              <motion.div key={plan.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
                <div className={cn(
                  'relative rounded-2xl p-6 h-full flex flex-col',
                  plan.highlighted ? 'border-2 border-primary bg-card shadow-xl shadow-primary/10 scale-105' : 'border border-border bg-card',
                )}>
                  {plan.highlighted && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold">Mais Popular</div>
                  )}
                  <div className="flex items-center gap-3 mb-4">
                    <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br text-white', PLAN_COLORS[plan.plan] || 'from-primary to-primary')}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">{plan.description || 'Plano NutriGuards'}</p>
                  <div className="mb-4">
                    <span className="text-4xl font-extrabold text-foreground">{formatCurrency(price || 0)}</span>
                    <span className="text-muted-foreground text-sm">/mês</span>
                    {billingCycle === 'YEARLY' && (
                      <div className="mt-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Subtotal anual (12x)</span>
                          <span className="text-xl font-bold text-foreground">{formatCurrency(price * 12)}</span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 mt-0.5">
                          <span className="text-xs text-muted-foreground">12x de</span>
                          <span className="text-sm font-medium text-muted-foreground">{formatCurrency(price)}/mês</span>
                        </div>
                        {plan.yearlyPrice && plan.monthlyPrice > plan.yearlyPrice && (
                          <p className="text-xs text-success mt-1.5 text-right">
                            Economia de {formatCurrency((plan.monthlyPrice - plan.yearlyPrice) * 12)}/ano
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <ul className="space-y-2.5 mb-6 flex-1">
                    {features.map((f: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">{f}</span>
                      </li>
                    ))}
                    {plan.maxUsers && <li className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" /><span className="text-muted-foreground">Até {plan.maxUsers} usuários</span></li>}
                    {plan.maxClients && <li className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" /><span className="text-muted-foreground">{plan.maxClients} clientes</span></li>}
                    {plan.maxInspections && <li className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" /><span className="text-muted-foreground">{plan.maxInspections} inspeções/mês</span></li>}
                    {plan.maxStorage && <li className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" /><span className="text-muted-foreground">{plan.maxStorage}GB storage</span></li>}
                    {plan.trialDays > 0 && <li className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" /><span className="text-muted-foreground">{plan.trialDays} dias de teste grátis</span></li>}
                  </ul>
                  <Button
                    variant={plan.highlighted ? 'gradient' : 'outline'}
                    className="w-full mt-auto"
                    onClick={() => router.push(`/subscriptions/checkout?plan=${plan.id}&cycle=${billingCycle}`)}
                  >
                    {plan.plan === 'ENTERPRISE' ? 'Falar com Vendas' : 'Começar Agora'}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <div className="text-center">
        <p className="text-sm text-muted-foreground flex items-center justify-center gap-1">
          <Shield className="h-4 w-4" /> Todos os planos incluem teste grátis. Cancele quando quiser.
        </p>
      </div>
    </motion.div>
  );
}
