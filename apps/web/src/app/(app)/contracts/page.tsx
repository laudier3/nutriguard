'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  AlertTriangle, ChevronLeft, ChevronRight, Eye, FileSignature,
  Filter, Loader2, Plus, RefreshCcw, Search, Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { contractsApi, clientsApi } from '@/lib/api-services';
import { toast } from 'sonner';

type ContractStatus = 'DRAFT' | 'SENT' | 'SIGNED' | 'EXPIRED' | 'CANCELLED';

interface Contract {
  id: string;
  title: string;
  number: string | null;
  value: number | null;
  startDate: string;
  endDate: string | null;
  status: ContractStatus;
  autoRenew: boolean;
  client: { id: string; name: string } | null;
}

interface ClientOption {
  id: string;
  name: string;
}

interface Meta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const statusConfig: Record<ContractStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Rascunho', className: 'bg-amber-500/10 text-amber-500' },
  SENT: { label: 'Enviado', className: 'bg-blue-500/10 text-blue-500' },
  SIGNED: { label: 'Assinado', className: 'bg-success/10 text-success' },
  EXPIRED: { label: 'Expirado', className: 'bg-muted text-muted-foreground' },
  CANCELLED: { label: 'Cancelado', className: 'bg-destructive/10 text-destructive' },
};

const statusOptions = Object.entries(statusConfig) as Array<[ContractStatus, { label: string; className: string }]>;

export default function ContractsPage() {
  const router = useRouter();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [clientId, setClientId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchContracts = useCallback(async (page = 1) => {
    setIsLoading(true);
    setError(null);
    try {
      const params: Record<string, unknown> = { page, limit: meta.limit };
      if (appliedSearch) params.search = appliedSearch;
      if (status) params.status = status;
      if (clientId) params.clientId = clientId;
      const res = await contractsApi.getAll(params);
      setContracts(res.data?.data || []);
      setMeta(res.data?.meta || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      setError('Erro ao carregar contratos');
    } finally {
      setIsLoading(false);
    }
  }, [appliedSearch, status, clientId, meta.limit]);

  const fetchClients = useCallback(async () => {
    try {
      const res = await clientsApi.getAll({ limit: 100 });
      setClients(res.data?.data || []);
    } catch {
      // Client filter is optional — keep the dropdown empty on failure
    }
  }, []);

  useEffect(() => {
    fetchContracts(1);
    fetchClients();
  }, [fetchContracts, fetchClients]);

  const applyFilters = () => {
    setAppliedSearch(search.trim());
  };

  const clearFilters = () => {
    setSearch('');
    setAppliedSearch('');
    setStatus('');
    setClientId('');
  };

  const handleDelete = async (contract: Contract) => {
    if (!window.confirm(`Excluir o contrato "${contract.title}"?`)) return;
    setIsDeleting(true);
    try {
      await contractsApi.delete(contract.id);
      toast.success('Contrato excluído');
      fetchContracts(meta.page);
    } catch {
      toast.error('Erro ao excluir contrato');
    } finally {
      setIsDeleting(false);
    }
  };

  const hasFilters = Boolean(appliedSearch || status || clientId);

  if (isLoading && contracts.length === 0) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error && contracts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-muted-foreground">{error}</p>
        <Button variant="gradient" onClick={() => fetchContracts(1)}>
          <RefreshCcw className="h-4 w-4 mr-2" /> Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Contratos</h1>
          <p className="text-muted-foreground mt-1">Gerencie contratos com seus clientes</p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/contracts/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Contrato
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-end gap-3 flex-wrap">
            <div className="flex-1 min-w-[200px] max-w-sm">
              <Input
                placeholder="Buscar por título ou número..."
                icon={<Search className="h-4 w-4" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="flex h-10 w-44 rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Todos</option>
                {statusOptions.map(([value, { label }]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Cliente</label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="flex h-10 w-56 rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Todos</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.name}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={applyFilters}>
                <Filter className="h-4 w-4 mr-2" /> Filtrar
              </Button>
              {(hasFilters) && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Limpar
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {contracts.length === 0 ? (
        <div className="text-center py-16">
          <FileSignature className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">
            {hasFilters ? 'Nenhum contrato encontrado' : 'Nenhum contrato ainda'}
          </h3>
          <p className="text-muted-foreground mb-4">
            {hasFilters
              ? 'Tente ajustar os filtros de busca'
              : 'Crie seu primeiro contrato de prestação de serviços'}
          </p>
          {!hasFilters && (
            <Button variant="gradient" onClick={() => router.push('/contracts/new')}>
              <Plus className="h-4 w-4 mr-2" /> Novo Contrato
            </Button>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase tracking-wide">
                  <th className="px-4 py-3 font-medium">Contrato</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Valor</th>
                  <th className="px-4 py-3 font-medium">Período</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {contracts.map((contract) => (
                  <tr
                    key={contract.id}
                    className="border-b border-border/50 hover:bg-muted/40 transition-colors cursor-pointer"
                    onClick={() => router.push(`/contracts/${contract.id}`)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-500/10 flex-shrink-0">
                          <FileSignature className="h-4 w-4 text-blue-500" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate max-w-[220px]">{contract.title}</p>
                          {contract.number && (
                            <p className="text-xs text-muted-foreground">{contract.number}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{contract.client?.name || '—'}</td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {contract.value != null ? formatCurrency(contract.value) : '—'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {formatDate(contract.startDate)}
                      {contract.endDate && ` → ${formatDate(contract.endDate)}`}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                        statusConfig[contract.status]?.className || 'bg-muted text-muted-foreground',
                      )}>
                        {statusConfig[contract.status]?.label || contract.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => { e.stopPropagation(); router.push(`/contracts/${contract.id}`); }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          disabled={isDeleting}
                          onClick={(e) => { e.stopPropagation(); handleDelete(contract); }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>

          {/* Pagination */}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <p className="text-xs text-muted-foreground">
                {meta.total} contrato(s) · Página {meta.page} de {meta.totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1 || isLoading}
                  onClick={() => fetchContracts(meta.page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" /> Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages || isLoading}
                  onClick={() => fetchContracts(meta.page + 1)}
                >
                  Próxima <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </motion.div>
  );
}
