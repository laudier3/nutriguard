'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, CalendarDays, Clock, MapPin, Building2, User,
  AlertTriangle, CheckCircle2, Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { useInspections } from '@/hooks/use-inspections';
import { cn } from '@/lib/utils';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: any; badgeVariant: 'default' | 'warning' | 'success' | 'secondary' }> = {
  SCHEDULED:    { label: 'Agendada',      color: 'text-blue-500',       bg: 'bg-blue-500/10',       icon: CalendarDays,  badgeVariant: 'default' },
  IN_PROGRESS:  { label: 'Em Andamento',  color: 'text-amber-500',      bg: 'bg-amber-500/10',      icon: Play,          badgeVariant: 'warning' },
  COMPLETED:    { label: 'Concluída',     color: 'text-success',        bg: 'bg-success/10',        icon: CheckCircle2,  badgeVariant: 'success' },
  CANCELLED:    { label: 'Cancelada',     color: 'text-muted-foreground', bg: 'bg-muted',           icon: AlertTriangle,  badgeVariant: 'secondary' },
};

export default function InspectionsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const router = useRouter();

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useInspections({
    page,
    limit: 10,
    search: search || undefined,
    status: statusFilter || undefined,
  });

  const inspections = data?.data || [];
  const meta = data?.meta;

  const statusOptions = [
    { value: '', label: 'Todas' },
    { value: 'SCHEDULED', label: 'Agendadas' },
    { value: 'IN_PROGRESS', label: 'Em Andamento' },
    { value: 'COMPLETED', label: 'Concluídas' },
    { value: 'CANCELLED', label: 'Canceladas' },
  ];

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar inspeções"
        message={(error as any)?.message || 'Não foi possível carregar as inspeções.'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Inspeções"
        description="Gerencie todas as inspeções sanitárias"
      >
        <Button variant="gradient" onClick={() => router.push('/inspections/new')}>
          <Plus className="h-4 w-4 mr-2" /> Nova Inspeção
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="p-4">
          <FilterBar
            searchPlaceholder="Buscar inspeções..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1); }}
            filters={[
              {
                key: 'status',
                label: 'Status',
                options: statusOptions,
              },
            ]}
            filterValues={{ status: statusFilter }}
            onFilterChange={(key, value) => { if (key === 'status') { setStatusFilter(value); setPage(1); } }}
          />
        </CardContent>
      </Card>

      {/* Loading */}
      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <Skeleton variant="circular" className="w-10 h-10" />
                  <div className="flex-1 space-y-2">
                    <Skeleton variant="text" className="w-1/3" />
                    <Skeleton variant="text" className="w-1/2" />
                  </div>
                  <Skeleton variant="text" className="w-16" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty */}
      {!isLoading && inspections.length === 0 && (
        <EmptyState
          icon={CalendarDays}
          title="Nenhuma inspeção encontrada"
          description={search || statusFilter ? 'Tente alterar os filtros.' : 'Crie sua primeira inspeção sanitária.'}
          action={!search && !statusFilter ? { label: 'Criar Inspeção', onClick: () => router.push('/inspections/new') } : undefined}
        />
      )}

      {/* List */}
      {!isLoading && inspections.length > 0 && (
        <>
          <div className="space-y-3">
            {inspections.map((insp: any, i: number) => {
              const status = STATUS_CONFIG[insp.status] || STATUS_CONFIG.SCHEDULED;
              const StatusIcon = status.icon;
              return (
                <motion.div
                  key={insp.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                >
                  <Card
                    className="hover:shadow-md transition-all cursor-pointer"
                    onClick={() => router.push(`/inspections/${insp.id}`)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl', status.bg)}>
                          <StatusIcon className={cn('h-5 w-5', status.color)} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground truncate">{insp.title}</h3>
                            <Badge variant={status.badgeVariant}>{status.label}</Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-muted-foreground">
                            {insp.client?.name && (
                              <span className="flex items-center gap-1"><Building2 className="h-3 w-3" /> {insp.client.name}</span>
                            )}
                            {insp.inspector?.name && (
                              <span className="flex items-center gap-1"><User className="h-3 w-3" /> {insp.inspector.name}</span>
                            )}
                            {insp.locationAddress && (
                              <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {insp.locationAddress}</span>
                            )}
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          {insp.score !== null && insp.score !== undefined ? (
                            <span className={cn(
                              'text-lg font-bold',
                              insp.score >= 80 ? 'text-success' : insp.score >= 60 ? 'text-warning' : 'text-destructive',
                            )}>
                              {Math.round(insp.score)}%
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {insp.scheduledAt
                                ? new Date(insp.scheduledAt).toLocaleDateString('pt-BR')
                                : '—'}
                            </span>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Página {meta.page} de {meta.totalPages} · {meta.total} inspeções
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próximo
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
