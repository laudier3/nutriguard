'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  AlertTriangle, ArrowRight, CalendarDays, CheckCircle2,
  ClipboardCheck, Clock, CreditCard, Download, FileText,
  HardDrive, Loader2, RefreshCcw, Sparkles, User, Users, UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { subscriptionsApi, paymentsApi } from '@/lib/api-services';
import { planFeatures } from '@/lib/plan-display';
import { usePlanUsage } from '@/hooks/use-plan-usage';
import { toast } from 'sonner';

interface Plan {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  features: any;
  maxUsers: number | null;
  maxClients: number | null;
  maxStorage: number | null;
  maxChecklists: number | null;
  maxInspections: number | null;
}

interface Payment {
  id: string;
  status: string;
  amount: number;
  createdAt: string;
}

interface Subscription {
  id: string;
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  billingCycle: 'MONTHLY' | 'YEARLY';
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  cancellationReason: string | null;
  plan: Plan;
  payments: Payment[];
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

// GET /payments/seats — assentos extras (R$ 20/mês por usuário além do plano)
interface SeatSummary {
  included: number;
  activeUsers: number;
  billedSeats: number;
  extraUsers: number;
  pendingSeats: number;
  hasActiveSubscription: boolean;
  pricing: {
    currency: string;
    monthlyUnit: number;
    yearlyUnit: number;
    estimatedMonthly: number;
    estimatedYearly: number;
    planMonthlyPrice: number;
    seatsMonthlyTotal: number;
    monthlyTotal: number;
  };
}

const statusConfig: Record<Subscription['status'], { label: string; className: string }> = {
  TRIALING: { label: 'Período de teste', className: 'bg-blue-500/10 text-blue-500' },
  ACTIVE: { label: 'Ativa', className: 'bg-success/10 text-success' },
  PAST_DUE: { label: 'Pagamento atrasado', className: 'bg-amber-500/10 text-amber-500' },
  CANCELLED: { label: 'Cancelada', className: 'bg-destructive/10 text-destructive' },
  EXPIRED: { label: 'Expirada', className: 'bg-muted text-muted-foreground' },
};

const cycleLabel: Record<Subscription['billingCycle'], string> = {
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
};

export default function SubscriptionsPage() {
  const router = useRouter();
  const { data: usage } = usePlanUsage();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [seats, setSeats] = useState<SeatSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isReactivating, setIsReactivating] = useState(false);
  const [buySeatOpen, setBuySeatOpen] = useState(false);
  const [isBuyingSeat, setIsBuyingSeat] = useState(false);
  const [isSyncingSeats, setIsSyncingSeats] = useState(false);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [subRes, invRes, seatsRes] = await Promise.allSettled([
        subscriptionsApi.getCurrent(),
        subscriptionsApi.getInvoices(),
        paymentsApi.getSeats(),
      ]);

