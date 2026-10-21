'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Users, Building2, CreditCard, DollarSign, TrendingUp,
  Loader2, AlertCircle, RefreshCw, Search, UserX,
  FileText, BarChart3, Inbox,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { adminApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  totalCompanies: number;
  activeCompanies: number;
  trialingCompanies: number;
  totalSubscriptions: number;
  activeSubscriptions: number;
  totalInspections: number;
  inspectionsThisMonth: number;
  totalPayments: number;
  paymentsThisMonth: number;
  mrr: number;
  recentUsers: number;
  usersByRole: { role: string; count: number }[];
}

interface UserItem {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  avatar?: string;
  phone?: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
  companyId: string | null;
  createdAt: string;
}

interface CompanyItem {
  id: string;
  name: string;
  status: string;
  segment: string;
  _count: { users: number; subscriptions: number };
  createdAt: string;
}

interface SubscriptionItem {
  id: string;
  status: string;
  company: { id: string; name: string };
  plan: { id: string; name: string; monthlyPrice?: number; yearlyPrice?: number };
  createdAt: string;
}

interface PaymentItem {
  id: string;
  amount: number;
  status: string;
  paymentMethod: string;
  subscription?: { company: { id: string; name: string } };
  createdAt: string;
}

interface PaginatedResponse<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Administrador',
  SUPERVISOR: 'Supervisor',
  CONSULTANT: 'Consultor',
  EMPLOYEE: 'Funcionário',
  CLIENT: 'Cliente',
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  SUSPENDED: 'Suspenso',
  PENDING_VERIFICATION: 'Pendente',
  TRIALING: 'Trial',
  CANCELLED: 'Cancelado',
  PAID: 'Pago',
  PENDING: 'Pendente',
  FAILED: 'Falhou',
  REFUNDED: 'Reembolsado',
};

function statusBadge(status: string) {
  const base = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium';
  const colors: Record<string, string> = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-500',
    INACTIVE: 'bg-slate-500/10 text-slate-500',
    SUSPENDED: 'bg-red-500/10 text-red-500',
    PENDING_VERIFICATION: 'bg-amber-500/10 text-amber-500',
    TRIALING: 'bg-blue-500/10 text-blue-500',
    CANCELLED: 'bg-red-500/10 text-red-500',
    PAID: 'bg-emerald-500/10 text-emerald-500',
    PENDING: 'bg-amber-500/10 text-amber-500',
    FAILED: 'bg-red-500/10 text-red-500',
    REFUNDED: 'bg-violet-500/10 text-violet-500',
  };
  return cn(base, colors[status] || 'bg-muted text-muted-foreground');
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="border-destructive/50 bg-destructive/5">
      <CardContent className="p-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-destructive">Erro ao carregar dados</p>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Tentar novamente
        </Button>
      </CardContent>
    </Card>
  );
}

