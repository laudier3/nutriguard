'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { useFinancialTransactions, useCashFlow } from '@/hooks/use-financial';
import { cn, formatCurrency } from '@/lib/utils';

export default function FinancialPage() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const {
    data: transactions = [],
    isLoading: txLoading,
    error: txError,
    refetch: refetchTx,
  } = useFinancialTransactions({ search: search || undefined, limit: 20 });

  const {
    data: cashFlow,
    isLoading: cfLoading,
    error: cfError,
  } = useCashFlow();

  const isLoading = txLoading || cfLoading;
  const error = txError || cfError;

  const summary = cashFlow || { revenue: 0, expenses: 0, balance: 0 };

  const typeOptions = [
    { value: '', label: 'Todos' },
    { value: 'REVENUE', label: 'Receitas' },
    { value: 'EXPENSE', label: 'Despesas' },
  ];

  const filteredTransactions = typeFilter
    ? (Array.isArray(transactions) ? transactions : []).filter((t: any) => t.type === typeFilter)
    : transactions;

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar dados financeiros"
        message={(error as any)?.message || 'Não foi possível carregar as informações.'}
        onRetry={() => { refetchTx(); }}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Financeiro"
        description="Fluxo de caixa, receitas e despesas"
      >
        <Button variant="gradient" size="sm">
          <Plus className="h-4 w-4 mr-2" /> Nova Transação
        </Button>
      </PageHeader>

      {/* Summary Cards */}
      <div className="grid grid-cols-4 sm:grid-cols-3 gap-2 sm:gap-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard
              label="Receitas (mês)"
              value={formatCurrency(summary.revenue || 0)}
              icon={TrendingUp}
              variant="success"
            />
            <StatCard
              label="Despesas (mês)"
              value={formatCurrency(summary.expenses || 0)}
              icon={TrendingDown}
              variant="destructive"
            />
            <StatCard
              label="Saldo"
              value={formatCurrency(summary.balance || 0)}
              icon={TrendingUp}
              variant={summary.balance >= 0 ? 'default' : 'destructive'}
            />
          </>
        )}
      </div>

      {/* Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Transações Recentes</CardTitle>
            <CardDescription>Últimas movimentações financeiras</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Buscar transações..."
            searchValue={search}
            onSearchChange={setSearch}
            filters={[
              {
                key: 'type',
                label: 'Tipo',
                options: typeOptions,
              },
            ]}
            filterValues={{ type: typeFilter }}
            onFilterChange={(key, value) => { if (key === 'type') setTypeFilter(value); }}
            className="mb-4"
          />

          <div className="space-y-2">
            {isLoading && (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-3">
                  <Skeleton variant="circular" className="w-10 h-10" />
                  <div className="flex-1 space-y-1">
                    <Skeleton variant="text" className="w-1/3" />
                    <Skeleton variant="text" className="w-1/2" />
                  </div>
                </div>
              ))
            )}

            {!isLoading && filteredTransactions.length === 0 && (
              <EmptyState
                icon={TrendingUp}
                title="Nenhuma transação encontrada"
                description={search || typeFilter ? 'Tente alterar os filtros de busca.' : 'Cadastre sua primeira transação.'}
              />
            )}

            {!isLoading && filteredTransactions.map((t: any) => (
              <div
                key={t.id}
                className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    'flex items-center justify-center w-10 h-10 rounded-lg',
                    t.type === 'REVENUE' ? 'bg-success/10' : 'bg-destructive/10',
                  )}>
                    {t.type === 'REVENUE' ? (
                      <TrendingUp className="h-5 w-5 text-success" />
                    ) : (
                      <TrendingDown className="h-5 w-5 text-destructive" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{t.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.category}
                      {t.dueDate && ` · ${new Date(t.dueDate).toLocaleDateString('pt-BR')}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={cn(
                    'text-sm font-bold',
                    t.type === 'REVENUE' ? 'text-success' : 'text-destructive',
                  )}>
                    {t.type === 'REVENUE' ? '+' : '-'}{formatCurrency(t.amount)}
                  </span>
                  <Badge variant={t.status === 'PAID' ? 'success' : 'warning'}>
                    {t.status === 'PAID' ? 'Pago' : 'Pendente'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
