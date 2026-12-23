'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, MoreVertical, Users, Phone, Mail,
  MapPin, Building2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useClients } from '@/hooks/use-clients';
import { cn, formatCnpj, formatCpf, getInitials } from '@/lib/utils';

const segmentLabels: Record<string, string> = {
  RESTAURANT: 'Restaurante',
  BAKERY: 'Padaria',
  BUTCHERY: 'Açougue',
  SUPERMARKET: 'Supermercado',
  SNACK_BAR: 'Lanchonete',
  FOOD_INDUSTRY: 'Indústria Alimentícia',
  CATERING: 'Buffet',
  HOTEL: 'Hotel',
  HOSPITAL: 'Hospital',
  SCHOOL: 'Escola',
  FOOD_TRUCK: 'Food Truck',
  OTHER: 'Outro',
};

const segmentOptions = [
  { value: '', label: 'Todos' },
  ...Object.entries(segmentLabels).map(([value, label]) => ({ value, label })),
];

export default function ClientsPage() {
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('');
  const router = useRouter();

  const {
    data: clientsData,
    isLoading,
    error,
    refetch,
  } = useClients({
    search: search || undefined,
    segment: segmentFilter || undefined,
  });

  // Offline: após a fila sincronizar (ex.: cliente criado sem conexão),
  // recarrega a lista para o novo cliente aparecer.
  useEffect(() => {
    const onSynced = () => refetch();
    window.addEventListener('ng:offline-synced', onSynced);
    return () => window.removeEventListener('ng:offline-synced', onSynced);
  }, [refetch]);

  const clients = clientsData?.data || clientsData || [];

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar clientes"
        message={(error as any)?.message || 'Não foi possível carregar a lista de clientes.'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Clientes"
        description="Gerencie todos os clientes da sua carteira"
      >
        <Button variant="gradient" onClick={() => router.push('/clients/new')}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Cliente
        </Button>
      </PageHeader>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <FilterBar
            searchPlaceholder="Buscar por nome, CNPJ, email..."
            searchValue={search}
            onSearchChange={setSearch}
            filters={[
              {
                key: 'segment',
                label: 'Segmento',
                options: segmentOptions,
              },
            ]}
            filterValues={{ segment: segmentFilter }}
            onFilterChange={(key, value) => { if (key === 'segment') setSegmentFilter(value); }}
          />
        </CardContent>
      </Card>

      {/* Loading */}
      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <Skeleton variant="circular" className="w-12 h-12" />
                  <div className="flex-1 space-y-2">
                    <Skeleton variant="text" className="w-1/4" />
                    <Skeleton variant="text" className="w-1/3" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty */}
      {!isLoading && clients.length === 0 && (
        <EmptyState
          icon={Users}
          title="Nenhum cliente encontrado"
          description={search || segmentFilter ? 'Tente alterar os filtros de busca.' : 'Comece cadastrando seu primeiro cliente.'}
          action={!search && !segmentFilter ? { label: 'Novo Cliente', onClick: () => router.push('/clients/new') } : undefined}
        />
      )}

      {/* Clients list */}
      {!isLoading && clients.length > 0 && (
        <div className="space-y-3">
          {clients.map((client: any, index: number) => (
            <motion.div
              key={client.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card
                className="hover:shadow-md transition-all duration-200 cursor-pointer"
                onClick={() => router.push(`/clients/${client.id}`)}
              >
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    {/* Avatar */}
                    <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand text-white font-bold text-lg flex-shrink-0">
                      {getInitials(client.name || client.companyName || '?')}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-foreground truncate">
                          {client.name || client.companyName}
                        </h3>
                        <Badge variant={String(client.status || '').toLowerCase() === 'active' ? 'success' : 'secondary'}>
                          {String(client.status || '').toLowerCase() === 'active' ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-muted-foreground">
                        {client.segment && (
                          <span className="flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5" />
                            {segmentLabels[client.segment] || client.segment}
                          </span>
                        )}
                        {client.document && (
                          <span>
                            {client.type === 'PJ' || client.document.length > 11
                              ? formatCnpj(client.document)
                              : formatCpf(client.document)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Contact */}
                    <div className="hidden md:flex items-center gap-4 text-sm text-muted-foreground">
                      {client.phone && (
                        <div className="flex items-center gap-1">
                          <Phone className="h-4 w-4" />
                          <span>{client.phone}</span>
                        </div>
                      )}
                      {client.email && (
                        <div className="flex items-center gap-1">
                          <Mail className="h-4 w-4" />
                          <span className="truncate max-w-[200px]">{client.email}</span>
                        </div>
                      )}
                      {(client.city || client.state) && (
                        <div className="flex items-center gap-1">
                          <MapPin className="h-4 w-4" />
                          <span>
                            {[client.city, client.state].filter(Boolean).join('/')}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Last inspection */}
                    <div className="hidden lg:block text-right">
                      <p className="text-xs text-muted-foreground">Última inspeção</p>
                      <p className="text-sm font-medium text-foreground">
                        {client.lastInspection
                          ? new Date(client.lastInspection).toLocaleDateString('pt-BR')
                          : '—'}
                      </p>
                    </div>

                    {/* Actions */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="flex-shrink-0">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Ações</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => router.push(`/clients/${client.id}`)}>
                          Ver detalhes
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push(`/clients/${client.id}/edit`)}>
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => router.push(`/inspections/new?clientId=${client.id}`)}>
                          Nova inspeção
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