function EmptyState({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <Card>
      <CardContent className="p-12 flex flex-col items-center justify-center text-center">
        <div className="flex items-center justify-center w-14 h-14 rounded-full bg-muted mb-4">
          <Icon className="h-7 w-7 text-muted-foreground" />
        </div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview Tab
// ---------------------------------------------------------------------------
function OverviewTab() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await adminApi.getDashboard();
      setStats(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={fetchStats} />;
  if (!stats) return null;

  const statCards = [
    { label: 'Total Usuários', value: stats.totalUsers.toLocaleString('pt-BR'), sub: `${stats.activeUsers} ativos`, icon: Users, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
    { label: 'Empresas', value: stats.totalCompanies.toLocaleString('pt-BR'), sub: `${stats.activeCompanies} ativas · ${stats.trialingCompanies} em trial`, icon: Building2, color: 'text-emerald-500', bgColor: 'bg-emerald-500/10' },
    { label: 'Assinaturas Ativas', value: stats.activeSubscriptions.toLocaleString('pt-BR'), sub: `${stats.totalSubscriptions} total`, icon: CreditCard, color: 'text-violet-500', bgColor: 'bg-violet-500/10' },
    { label: 'MRR', value: formatCurrency(stats.mrr), sub: `${stats.paymentsThisMonth} pagamentos este mês`, icon: DollarSign, color: 'text-amber-500', bgColor: 'bg-amber-500/10' },
    { label: 'Inspeções este Mês', value: stats.inspectionsThisMonth.toLocaleString('pt-BR'), sub: `${stats.totalInspections} total`, icon: FileText, color: 'text-rose-500', bgColor: 'bg-rose-500/10' },
    { label: 'Novos Usuários (7d)', value: stats.recentUsers.toLocaleString('pt-BR'), sub: 'Últimos 7 dias', icon: TrendingUp, color: 'text-cyan-500', bgColor: 'bg-cyan-500/10' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl', stat.bgColor)}>
                  <stat.icon className={cn('h-6 w-6', stat.color)} />
                </div>
              </div>
              <p className="text-3xl font-bold text-foreground">{stat.value}</p>
              <p className="text-sm font-medium text-foreground mt-1">{stat.label}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{stat.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Users by role */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Usuários por Perfil</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {stats.usersByRole.map((item) => (
              <div key={item.role} className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-2xl font-bold text-foreground">{item.count}</p>
                <p className="text-xs text-muted-foreground mt-1">{ROLE_LABELS[item.role] || item.role}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Users Tab
// ---------------------------------------------------------------------------
function UsersTab() {
  const [data, setData] = useState<PaginatedResponse<UserItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getUsers({ page, limit: 10, search: search || undefined });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou email..."
            className="pl-9"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorBanner message={error} onRetry={fetchUsers} />}

      {!loading && !error && data && (
        <>
          {data.data.length === 0 ? (
            <EmptyState icon={UserX} title="Nenhum usuário encontrado" description={search ? 'Tente alterar os termos da busca.' : 'Nenhum usuário cadastrado na plataforma.'} />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-4 font-medium text-muted-foreground">Usuário</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Email</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Perfil</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Criado em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map((user) => (
                      <tr key={user.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4">
                          <p className="font-medium text-foreground">{user.name}</p>
                        </td>
                        <td className="p-4 text-muted-foreground">{user.email}</td>
                        <td className="p-4">
                          <span className="text-xs font-medium text-muted-foreground">{ROLE_LABELS[user.role] || user.role}</span>
                        </td>
                        <td className="p-4">
                          <span className={statusBadge(user.status)}>{STATUS_LABELS[user.status] || user.status}</span>
                        </td>
                        <td className="p-4 text-muted-foreground">{formatDate(user.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Pagination */}
          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mostrando {((data.meta.page - 1) * data.meta.limit) + 1} a {Math.min(data.meta.page * data.meta.limit, data.meta.total)} de {data.meta.total}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Companies Tab
// ---------------------------------------------------------------------------
function CompaniesTab() {
  const [data, setData] = useState<PaginatedResponse<CompanyItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getCompanies({ page, limit: 10, search: search || undefined });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { fetchCompanies(); }, [fetchCompanies]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome..."
            className="pl-9"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorBanner message={error} onRetry={fetchCompanies} />}

      {!loading && !error && data && (
        <>
          {data.data.length === 0 ? (
            <EmptyState icon={Building2} title="Nenhuma empresa encontrada" description={search ? 'Tente alterar os termos da busca.' : 'Nenhuma empresa cadastrada na plataforma.'} />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-4 font-medium text-muted-foreground">Empresa</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Segmento</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Usuários</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Criada em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map((company) => (
                      <tr key={company.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4">
                          <p className="font-medium text-foreground">{company.name}</p>
                        </td>
                        <td className="p-4 text-muted-foreground">{company.segment || '—'}</td>
                        <td className="p-4">
                          <span className={statusBadge(company.status)}>{STATUS_LABELS[company.status] || company.status}</span>
                        </td>
                        <td className="p-4 text-muted-foreground">{company._count.users}</td>
                        <td className="p-4 text-muted-foreground">{formatDate(company.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mostrando {((data.meta.page - 1) * data.meta.limit) + 1} a {Math.min(data.meta.page * data.meta.limit, data.meta.total)} de {data.meta.total}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Subscriptions Tab
// ---------------------------------------------------------------------------
function SubscriptionsTab() {
  const [data, setData] = useState<PaginatedResponse<SubscriptionItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getSubscriptions({
        page,
        limit: 10,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { fetchSubscriptions(); }, [fetchSubscriptions]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        {['', 'ACTIVE', 'CANCELLED', 'TRIALING'].map((s) => (
          <Button
            key={s}
            variant={statusFilter === s ? 'default' : 'outline'}
            size="sm"
            onClick={() => { setStatusFilter(s); setPage(1); }}
          >
            {s ? STATUS_LABELS[s] || s : 'Todas'}
          </Button>
        ))}
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorBanner message={error} onRetry={fetchSubscriptions} />}

      {!loading && !error && data && (
        <>
          {data.data.length === 0 ? (
            <EmptyState icon={CreditCard} title="Nenhuma assinatura encontrada" description="Nenhuma assinatura corresponde ao filtro selecionado." />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-4 font-medium text-muted-foreground">Empresa</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Plano</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Valor</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Criada em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map((sub) => (
                      <tr key={sub.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium text-foreground">{sub.company?.name || '—'}</td>
                        <td className="p-4 text-muted-foreground">{sub.plan?.name || '—'}</td>
                        <td className="p-4 text-muted-foreground">{formatCurrency(sub.plan?.monthlyPrice || sub.plan?.yearlyPrice || 0)}</td>
                        <td className="p-4">
                          <span className={statusBadge(sub.status)}>{STATUS_LABELS[sub.status] || sub.status}</span>
                        </td>
                        <td className="p-4 text-muted-foreground">{formatDate(sub.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mostrando {((data.meta.page - 1) * data.meta.limit) + 1} a {Math.min(data.meta.page * data.meta.limit, data.meta.total)} de {data.meta.total}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Payments Tab
// ---------------------------------------------------------------------------
function PaymentsTab() {
  const [data, setData] = useState<PaginatedResponse<PaymentItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getPayments({ page, limit: 10 });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { fetchPayments(); }, [fetchPayments]);

  return (
    <div className="space-y-4">
      {loading && <LoadingSpinner />}
      {error && <ErrorBanner message={error} onRetry={fetchPayments} />}

      {!loading && !error && data && (
        <>
          {data.data.length === 0 ? (
            <EmptyState icon={DollarSign} title="Nenhum pagamento encontrado" description="Nenhum pagamento registrado na plataforma." />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-4 font-medium text-muted-foreground">Empresa</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Valor</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Método</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map((payment) => (
                      <tr key={payment.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium text-foreground">{payment.subscription?.company?.name || '—'}</td>
                        <td className="p-4 text-muted-foreground">{formatCurrency(payment.amount || 0)}</td>
                        <td className="p-4 text-muted-foreground">{payment.paymentMethod || '—'}</td>
                        <td className="p-4">
                          <span className={statusBadge(payment.status)}>{STATUS_LABELS[payment.status] || payment.status}</span>
                        </td>
                        <td className="p-4 text-muted-foreground">{formatDate(payment.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mostrando {((data.meta.page - 1) * data.meta.limit) + 1} a {Math.min(data.meta.page * data.meta.limit, data.meta.total)} de {data.meta.total}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Analytics Tab
// ---------------------------------------------------------------------------
function AnalyticsTab() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Analytics da Plataforma</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-lg bg-muted/30 flex flex-col items-center justify-center text-center">
              <BarChart3 className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">Gráficos detalhados</p>
              <p className="text-xs text-muted-foreground mt-1">
                Os gráficos de crescimento, receita e aquisição de usuários serão carregados aqui com dados do backend.
              </p>
            </div>
            <div className="p-8 rounded-lg bg-muted/30 flex flex-col items-center justify-center text-center">
              <FileText className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">Relatórios exportáveis</p>
              <p className="text-xs text-muted-foreground mt-1">
                Relatórios em PDF com métricas completas estarão disponíveis para download nesta seção.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Admin Dashboard
// ---------------------------------------------------------------------------
// Ícones coloridos por aba (mesma paleta dos cards de estatística)
const TABS = [
  { value: 'overview', label: 'Visão Geral', icon: BarChart3, color: 'text-cyan-500' },
  { value: 'users', label: 'Usuários', icon: Users, color: 'text-blue-500' },
  { value: 'companies', label: 'Empresas', icon: Building2, color: 'text-emerald-500' },
  { value: 'subscriptions', label: 'Assinaturas', icon: CreditCard, color: 'text-violet-500' },
  { value: 'payments', label: 'Pagamentos', icon: DollarSign, color: 'text-amber-500' },
  { value: 'analytics', label: 'Analytics', icon: TrendingUp, color: 'text-rose-500' },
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

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full max-w-2xl grid grid-cols-3 md:grid-cols-6 h-auto">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className={cn('h-4 w-4', tab.color)} />
              <span className="hidden md:inline">{tab.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab />
        </TabsContent>

        <TabsContent value="users">
          <UsersTab />
        </TabsContent>

        <TabsContent value="companies">
          <CompaniesTab />
        </TabsContent>

        <TabsContent value="subscriptions">
          <SubscriptionsTab />
        </TabsContent>

        <TabsContent value="payments">
          <PaymentsTab />
        </TabsContent>

        <TabsContent value="analytics">
          <AnalyticsTab />
        </TabsContent>
      </Tabs>
    </motion.div>
  );
}
