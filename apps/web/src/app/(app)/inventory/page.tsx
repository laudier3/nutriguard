'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Package, AlertTriangle, Clock, TrendingDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { useInventory } from '@/hooks/use-inventory';
import { cn, formatCurrency } from '@/lib/utils';

export default function InventoryPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const { data: itemsData, isLoading, error, refetch } = useInventory({ search: search || undefined });
  const items = itemsData?.data || itemsData || [];

  // Compute summary stats
  const totalItems = items.length;
  const lowStock = items.filter((i: any) => i.currentStock != null && i.minStock != null && i.currentStock <= i.minStock).length;
  const expiringSoon = items.filter((i: any) => i.expirationDate && new Date(i.expirationDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)).length;

  if (error && !isLoading) {
    return <ErrorState title="Erro ao carregar inventário" message={(error as any)?.message} onRetry={() => refetch()} />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader title="Inventário" description="Gerencie seu estoque e movimentações">
        <Button variant="gradient" onClick={() => router.push('/inventory/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Item
        </Button>
      </PageHeader>

      {/* Summary */}
      <div className="grid grid-cols-4 sm:grid-cols-3 gap-2 sm:gap-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard label="Total de Itens" value={totalItems} icon={Package} variant="default" />
            <StatCard label="Estoque Baixo" value={lowStock} icon={TrendingDown} variant={lowStock > 0 ? 'warning' : 'success'} />
            <StatCard label="Vencendo em 30 dias" value={expiringSoon} icon={Clock} variant={expiringSoon > 0 ? 'destructive' : 'success'} />
          </>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <FilterBar searchPlaceholder="Buscar itens..." searchValue={search} onSearchChange={setSearch} />
        </CardContent>
      </Card>

      {/* Items */}
      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4"><Skeleton variant="text" className="w-full h-16" /></CardContent></Card>
          ))}
        </div>
      )}

      {!isLoading && items.length === 0 && (
        <EmptyState icon={Package} title="Nenhum item encontrado" description={search ? 'Tente alterar a busca.' : 'Cadastre itens no inventário.'} />
      )}

      {!isLoading && items.length > 0 && (
        <div className="space-y-2">
          {items.map((item: any, i: number) => (
            <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/inventory/${item.id}`)}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn('flex items-center justify-center w-10 h-10 rounded-lg',
                        item.currentStock <= (item.minStock || 0) ? 'bg-destructive/10' : 'bg-primary/10',
                      )}>
                        <Package className={cn('h-5 w-5',
                          item.currentStock <= (item.minStock || 0) ? 'text-destructive' : 'text-primary',
                        )} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-foreground">{item.name}</p>
                          {item.currentStock <= (item.minStock || 0) && (
                            <Badge variant="destructive">Estoque baixo</Badge>
                          )}
                          {item.expirationDate && new Date(item.expirationDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && (
                            <Badge variant="warning">Vencimento próximo</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.category && `${item.category} · `}
                          {item.unit && `Unidade: ${item.unit}`}
                          {item.lotNumber && ` · Lote: ${item.lotNumber}`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-foreground">{item.currentStock ?? '—'} {item.unit || ''}</p>
                      {item.costPrice != null && (
                        <p className="text-xs text-muted-foreground">{formatCurrency(item.costPrice)}/un</p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
