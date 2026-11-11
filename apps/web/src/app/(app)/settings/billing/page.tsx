'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowRight, CalendarDays, CheckCircle2, CreditCard, Download, FileText,
  Loader2, AlertCircle, RefreshCw, Sparkles, Zap, Building2, BadgeCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { planFeatures, annualTotal } from '@/lib/plan-display';
import { ChangePlanDialog } from '@/components/shared/change-plan-dialog';
import { EnterpriseContactModal } from '@/components/shared/enterprise-contact-modal';
import { subscriptionsApi } from '@/lib/api-services';

const PLAN_ICONS: Record<string, any> = {
  FREE: Zap,
  START: Zap,
  PRO: Sparkles,
  BUSINESS: Building2,
  ENTERPRISE: Building2,
};

const PLAN_COLORS: Record<string, string> = {
  FREE: 'from-slate-500 to-slate-600',
  START: 'from-blue-500 to-blue-600',
  PRO: 'from-emerald-500 to-teal-500',
  BUSINESS: 'from-violet-500 to-purple-600',
  ENTERPRISE: 'from-slate-700 to-slate-900',
};

interface CurrentPlan {
  id: string;
  name: string;
  description: string | null;
}

interface Subscription {
  id: string;
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  billingCycle: 'MONTHLY' | 'YEARLY';
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  plan: CurrentPlan;
}

interface Invoice {
  id: string;
  number: string;
  amount: number;
  dueDate: string;
  paidAt: string | null;
  status: string;
  pdfUrl: string | null;
}

const statusConfig: Record<Subscription['status'], { label: string; className: string }> = {
  TRIALING: { label: 'Período de teste', className: 'bg-blue-500/10 text-blue-500' },
  ACTIVE: { label: 'Ativa', className: 'bg-success/10 text-success' },
  PAST_DUE: { label: 'Pagamento atrasado', className: 'bg-amber-500/10 text-amber-500' },
  CANCELLED: { label: 'Cancelada', className: 'bg-destructive/10 text-destructive' },
  EXPIRED: { label: 'Expirada', className: 'bg-muted text-muted-foreground' },
};