      if (subRes.status === 'fulfilled') {
        setSubscription(subRes.value.data);
      } else if (subRes.reason?.response?.status !== 404) {
        throw subRes.reason;
      }
      if (invRes.status === 'fulfilled') {
        setInvoices(Array.isArray(invRes.value.data) ? invRes.value.data : []);
      }
      if (seatsRes.status === 'fulfilled') {
        setSeats(seatsRes.value.data);
      }
    } catch {
      setError('Erro ao carregar dados da assinatura');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      await subscriptionsApi.cancel({ reason: 'Solicitado pelo usuário' });
      toast.success('Assinatura cancelada. Ela permanece ativa até o fim do período.');
      setIsConfirmingCancel(false);
      fetchData();
    } catch {
      toast.error('Erro ao cancelar assinatura');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleReactivate = async () => {
    setIsReactivating(true);
    try {
      await subscriptionsApi.reactivate();
      toast.success('Assinatura reativada com sucesso!');
      fetchData();
    } catch {
      toast.error('Erro ao reativar assinatura');
    } finally {
      setIsReactivating(false);
    }
  };

  const handleBuySeat = async () => {
    setIsBuyingSeat(true);
    try {
      await paymentsApi.addSeats(1);
      toast.success('Assento extra contratado! A cobrança proporcional já está ativa.');
      setBuySeatOpen(false);
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao contratar assento extra');
    } finally {
      setIsBuyingSeat(false);
    }
  };

  const handleSyncSeats = async () => {
    setIsSyncingSeats(true);
    try {
      const { data } = await paymentsApi.syncSeats();
      toast.success(
        data?.changed
          ? 'Cobrança de assentos atualizada.'
          : 'Cobrança de assentos já está em dia.',
      );
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao sincronizar assentos');
    } finally {
      setIsSyncingSeats(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-muted-foreground">{error}</p>
        <Button variant="gradient" onClick={fetchData}>
          <RefreshCcw className="h-4 w-4 mr-2" /> Tentar novamente
        </Button>
      </div>
    );
  }

  // No subscription yet (API returned 404)
  if (!subscription) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto space-y-6"
      >
        <div>
          <h1 className="text-3xl font-bold text-foreground">Assinatura</h1>
          <p className="text-muted-foreground mt-1">Gerencie seu plano e cobranças</p>
        </div>
        <Card>
          <CardContent className="p-10 text-center">
            <Sparkles className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
            <CardTitle className="mb-2">Você ainda não tem uma assinatura</CardTitle>
            <CardDescription className="mb-6">
              Escolha um plano para desbloquear todos os recursos da plataforma
            </CardDescription>
            <Button variant="gradient" onClick={() => router.push('/subscriptions/plans')}>
              Ver Planos <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  const status = statusConfig[subscription.status];
  const plan = subscription.plan;
  const features = planFeatures(plan);
  const isYearly = subscription.billingCycle === 'YEARLY';

  // Uso real + limites do plano (fonte: endpoint /subscriptions/usage)
  const usageItems = [
    { key: 'clients', label: 'Clientes', icon: Users },
    { key: 'users', label: 'Usuários', icon: User },
    { key: 'inspections', label: 'Inspeções/mês', icon: ClipboardCheck },
    { key: 'checklists', label: 'Checklists', icon: FileText },
    { key: 'storage', label: 'Armazenamento (MB)', icon: HardDrive },
  ].map(({ key, label, icon }) => {
    const data = (usage as any)?.[key];
    const current = data?.current ?? 0;
    const max = data?.max;
    const pct = max && max > 0 ? Math.min((current / max) * 100, 100) : 0;
    return { key, label, icon, current, max, pct };
  });

  // Valor da próxima cobrança: mensal = parcela; anual = total anual cobrado 1x
  const price = isYearly ? (plan.yearlyPrice != null ? plan.yearlyPrice * 12 : (plan.monthlyPrice || 0) * 0.8 * 12) : plan.monthlyPrice;
  const monthlyEquivalent = isYearly ? plan.yearlyPrice : plan.monthlyPrice;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Assinatura</h1>
          <p className="text-muted-foreground mt-1">Gerencie seu plano, uso e cobranças</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push('/subscriptions/invoices')}>
            <CreditCard className="h-4 w-4 mr-2" /> Faturas
          </Button>
          <Button variant="gradient" onClick={() => router.push('/subscriptions/plans')}>
            <Sparkles className="h-4 w-4 mr-2" /> Fazer Upgrade
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Current plan */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  Plano {plan.name}
                  <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium', status.className)}>
                    {status.label}
                  </span>
                </CardTitle>
                <CardDescription>{plan.description}</CardDescription>
              </div>
              {subscription.cancelAtPeriodEnd && (
                <span className="text-xs px-2 py-1 rounded-full bg-amber-500/10 text-amber-500 font-medium flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Cancelamento no fim do período
                </span>
              )}
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2 flex-wrap mb-4">
                {monthlyEquivalent != null ? (
                  <>
                    <span className="text-3xl font-extrabold text-foreground">{formatCurrency(monthlyEquivalent)}</span>
                    <span className="text-muted-foreground text-sm">
                      /mês · cobrança {cycleLabel[subscription.billingCycle].toLowerCase()}
                    </span>
                    {isYearly && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-medium">
                        pague 10 meses, use por 12
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-3xl font-extrabold text-foreground">Grátis</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mb-4 text-sm text-muted-foreground">
                {subscription.currentPeriodStart && subscription.currentPeriodEnd && (
                  <span className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    Período atual: {formatDate(subscription.currentPeriodStart)} — {formatDate(subscription.currentPeriodEnd)}
                  </span>
                )}
                {!subscription.currentPeriodEnd && subscription.trialEndsAt && (
                  <span className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    Teste grátis termina em {formatDate(subscription.trialEndsAt)}
                  </span>
                )}
                {subscription.cancelledAt && (
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    Cancelada em {formatDate(subscription.cancelledAt)}
                  </span>
                )}
              </div>

              {features.length > 0 && (
                <>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                    Recursos incluídos
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {features.slice(0, 8).map((feature) => (
                      <div key={feature} className="flex items-center gap-2 text-sm text-muted-foreground">
                        <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
                        {feature}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Usage / limits */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Uso do Plano</CardTitle>
              <CardDescription>Consumo atual e limites incluídos no plano {plan.name}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {usageItems.map(({ key, label, icon: Icon, current, max, pct }) => (
                  <div key={key} className="p-4 rounded-xl bg-muted/50 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Icon className="h-4 w-4 text-primary" />
                        {label}
                      </div>
                      <span className="text-sm font-bold text-foreground">
                        {max === null || max === undefined ? (
                          <span className="text-success">{current} / ∞</span>
                        ) : (
                          <span className={pct >= 85 ? 'text-destructive' : ''}>{current} / {max}</span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          pct >= 90 ? 'bg-destructive' : pct >= 70 ? 'bg-warning' : 'bg-primary',
                        )}
                        style={{ width: `${max && max > 0 ? pct : 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Billing history */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Histórico de Cobranças</CardTitle>
                <CardDescription>Últimas faturas do seu plano</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => router.push('/subscriptions/invoices')}>
                Ver todas <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {invoices.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Nenhuma fatura encontrada
                </p>
              ) : (
                invoices.slice(0, 5).map((invoice) => (
                  <div key={invoice.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={cn(
                        'flex items-center justify-center w-10 h-10 rounded-lg flex-shrink-0',
                        invoice.status === 'PAID' ? 'bg-success/10' : 'bg-amber-500/10',
                      )}>
                        {invoice.status === 'PAID'
                          ? <CheckCircle2 className="h-5 w-5 text-success" />
                          : <Clock className="h-5 w-5 text-amber-500" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{invoice.number}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          Vencimento: {formatDate(invoice.dueDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-sm font-bold text-foreground">{formatCurrency(invoice.amount)}</span>
                      {invoice.pdfUrl ? (
                        <a
                          href={invoice.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent transition-colors"
                          title="Baixar PDF"
                        >
                          <Download className="h-4 w-4" />
                        </a>
                      ) : (
                        <Button variant="ghost" size="icon" className="h-8 w-8" disabled title="PDF indisponível">
                          <Download className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Actions */}
          <Card>
            <CardHeader><CardTitle className="text-base">Gerenciar Assinatura</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => router.push('/settings/billing')}
              >
                <Sparkles className="h-4 w-4 mr-2" /> Alterar Plano
              </Button>
              <Button variant="outline" className="w-full justify-start" onClick={() => router.push('/subscriptions/plans')}>
                <FileText className="h-4 w-4 mr-2" /> Comparar Planos
              </Button>
              <Button variant="outline" className="w-full justify-start" onClick={() => router.push('/subscriptions/invoices')}>
                <CreditCard className="h-4 w-4 mr-2" /> Histórico de Faturas
              </Button>

              {subscription.cancelAtPeriodEnd || subscription.status === 'CANCELLED' ? (
                <Button
                  variant="outline"
                  className="w-full justify-start text-success"
                  onClick={handleReactivate}
                  loading={isReactivating}
                >
                  <RefreshCcw className="h-4 w-4 mr-2" /> Reativar Assinatura
                </Button>
              ) : !isConfirmingCancel ? (
                <Button
                  variant="outline"
                  className="w-full justify-start text-destructive hover:bg-destructive/10"
                  onClick={() => setIsConfirmingCancel(true)}
                >
                  <AlertTriangle className="h-4 w-4 mr-2" /> Cancelar Assinatura
                </Button>
              ) : (
                <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/20 space-y-2">
                  <p className="text-xs text-destructive font-medium">
                    Tem certeza? O plano continua ativo até o fim do período atual.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      className="flex-1"
                      onClick={handleCancel}
                      loading={isCancelling}
                    >
                      Confirmar
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => setIsConfirmingCancel(false)}>
                      Voltar
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Next payment */}
          <Card>
            <CardHeader><CardTitle className="text-base">Próximo Pagamento</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {subscription.currentPeriodEnd ? (
                <div className="text-center">
                  <p className="text-2xl font-extrabold text-foreground">
                    {price != null ? formatCurrency(price) : 'Grátis'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    vence em {formatDate(subscription.currentPeriodEnd)}
                    {isYearly && monthlyEquivalent != null && (
                      <> · equivalente a {formatCurrency(monthlyEquivalent)}/mês</>
                    )}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-2">
                  {subscription.trialEndsAt
                    ? `Teste grátis até ${formatDate(subscription.trialEndsAt)}`
                    : 'Nenhum pagamento agendado'}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Assentos extras (R$ 20/mês por usuário além do incluído no plano) */}
          {seats && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Assentos Extras</CardTitle>
                <CardDescription>
                  Usuários além dos incluídos no plano são cobrados automaticamente ({formatCurrency(seats.pricing.monthlyUnit)}/mês por assento, anual proporcional)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Limite do plano (usuários incluídos)</span>
                    <span className="font-medium text-foreground">
                      {seats.included === -1 || seats.included === null ? 'Ilimitado' : seats.included}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Usuários ativos</span>
                    <span className="font-medium text-foreground">{seats.activeUsers}</span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Assentos extras em uso</span>
                    <span className={cn('font-semibold', seats.extraUsers > 0 ? 'text-amber-500' : 'text-foreground')}>
                      {seats.extraUsers}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Assentos cobrados na assinatura</span>
                    <span className="font-medium text-foreground">{seats.billedSeats}</span>
                  </div>
                </div>

                {seats.pendingSeats > 0 && (
                  <p className="text-xs px-2 py-1.5 rounded-lg bg-amber-500/10 text-amber-500 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 flex-shrink-0" />
                    {seats.pendingSeats} assento(s) em uso ainda não cobrado(s) — serão lançados na próxima fatura.
                  </p>
                )}

                {/* Composição mensal: plano + extras (R$ 20 por assento) */}
                <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Valor por assento extra</span>
                    <span className="font-medium text-foreground">{formatCurrency(seats.pricing.monthlyUnit)}/mês</span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Total mensal dos assentos extras</span>
                    <span className="font-medium text-foreground">
                      {seats.extraUsers > 0
                        ? `${seats.extraUsers} × ${formatCurrency(seats.pricing.monthlyUnit)} = ${formatCurrency(seats.pricing.seatsMonthlyTotal)}/mês`
                        : formatCurrency(0)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-muted-foreground">Plano</span>
                    <span className="font-medium text-foreground">{formatCurrency(seats.pricing.planMonthlyPrice)}/mês</span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border pt-1.5">
                    <span className="font-semibold text-foreground">Total da assinatura (plano + extras)</span>
                    <span className="font-bold text-foreground">{formatCurrency(seats.pricing.monthlyTotal)}/mês</span>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground">
                  {seats.hasActiveSubscription ? (
                    <>
                      Sem limite máximo de usuários: cada usuário acima do incluído entra
                      automaticamente na fatura, sem necessidade de compra antecipada.
                    </>
                  ) : (
                    <>Assentos extras exigem uma assinatura ativa.</>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="gradient"
                    size="sm"
                    className="flex-1 min-w-0 whitespace-normal"
                    disabled={!seats.hasActiveSubscription}
                    onClick={() => setBuySeatOpen(true)}
                  >
                    <UserPlus className="h-4 w-4 mr-2 flex-shrink-0" /> Antecipar cobrança de assento
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-shrink-0"
                    onClick={handleSyncSeats}
                    loading={isSyncingSeats}
                    title="Reconciliar a cobrança com o uso atual"
                  >
                    <RefreshCcw className="h-4 w-4" />
                  </Button>
                </div>
                {!seats.hasActiveSubscription && (
                  <p className="text-xs text-muted-foreground">
                    Assentos extras exigem uma assinatura ativa.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Confirmação de compra de assento (cobrança real no Stripe) */}
      <ConfirmDialog
        open={buySeatOpen}
        onOpenChange={setBuySeatOpen}
        title="Antecipar cobrança de um assento extra?"
        description={
          seats
            ? `Será cobrado ${formatCurrency(seats.pricing.monthlyUnit)}/mês proporcional ao período atual, antecipando a cobrança do assento. Lembre-se: adicionar usuários já cobra assentos automaticamente na fatura.`
            : 'Será cobrado um valor proporcional na sua próxima fatura.'
        }
        confirmLabel="Confirmar compra"
        onConfirm={handleBuySeat}
        loading={isBuyingSeat}
      />
    </motion.div>
  );
}
