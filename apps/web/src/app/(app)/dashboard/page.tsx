'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Users, ClipboardCheck, SearchCheck,
  AlertTriangle, CalendarDays,
  ArrowRight, ChefHat, PartyPopper,
} from 'lucide-react';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { PageHeader } from '@/components/ui/page-header';
import { ChartWrapper } from '@/components/ui/chart-wrapper';
import { SkeletonCard, Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { InstallAppButton } from '@/components/shared/install-app-button';
import { useAuth } from '@/stores/auth-store';
import { useDashboard } from '@/hooks/use-dashboard';
import { usePlanUsage } from '@/hooks/use-plan-usage';
import { FeedbackHomeSection } from '@/components/feedback/feedback-home-section';
import { cn } from '@/lib/utils';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';

const COLORS = ['#059669', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444'];

const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

/** 'YYYY-MM' -> 'Mar' */
function formatMonthLabel(month: string) {
  const [year, monthIndex] = month.split('-').map(Number);
  const label = monthFormatter.format(new Date(year, monthIndex - 1, 1)).replace('.', '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  // Onboarding concluído: o cartão de parabéns é dispensável (persiste no
  // localStorage — some da tela sem voltar)
  useEffect(() => {
    try {
      if (localStorage.getItem('onboarding-congrats-dismissed') === '1') {
        setOnboardingDismissed(true);
      }
    } catch { /* localStorage indisponível — sem estado persistido */ }
  }, []);

  const dismissOnboarding = () => {
    try { localStorage.setItem('onboarding-congrats-dismissed', '1'); } catch { /* ignora */ }
    setOnboardingDismissed(true);
  };
  const { stats, recentInspections, isLoading, error, refetch } = useDashboard();
  const { data: usage } = usePlanUsage();

  // Paciente (role CLIENT) usa exclusivamente o portal
  useEffect(() => {
    if (user?.role === 'CLIENT') router.replace('/portal');
  }, [user?.role, router]);

  const monthlyData = (stats?.monthly ?? []).map((point) => ({
    ...point,
    month: formatMonthLabel(point.month),
  }));

  const usageItems = [
    { key: 'users', label: 'Usuários' },
    { key: 'clients', label: 'Clientes' },
    { key: 'checklists', label: 'Checklists' },
    { key: 'inspections', label: 'Inspeções/mês' },
    { key: 'recipes', label: 'Receitas' },
    { key: 'companies', label: 'Empresas' },
    { key: 'storage', label: 'Armazenamento (MB)' },
  ].map(({ key, label }) => {
    const data = (usage as any)?.[key];
    const current = data?.current ?? 0;
    const max = data?.max;
    const pct = max && max > 0 ? Math.min((current / max) * 100, 100) : 0;
    return { key, label, current, max, pct };
  });

  // Recurso mais próximo do limite (≥ 85%) para exibir o alerta de upgrade
  const nearLimit = usageItems
    .filter((u) => u.max && u.max > 0 && u.pct >= 85)
    .sort((a, b) => b.pct - a.pct)[0];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  if (error) {
    return (
      <ErrorState
        title="Erro ao carregar dashboard"
        message={error.message || 'Não foi possível carregar os dados do dashboard.'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="visible" className="space-y-6">
      <motion.div variants={itemVariants}>
        <PageHeader
          title="Dashboard"
          description="Bem-vindo de volta! Aqui está o resumo do seu dia."
        >
          {/* Reteste 23/12 (item 2): botão de instalação visível no dashboard */}
          <InstallAppButton compact />
          <Button variant="outline" size="sm">
            <CalendarDays className="h-4 w-4 mr-2" />
            Hoje
          </Button>
          <Link href="/inspections/new">
            <Button variant="gradient" size="sm">
              <SearchCheck className="h-4 w-4 mr-2" />
              Nova Inspeção
            </Button>
          </Link>
        </PageHeader>
      </motion.div>

      {/* Stats cards */}
      <motion.div variants={itemVariants} className="grid grid-cols-4 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard
              label="Total de Clientes"
              value={stats ? String(stats.totalClients ?? 0) : '–'}
              icon={Users}
              variant="info"
            />
            <StatCard
              label="Inspeções este mês"
              value={String(stats?.thisMonth ?? '–')}
              description={stats?.completionRate ? `${stats.completionRate}% concluídas` : undefined}
              icon={SearchCheck}
              variant="default"
            />
            <StatCard
              label="Média de Pontuação"
              value={stats?.avgScore ? `${stats.avgScore}%` : '–'}
              description={stats?.total ? `${stats.completed}/${stats.total} inspeções` : undefined}
              icon={ClipboardCheck}
              variant="success"
            />
            <StatCard
              label="Pendências"
              value={String(stats?.pending ?? '–')}
              trend={(stats?.pending ?? 0) > 0 ? { value: 'Atenção necessária', positive: false } : undefined}
              icon={AlertTriangle}
              variant={(stats?.pending ?? 0) > 0 ? 'warning' : 'success'}
            />
          </>
        )}
      </motion.div>

      {/* Plan usage */}
      {usage && usage.plan && (
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                Uso do Plano — {usage.plan.plan?.name || 'Atual'}
                <Badge variant="success" className="text-xs">Ativo</Badge>
              </CardTitle>
              <CardDescription>Limites e consumo do seu plano atual</CardDescription>
            </CardHeader>
            <CardContent>
              {nearLimit && (
                <div className="mb-4 p-3 rounded-lg bg-warning/10 border border-warning/30 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-warning flex-shrink-0" />
                    <p className="text-sm text-foreground">
                      Você está utilizando <span className="font-semibold">{Math.round(nearLimit.pct)}%</span> do
                      limite de <span className="font-semibold">{nearLimit.label.toLowerCase()}</span>
                      {' '}({nearLimit.current} de {nearLimit.max}).
                    </p>
                  </div>
                  <Button variant="gradient" size="sm" onClick={() => router.push('/subscriptions/plans')}>
                    Fazer upgrade <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              )}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4">
                {usageItems.map(({ key, label, current, max, pct }) => (
                  <div key={key} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium text-foreground">
                        {max === null || max === undefined ? (
                          <span className="text-success">∞</span>
                        ) : (
                          `${current}/${max}`
                        )}
                      </span>
                    </div>
                    {max !== null && max !== undefined && max > 0 && (
                      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            pct >= 90 ? 'bg-destructive' : pct >= 70 ? 'bg-warning' : 'bg-primary',
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                    {max === null || max === undefined ? (
                      <div className="h-1.5 bg-success/20 rounded-full overflow-hidden">
                        <div className="h-full bg-success/40 rounded-full w-full" />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Charts row */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Inspections over time */}
        <ChartWrapper title="Inspeções (últimos 6 meses)" description="Inspeções realizadas por mês" className="lg:col-span-2" loading={isLoading}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="month" className="text-xs" />
              <YAxis className="text-xs" />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                }}
              />
              <Bar dataKey="completed" name="Concluídas" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="scheduled" name="Agendadas" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartWrapper>

        {/* Score distribution */}
        <ChartWrapper title="Distribuição de Scores" description="Performance das inspeções" loading={isLoading}>
          {!isLoading && stats && (stats.scoreDistribution ?? []).every((d: any) => d.value === 0) ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-2 p-4">
              <SearchCheck className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Nenhuma inspeção ainda — comece a primeira
              </p>
              <Link href="/inspections/new">
                <Button variant="link" size="sm">Criar primeira inspeção</Button>
              </Link>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats?.scoreDistribution ?? []}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {COLORS.map((color, i) => (
                    <Cell key={i} fill={color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--popover)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartWrapper>
      </motion.div>

      {/* Onboarding: checklist de progresso de 3 passos (item 5 do reteste).
          Ao concluir os 3, vira um cartão de parabéns dispensável. */}
      {!isLoading && stats && (() => {
        const steps = [
          {
            done: (stats.totalClients ?? 0) > 0,
            label: 'Cadastre ou use o cliente de exemplo',
            hint: 'O cliente "Restaurante Exemplo" já está na sua conta',
            href: '/clients',
          },
          {
            done: (stats.completed ?? 0) > 0,
            label: 'Aplique o checklist RDC 216 pronto',
            hint: 'RDC 216, 275 e 429 já estão na sua conta',
            href: '/inspections/new',
          },
          {
            done: (stats.reportsGenerated ?? 0) > 0,
            label: 'Gere e assine o relatório em PDF',
            hint: 'Com QR Code que valida em página pública',
            href: '/inspections',
          },
        ];
        const allDone = steps.every((step) => step.done);
        const dismissed = onboardingDismissed;
        if (allDone && !dismissed) {
          return (
            <motion.div variants={itemVariants}>
              <Card className="border-success/30 bg-success/5">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <PartyPopper className="h-4 w-4 text-success" /> Parabéns! Você completou o fluxo
                      </CardTitle>
                      <CardDescription>
                        Cliente cadastrado, checklist aplicado e relatório em PDF gerado — você já domina o NutriGuards. 🎉
                      </CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={dismissOnboarding}>
                      Dispensar
                    </Button>
                  </div>
                </CardHeader>
              </Card>
            </motion.div>
          );
        }
        if (allDone && dismissed) return null;
        return (
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Comece por aqui</CardTitle>
                <CardDescription>Em menos de 10 minutos você gera seu primeiro relatório em PDF</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {steps.map((step, i) => (
                  <Link
                    key={step.label}
                    href={step.href}
                    className={cn(
                      'flex items-center gap-3 p-3 rounded-lg border transition-colors',
                      step.done ? 'border-success/30 bg-success/5' : 'border-border hover:bg-muted/50',
                    )}
                  >
                    <div
                      className={cn(
                        'flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold flex-shrink-0',
                        step.done ? 'bg-success text-white' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {step.done ? '✓' : i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={cn('text-sm font-medium', step.done ? 'text-success' : 'text-foreground')}>
                        {step.label}
                      </p>
                      <p className="text-xs text-muted-foreground">{step.hint}</p>
                    </div>
                    {!step.done && <ArrowRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />}
                  </Link>
                ))}
              </CardContent>
            </Card>
          </motion.div>
        );
      })()}

      {/* Recent inspections + Quick actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div variants={itemVariants} className="lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Inspeções Recentes</CardTitle>
                <CardDescription>Últimas inspeções realizadas</CardDescription>
              </div>
              <Link href="/inspections">
                <Button variant="ghost" size="sm">
                  Ver todas <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-3">
                    <Skeleton variant="circular" className="w-10 h-10" />
                    <div className="flex-1 space-y-1">
                      <Skeleton variant="text" className="w-1/3" />
                      <Skeleton variant="text" className="w-1/2" />
                    </div>
                  </div>
                ))
              ) : recentInspections.length === 0 ? (
                <EmptyState
                  icon={SearchCheck}
                  title="Nenhuma inspeção realizada"
                  description="Crie sua primeira inspeção para começar."
                  action={{ label: 'Criar Inspeção', onClick: () => {} }}
                >
                  <Link href="/inspections/new" className="mt-2 block">
                    <Button variant="link" size="sm">Criar primeira inspeção</Button>
                  </Link>
                </EmptyState>
              ) : (
                <div className="space-y-3">
                  {recentInspections.map((inspection: any) => (
                    <Link
                      key={inspection.id}
                      href={`/inspections/${inspection.id}`}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer block"
                    >
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'flex items-center justify-center w-10 h-10 rounded-lg',
                          inspection.status === 'SCHEDULED' ? 'bg-amber-500/10' : 'bg-emerald-500/10',
                        )}>
                          {inspection.status === 'SCHEDULED' ? (
                            <CalendarDays className="h-5 w-5 text-amber-500" />
                          ) : (
                            <SearchCheck className="h-5 w-5 text-emerald-500" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{inspection.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {inspection.client?.name && `${inspection.client.name} • `}
                            {new Date(inspection.createdAt).toLocaleDateString('pt-BR')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {inspection.score !== null && inspection.score !== undefined ? (
                          <span className={cn(
                            'text-sm font-bold',
                            inspection.score >= 80 ? 'text-success' :
                            inspection.score >= 60 ? 'text-warning' : 'text-destructive',
                          )}>
                            {Math.round(inspection.score)}%
                          </span>
                        ) : (
                          <Badge variant={inspection.status === 'SCHEDULED' ? 'warning' : 'default'}>
                            {inspection.status === 'SCHEDULED' ? 'Agendada' :
                             inspection.status === 'IN_PROGRESS' ? 'Em andamento' : inspection.status}
                          </Badge>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants} className="space-y-4">
          {/* Quick actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ações Rápidas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Link href="/inspections/new">
                <Button variant="outline" className="w-full justify-start" size="sm">
                  <SearchCheck className="h-4 w-4 mr-2" /> Nova Inspeção
                </Button>
              </Link>
              <Link href="/checklists">
                <Button variant="outline" className="w-full justify-start" size="sm">
                  <ClipboardCheck className="h-4 w-4 mr-2" /> Criar Checklist
                </Button>
              </Link>
              <Link href="/clients/new">
                <Button variant="outline" className="w-full justify-start" size="sm">
                  <Users className="h-4 w-4 mr-2" /> Novo Cliente
                </Button>
              </Link>
              <Link href="/reports">
                <Button variant="outline" className="w-full justify-start" size="sm">
                  <ChefHat className="h-4 w-4 mr-2" /> Gerar Relatório
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Upcoming */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Inspeções Agendadas</CardTitle>
              <CardDescription>Próximas a realizar</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="text" className="h-8" />)}
                </div>
              ) : recentInspections.filter((i: any) => i.status === 'SCHEDULED').length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">Nenhuma inspeção agendada</p>
              ) : (
                <div className="space-y-3">
                  {recentInspections
                    .filter((i: any) => i.status === 'SCHEDULED')
                    .slice(0, 4)
                    .map((inspection: any) => (
                      <Link key={inspection.id} href={`/inspections/${inspection.id}`} className="flex gap-3 block">
                        <div className="flex flex-col items-center">
                          <div className="w-2 h-2 rounded-full bg-primary mt-1.5" />
                        </div>
                        <div className="pb-3">
                          <p className="text-sm font-medium text-foreground">{inspection.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {inspection.scheduledAt
                              ? new Date(inspection.scheduledAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
                              : 'Sem data'}
                          </p>
                        </div>
                      </Link>
                    ))}
                </div>
              )}
              <Link href="/calendar">
                <Button variant="outline" className="w-full mt-2" size="sm">
                  <CalendarDays className="h-4 w-4 mr-2" />
                  Ver Agenda Completa
                </Button>
              </Link>
            </CardContent>
          </Card>
        </motion.div>

        {/* Sugestões da comunidade — renderiza só quando o admin habilitar
            a exibição nas configurações de feedback */}
        <FeedbackHomeSection />
      </div>
    </motion.div>
  );
}