export default function BillingSettingsPage() {
  const router = useRouter();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [changeTarget, setChangeTarget] = useState<any | null>(null);
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [subRes, plansRes, invRes] = await Promise.allSettled([
        subscriptionsApi.getCurrent(),
        subscriptionsApi.getPlans(),
        subscriptionsApi.getInvoices(),
      ]);

      if (subRes.status === 'fulfilled') {
        setSubscription(subRes.value.data);
      } else if (subRes.reason?.response?.status !== 404) {
        throw subRes.reason;
      }
      if (plansRes.status === 'fulfilled') {
        setPlans(Array.isArray(plansRes.value.data) ? plansRes.value.data : []);
      }
      if (invRes.status === 'fulfilled') {
        setInvoices(Array.isArray(invRes.value.data) ? invRes.value.data : []);
      }
    } catch {
      setError('Erro ao carregar dados de cobrança');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/50 bg-destructive/5 max-w-2xl">
        <CardContent className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
          <Button variant="outline" size="sm" onClick={fetchData}>
            <RefreshCw className="h-4 w-4 mr-2" /> Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  const currentPlanId = subscription?.plan?.id;
  const displayPlans = plans
    .filter((p: any) => p.plan !== 'FREE')
    .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Gerencie seu plano e faturas</h2>
        <p className="text-muted-foreground mt-1">Consulte sua assinatura, todos os planos disponíveis e o histórico de cobranças</p>
      </div>

      {successMessage && (
        <div className="p-3 rounded-lg bg-success/10 border border-success/30 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
          <p className="text-sm text-success">{successMessage}</p>
        </div>
      )}

      {/* Assinatura atual */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" /> Sua assinatura
          </CardTitle>
          <CardDescription>Detalhes do plano contratado pela sua empresa</CardDescription>
        </CardHeader>
        <CardContent>
          {subscription ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand text-white">
                  <BadgeCheck className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-lg font-bold text-foreground">{subscription.plan.name}</p>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', statusConfig[subscription.status]?.className)}>
                      {statusConfig[subscription.status]?.label}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {subscription.billingCycle === 'YEARLY' ? 'Ciclo anual' : 'Ciclo mensal'}
                    {subscription.currentPeriodEnd && ` · renova em ${formatDate(subscription.currentPeriodEnd)}`}
                    {subscription.trialEndsAt && ` · teste até ${formatDate(subscription.trialEndsAt)}`}
                  </p>
                </div>
              </div>
              <Button variant="outline" onClick={() => router.push('/subscriptions')}>
                Gerenciar assinatura <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">Sua empresa ainda não possui um plano ativo</p>
                <p className="text-sm text-muted-foreground mt-0.5">Escolha um dos planos abaixo para começar a usar todos os recursos.</p>
              </div>
              <Button variant="gradient" onClick={() => router.push('/subscriptions/plans')}>
                Ver planos <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Planos disponíveis */}
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-bold text-foreground">Planos disponíveis</h3>
          <p className="text-sm text-muted-foreground">Todos os planos da NutriGuards — troque quando quiser</p>
        </div>
        <div className="grid gap-6 grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
          {displayPlans.length === 0 ? (
            <div className="col-span-full text-center py-10">
              <p className="text-muted-foreground">Nenhum plano disponível no momento.</p>
            </div>
          ) : (
            displayPlans.map((plan: any) => {
              const Icon = PLAN_ICONS[plan.plan] || Sparkles;
              const isCurrent = currentPlanId === plan.id;
              const isEnterprise = plan.plan === 'ENTERPRISE';
              const features = planFeatures(plan);
              const yearly = annualTotal(plan);

              const handleCta = () => {
                if (isEnterprise) {
                  setEnterpriseOpen(true);
                  return;
                }
                if (!subscription) {
                  router.push(`/subscriptions/checkout?plan=${plan.id}&cycle=MONTHLY`);
                  return;
                }
                setChangeTarget(plan);
              };

              return (
                <div
                  key={plan.id}
                  className={cn(
                    'relative rounded-2xl p-6 h-full flex flex-col',
                    isCurrent ? 'border-2 border-primary bg-card shadow-lg shadow-primary/10' : 'border border-border bg-card',
                  )}
                >
                  {plan.highlighted && !isCurrent && (
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold tracking-wide whitespace-nowrap">
                      MAIS POPULAR
                    </div>
                  )}
                  {isCurrent && (
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold whitespace-nowrap">
                      Plano atual
                    </div>
                  )}
                  <div className="flex items-center gap-3 mb-3">
                    <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br text-white', PLAN_COLORS[plan.plan] || 'from-primary to-primary')}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h4 className="text-base font-bold text-foreground">{plan.name}</h4>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">{plan.description || 'Plano NutriGuards'}</p>
                  <div className="mb-4">
                    {isEnterprise ? (
                      <>
                        <span className="text-sm text-muted-foreground">A partir de</span>
                        <div>
                          <span className="text-2xl font-extrabold text-foreground">{formatCurrency(plan.monthlyPrice || 0)}</span>
                          <span className="text-muted-foreground text-sm">/mês</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Valor sob medida para a sua operação</p>
                      </>
                    ) : (
                      <>
                        <span className="text-2xl font-extrabold text-foreground">{formatCurrency(plan.monthlyPrice || 0)}</span>
                        <span className="text-muted-foreground text-sm">/mês</span>
                        {yearly != null && (
                          <p className="text-xs text-success mt-1">
                            ou {formatCurrency(yearly)}/ano — pague 10 meses e use por 12
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <ul className="space-y-2 mb-6 flex-1">
                    {features.map((f: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">{f}</span>
                      </li>
                    ))}
                  </ul>
                  {isCurrent ? (
                    <Button variant="outline" className="w-full mt-auto" disabled>
                      <BadgeCheck className="h-4 w-4 mr-2" /> Plano atual
                    </Button>
                  ) : (
                    <Button
                      variant={plan.highlighted ? 'gradient' : 'outline'}
                      className="w-full mt-auto"
                      onClick={handleCta}
                    >
                      {isEnterprise ? 'Falar com vendas' : subscription ? 'Trocar para este plano' : 'Assinar este plano'}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Faturas */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">Faturas</h3>
            <p className="text-sm text-muted-foreground">Histórico de cobranças da sua empresa</p>
          </div>
          {invoices.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => router.push('/subscriptions/invoices')}>
              Ver todas
            </Button>
          )}
        </div>
        <Card>
          <CardContent className={cn('p-6', invoices.length > 0 && 'space-y-1')}>
            {invoices.length === 0 ? (
              <div className="flex flex-col items-center text-center py-8 gap-3">
                <FileText className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">Nenhuma fatura emitida até o momento.</p>
              </div>
            ) : (
              invoices.map((invoice) => (
                <div key={invoice.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className={cn(
                      'w-2.5 h-2.5 rounded-full flex-shrink-0',
                      invoice.status === 'PAID' ? 'bg-success' : 'bg-amber-500',
                    )} />
                    <div>
                      <p className="text-sm font-medium text-foreground">{invoice.number}</p>
                      <p className="text-xs text-muted-foreground">
                        Vencimento: {formatDate(invoice.dueDate)}
                        {invoice.paidAt && ` · paga em ${formatDate(invoice.paidAt)}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-foreground">{formatCurrency(invoice.amount)}</span>
                    {invoice.pdfUrl && (
                      <Button variant="ghost" size="sm" asChild>
                        <a href={invoice.pdfUrl} target="_blank" rel="noreferrer">
                          <Download className="h-4 w-4 mr-1.5" /> Baixar
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <ChangePlanDialog
        open={!!changeTarget}
        onOpenChange={(open) => { if (!open) setChangeTarget(null); }}
        plan={changeTarget}
        billingCycle={subscription?.billingCycle || 'MONTHLY'}
        onDone={(message) => {
          setSuccessMessage(message);
          fetchData();
        }}
      />
      <EnterpriseContactModal
        open={enterpriseOpen}
        onClose={() => setEnterpriseOpen(false)}
        source="settings"
      />
    </motion.div>
  );
}
