'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { EnterpriseContactModal } from '@/components/shared/enterprise-contact-modal';
import {
  CheckCircle2, Sparkles, ArrowRight, Shield, Zap, Building2,
  Loader2, AlertCircle, RefreshCw, Check, Minus, CalendarClock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { subscriptionsApi } from '@/lib/api-services';
import { annualTotal, annualSavings } from '@/lib/plan-display';
import { cn, formatCurrency } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';

// Usuários incluídos no plano (a única diferença entre planos)
const usersIncludedLabel = (plan: any) => {
  const users = plan?.features?.users;
  if (users === -1 || users === null || users === undefined) return 'Usuários ilimitados';
  return `${users} usuário${users === 1 ? '' : 's'} incluído${users === 1 ? '' : 's'}`;
};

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

// ── Tabela comparativa ──────────────────────────────────────────────────────
// Regra atual: TODO plano pago libera TODAS as abas e módulos — a única
// diferença entre os planos é a quantidade de usuários incluídos (o
// excedente é cobrado automaticamente como assento de R$ 20/mês).
// Indicadores: '✓' | '—' | texto (limite) | objeto { text, included }
interface CompareCell { text: string; included: boolean }
type Cell = string | CompareCell;

const COMPARE_ROWS: Array<{ category: string; rows: Array<{ label: string; cells: Cell[] }> }> = [
  {
    category: 'Equipe',
    rows: [
      { label: 'Usuários incluídos', cells: ['1', '5', '20', 'Ilimitados'] },
      { label: 'Usuário extra (cobrança automática)', cells: ['+ R$ 20/mês', '+ R$ 20/mês', '+ R$ 20/mês', 'Sob medida'] },
    ],
  },
  {
    category: 'Acesso',
    rows: [
      { label: 'Todas as abas e módulos', cells: ['✓', '✓', '✓', '✓'] },
      { label: 'Clientes, inspeções e checklists', cells: ['Ilimitados', 'Ilimitados', 'Ilimitados', 'Ilimitados'] },
      { label: 'Relatórios profissionais e assinatura digital', cells: ['✓', '✓', '✓', '✓'] },
      { label: 'Fotos, modo offline e QR Code', cells: ['✓', '✓', '✓', '✓'] },
      { label: 'Rotulagem, CRM e financeiro', cells: ['✓', '✓', '✓', '✓'] },
    ],
  },
  {
    category: 'Suporte',
    rows: [
      { label: 'Suporte padrão', cells: ['✓', '—', '—', '—'] },
      { label: 'Suporte prioritário', cells: ['—', '✓', '✓', '—'] },
      { label: 'Gerente de conta dedicado', cells: ['—', '—', '—', '✓'] },
    ],
  },
];

function CompareCellView({ cell }: { cell: Cell }) {
  if (typeof cell === 'string') {
    if (cell === '✓') {
      return <Check className="h-4 w-4 text-success mx-auto" />;
    }
    if (cell === '—') {
      return <Minus className="h-4 w-4 text-muted-foreground/40 mx-auto" />;
    }
    return <span className="text-sm text-foreground font-medium">{cell}</span>;
  }
  return (
    <span className={cn('text-sm font-medium', cell.included ? 'text-foreground' : 'text-muted-foreground line-through')}>
      {cell.text}
    </span>
  );
}

export default function PlansPage() {
  const { user } = useAuth();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [plans, setPlans] = useState<any[]>([]);
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null);
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [plansRes, currentRes] = await Promise.allSettled([
          subscriptionsApi.getPlans(),
          subscriptionsApi.getCurrent(),
        ]);
        if (plansRes.status === 'fulfilled') {
          setPlans(plansRes.value.data || []);
        } else {
          throw plansRes.reason;
        }
        if (currentRes.status === 'fulfilled') {
          setCurrentPlanId(currentRes.value.data?.plan?.id ?? null);
        }
      } catch (err: any) {
        setError(err?.response?.data?.message || err?.message || 'Erro ao carregar planos');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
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

  // Só planos pagos, na ordem da esteira (START → PRO → BUSINESS → ENTERPRISE)
  const displayPlans = plans
    .filter((p: any) => p.plan !== 'FREE')
    .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">
      {/* Item 1 (reteste): quem está em trial vê os dias restantes em vez do
          convite genérico para começar o teste */}
      {user?.plan?.plan === 'TRIAL' && user.plan.trialEndsAt && (
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <Sparkles className="h-4 w-4" />
          <span>
            <strong>Você está no teste grátis.</strong>{" "}
            {(() => {
              const msLeft = new Date(user.plan.trialEndsAt).getTime() - Date.now();
              const daysLeft = Math.max(0, Math.ceil(msLeft / 86400000));
              if (msLeft < 86400000) return "Seu teste termina hoje.";
              return daysLeft <= 1 ? "Seu teste termina amanhã." : `Faltam ${daysLeft} dias.`;
            })()}{" "}
            Escolha um plano para continuar depois — sem cobrança automática.
          </span>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="text-center max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold text-foreground">
          Escolha o plano ideal para o tamanho da sua operação.
        </h1>
        <p className="text-muted-foreground mt-2">
          Comece pequeno, cresça sem complicação e tenha as ferramentas necessárias
          para gerenciar sua consultoria de segurança alimentar.
        </p>
      </div>

      {/* Toggle Mensal / Anual */}
      <div className="flex items-center justify-center gap-3">
        <span className={cn('text-sm', billingCycle === 'MONTHLY' ? 'text-foreground font-medium' : 'text-muted-foreground')}>Mensal</span>
        <button
          onClick={() => setBillingCycle(billingCycle === 'MONTHLY' ? 'YEARLY' : 'MONTHLY')}
          aria-label="Alternar entre cobrança mensal e anual"
          className="relative w-12 h-6 rounded-full bg-muted transition-colors shrink-0"
        >
          <div className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-primary transition-all shadow', billingCycle === 'YEARLY' ? 'left-6' : 'left-0.5')} />
        </button>
        <span className={cn('text-sm flex items-center gap-1', billingCycle === 'YEARLY' ? 'text-foreground font-medium' : 'text-muted-foreground')}>
          Anual
          <span className="text-xs px-1.5 py-0.5 rounded-full bg-success/10 text-success font-medium">
            Pague 10 meses e use por 12
          </span>
        </span>
      </div>

      {/* Cards */}
      <div className="grid gap-6 max-w-6xl mx-auto grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {displayPlans.length === 0 ? (
          <div className="col-span-full text-center py-10"><p className="text-muted-foreground">Nenhum plano disponível no momento.</p></div>
        ) : (
          displayPlans.map((plan: any, i: number) => {
            const Icon = PLAN_ICONS[plan.plan] || Sparkles;
            const isEnterprise = plan.plan === 'ENTERPRISE';
            const isCurrent = currentPlanId === plan.id;
            const monthly = plan.monthlyPrice || 0;
            const yearly = annualTotal(plan);
            const savings = annualSavings(plan);

            const handleCta = () => {
              if (isEnterprise) {
                // Enterprise é contratado sob medida — sem checkout público
                setEnterpriseOpen(true);
                return;
              }
              router.push(`/subscriptions/checkout?plan=${plan.id}&cycle=${billingCycle}`);
            };

            return (
              <motion.div key={plan.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="flex">
                <div className={cn(
                  'relative rounded-2xl p-6 w-full flex flex-col',
                  plan.highlighted
                    ? 'border-2 border-primary bg-card shadow-xl shadow-primary/10 xl:scale-[1.03]'
                    : 'border border-border bg-card',
                )}>
                  {plan.highlighted && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold tracking-wide whitespace-nowrap">
                      MAIS POPULAR
                    </div>
                  )}
                  {isCurrent && !plan.highlighted && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-success text-white text-xs font-bold whitespace-nowrap">
                      Plano atual
                    </div>
                  )}
                  <div className="flex items-center gap-3 mb-3">
                    <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br text-white', PLAN_COLORS[plan.plan] || 'from-primary to-primary')}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4 min-h-[2.5rem]">{plan.description || 'Plano NutriGuards'}</p>

                  {/* Preço */}
                  <div className="mb-4">
                    {isEnterprise ? (
                      <>
                        <span className="text-sm text-muted-foreground">A partir de</span>
                        <div>
                          <span className="text-3xl font-extrabold text-foreground">{formatCurrency(monthly)}</span>
                          <span className="text-muted-foreground text-sm">/mês</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Valor sob medida conforme a sua operação</p>
                      </>
                    ) : billingCycle === 'YEARLY' ? (
                      <>
                        <span className="text-4xl font-extrabold text-foreground">{formatCurrency(yearly ?? 0)}</span>
                        <span className="text-muted-foreground text-sm">/ano</span>
                        <p className="text-xs text-muted-foreground mt-1">
                          equivalente a <span className="font-medium text-foreground">{formatCurrency(plan.yearlyPrice ?? 0)}</span>/mês
                        </p>
                        <p className="text-xs text-success mt-1.5 font-medium">
                          Economize {formatCurrency(savings)}/ano
                        </p>
                      </>
                    ) : (
                      <>
                        <span className="text-4xl font-extrabold text-foreground">{formatCurrency(monthly)}</span>
                        <span className="text-muted-foreground text-sm">/mês</span>
                        {yearly != null && (
                          <p className="text-xs text-muted-foreground mt-1">
                            ou {formatCurrency(yearly)}/ano ({formatCurrency(plan.yearlyPrice ?? 0)}/mês)
                          </p>
                        )}
                      </>
                    )}
                    {billingCycle === 'YEARLY' && !isEnterprise && (
                      <div className="mt-2 p-2.5 rounded-lg bg-primary/5 border border-primary/20 flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 text-primary shrink-0" />
                        <p className="text-xs text-foreground">Pague 10 meses e use por 12</p>
                      </div>
                    )}
                  </div>

                  {/* Features — regra atual: todo plano pago libera TODAS as
                      abas; a única diferença é a quantidade de usuários
                      incluídos (excedente = R$ 20/mês automático). */}
                  <ul className="space-y-2 mb-6 flex-1">
                    <li className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      <span className="text-muted-foreground">
                        {usersIncludedLabel(plan)}
                      </span>
                    </li>
                    <li className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      <span className="text-muted-foreground">Todas as abas e funcionalidades liberadas</span>
                    </li>
                    {!isEnterprise && (
                      <li className="flex items-start gap-2 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">
                          Usuário extra: <span className="font-medium text-foreground">+R$ 20/mês</span> (cobrança automática)
                        </span>
                      </li>
                    )}
                    {plan.trialDays > 0 && (
                      <li className="flex items-start gap-2 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">{plan.trialDays} dias de teste grátis</span>
                      </li>
                    )}
                  </ul>

                  <Button
                    variant={plan.highlighted ? 'gradient' : 'outline'}
                    className="w-full mt-auto min-h-[2.75rem]"
                    onClick={handleCta}
                    disabled={isCurrent}
                  >
                    {isCurrent
                      ? 'Plano atual'
                      : isEnterprise
                        ? 'Falar com vendas'
                        : 'Começar agora'}
                    {!isCurrent && <ArrowRight className="ml-2 h-4 w-4" />}
                  </Button>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <div className="text-center">
        <p className="text-sm text-muted-foreground flex items-center justify-center gap-1">
          <Shield className="h-4 w-4" /> Os planos incluem teste grátis de 14 dias. Cancele quando quiser.
        </p>
      </div>

      <EnterpriseContactModal
        open={enterpriseOpen}
        onClose={() => setEnterpriseOpen(false)}
        source="plans"
      />

      {/* Tabela comparativa */}
      {displayPlans.length > 0 && (
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-foreground">Compare os planos</h2>
            <p className="text-muted-foreground mt-1">Veja em detalhes o que cada plano oferece</p>
          </div>
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Recurso</th>
                    {displayPlans.map((plan: any) => (
                      <th key={plan.id} className={cn('text-center px-3 py-3', plan.highlighted && 'bg-primary/5')}>
                        <span className={cn('font-bold', plan.highlighted ? 'text-primary' : 'text-foreground')}>
                          {plan.name}
                        </span>
                        {plan.highlighted && (
                          <span className="block text-[10px] font-bold text-primary tracking-wide mt-0.5">MAIS POPULAR</span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map((group) => (
                    group.rows.map((row, rowIdx) => {
                      const isFirst = rowIdx === 0;
                      const rowSpan = group.rows.length;
                      return (
                        <tr key={`${group.category}-${row.label}`} className={cn('border-b border-border/60 last:border-0', rowIdx % 2 === 1 && 'bg-muted/20')}>
                          {isFirst && (
                            <td rowSpan={rowSpan} className="px-4 py-2 align-top pt-3 font-semibold text-foreground text-xs uppercase tracking-wide">
                              {group.category}
                            </td>
                          )}
                          <td className="px-4 py-2.5 text-muted-foreground">{row.label}</td>
                          {row.cells.map((cell, ci) => (
                            <td key={ci} className="px-3 py-2.5 text-center">
                              <CompareCellView cell={cell} />
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
