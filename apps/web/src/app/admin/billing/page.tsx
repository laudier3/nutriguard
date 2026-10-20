'use client';

/**
 * Financeiro (admin) — indicadores REAIS de cobrança da plataforma:
 * receita, MRR, inadimplência, métodos de pagamento e séries mensais.
 * Somente leitura: nenhum status é alterado nesta tela.
 */

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  DollarSign, TrendingUp, CreditCard, ThumbsUp, ThumbsDown,
  CalendarClock, AlertTriangle, Percent, Loader2,
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from 'recharts';
import { adminApi } from '@/lib/api-services';
import { ErrorState } from '@/components/ui/error-state';
import { StatCard } from '@/components/ui/stat-card';
import { ChartWrapper } from '@/components/ui/chart-wrapper';
import { formatCurrency } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Paleta (validada p/ CVD em ambas as superfícies): identidade emerald da
// marca + azul/âmbar para Pix/boleto; vermelho reservado para recusa.
// ---------------------------------------------------------------------------
const COLORS = {
  revenue: '#059669',
  approved: '#059669',
  rejected: '#ef4444',
  methods: ['#059669', '#0284c7', '#d97706'],
};

interface BillingData {
  monthRevenue: number;
  approvedThisMonth: number;
  rejectedThisMonth: number;
  activeSubscriptions: number;
  newSubscriptionsThisMonth: number;
  cancelledSubscriptionsThisMonth: number;
  mrr: number;
  openInvoices: { count: number; total: number };
  overdue: { count: number; total: number };
  inadimplenciaRate: number;
  methods: { method: string; label: string; count: number; total: number }[];
  series: { month: string; revenue: number; approved: number; rejected: number }[];
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm shadow-md">
      {label && <p className="font-medium text-foreground mb-1">{label}</p>}
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color || p.fill }} />
          {p.name}: <span className="font-medium text-foreground">{formatCurrency(Number(p.value ?? 0))}</span>
        </p>
      ))}
    </div>
  );
}

export default function AdminBillingPage() {
  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getBillingDashboard();
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }
  if (error || !data) {
    return <ErrorState title="Erro ao carregar" message={error || 'Sem dados'} onRetry={fetchData} />;
  }

  const methodTotal = data.methods.reduce((acc, m) => acc + m.total, 0);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Financeiro</h1>
        <p className="text-muted-foreground mt-1">
          Indicadores reais de cobrança da plataforma — receita, MRR, inadimplência e métodos.
        </p>
      </div>

      {/* Indicadores principais */}
      <div className="grid grid-cols-4 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Receita do mês"
          value={formatCurrency(data.monthRevenue)}
          description={`${data.approvedThisMonth} pagamentos aprovados`}
          icon={DollarSign}
          variant="success"
        />
        <StatCard
          label="MRR (recorrente)"
          value={formatCurrency(data.mrr)}
          description={`${data.activeSubscriptions} assinaturas ativas`}
          icon={TrendingUp}
        />
        <StatCard
          label="Em atraso"
          value={formatCurrency(data.overdue.total)}
          description={`${data.overdue.count} faturas vencidas`}
          icon={AlertTriangle}
          variant="warning"
        />
        <StatCard
          label="Inadimplência"
          value={`${(data.inadimplenciaRate * 100).toFixed(1)}%`}
          description="atrasado ÷ receita esperada (MRR)"
          icon={Percent}
          variant={data.inadimplenciaRate > 0.1 ? 'destructive' : 'default'}
        />
      </div>

      {/* Movimentação e cobranças em aberto */}
      <div className="grid grid-cols-4 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Aprovados no mês"
          value={data.approvedThisMonth}
          icon={ThumbsUp}
          variant="success"
        />
        <StatCard
          label="Recusados no mês"
          value={data.rejectedThisMonth}
          icon={ThumbsDown}
          variant="destructive"
        />
        <StatCard
          label="Cobranças em aberto"
          value={formatCurrency(data.openInvoices.total)}
          description={`${data.openInvoices.count} faturas a vencer`}
          icon={CalendarClock}
        />
        <StatCard
          label="Assinaturas"
          value={data.activeSubscriptions}
          description={`+${data.newSubscriptionsThisMonth} novas · ${data.cancelledSubscriptionsThisMonth} canceladas no mês`}
          icon={CreditCard}
        />
      </div>

      {/* Gráficos */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartWrapper
          title="Receita dos últimos 6 meses"
          description="Pagamentos aprovados por mês (R$)"
          height={300}
        >
          <div className="text-muted-foreground h-full w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.series} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLORS.revenue} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={COLORS.revenue} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.15} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'currentColor' }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fontSize: 12, fill: 'currentColor' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                  width={40}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: COLORS.revenue, strokeOpacity: 0.35 }} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Receita"
                  stroke={COLORS.revenue}
                  strokeWidth={2}
                  fill="url(#gradRevenue)"
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartWrapper>

        <ChartWrapper
          title="Aprovados × recusados"
          description="Pagamentos por mês"
          height={300}
        >
          <div className="text-muted-foreground h-full w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.series} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.15} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'currentColor' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 12, fill: 'currentColor' }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'currentColor', fillOpacity: 0.06 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                <Bar dataKey="approved" name="Aprovados" fill={COLORS.approved} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="rejected" name="Recusados" fill={COLORS.rejected} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartWrapper>
      </div>

      {/* Distribuição por método + tabela (visão tabular acessível) */}
      <ChartWrapper
        title="Distribuição por método de pagamento"
        description="Pagamentos aprovados dos últimos 6 meses"
        height={data.methods.length * 64 + 40}
      >
        <div className="space-y-3">
          {data.methods.map((m, i) => {
            const share = methodTotal > 0 ? (m.total / methodTotal) * 100 : 0;
            const color = COLORS.methods[i % COLORS.methods.length];
            return (
              <div key={m.method} className="flex items-center gap-3">
                <span className="w-20 text-sm text-foreground shrink-0">{m.label}</span>
                <div className="flex-1 h-6 rounded bg-muted overflow-hidden">
                  <div
                    className="h-full rounded"
                    style={{ width: `${Math.max(share, 2)}%`, background: color }}
                  />
                </div>
                <span className="w-16 text-right text-sm font-medium text-foreground shrink-0">
                  {share.toFixed(0)}%
                </span>
              </div>
            );
          })}
          <table className="w-full text-sm mt-4">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="text-left font-medium py-2">Método</th>
                <th className="text-right font-medium py-2">Pagamentos</th>
                <th className="text-right font-medium py-2">Valor aprovado</th>
              </tr>
            </thead>
            <tbody>
              {data.methods.map((m, i) => (
                <tr key={m.method} className="border-b border-border/60">
                  <td className="py-2 flex items-center gap-2">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: COLORS.methods[i % COLORS.methods.length] }} />
                    {m.label}
                  </td>
                  <td className="py-2 text-right">{m.count}</td>
                  <td className="py-2 text-right font-medium">{formatCurrency(m.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartWrapper>
    </motion.div>
  );
}
