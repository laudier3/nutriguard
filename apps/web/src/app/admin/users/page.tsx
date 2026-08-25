'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Users, Loader2, AlertCircle, RefreshCw, Search, UserX, Power, PowerOff, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { adminApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';
import { cn, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin', ADMIN: 'Administrador', SUPERVISOR: 'Supervisor',
  CONSULTANT: 'Consultor', EMPLOYEE: 'Funcionário', CLIENT: 'Cliente',
};

const ROLE_OPTIONS = [
  { value: '', label: 'Todos os perfis' },
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'CONSULTANT', label: 'Consultor' },
  { value: 'EMPLOYEE', label: 'Funcionário' },
  { value: 'CLIENT', label: 'Cliente' },
];

const PLAN_FILTERS = [
  { value: '', label: 'Todos' },
  { value: 'true', label: 'Com plano' },
  { value: 'false', label: 'Sem plano' },
];

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativo', INACTIVE: 'Inativo', SUSPENDED: 'Suspenso', PENDING_VERIFICATION: 'Pendente',
};

function statusBadge(status: string) {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-500', INACTIVE: 'bg-slate-500/10 text-slate-500',
    SUSPENDED: 'bg-red-500/10 text-red-500', PENDING_VERIFICATION: 'bg-amber-500/10 text-amber-500',
  };
  return cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', colors[status] || 'bg-muted text-muted-foreground');
}

export default function AdminUsersPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [hasPlanFilter, setHasPlanFilter] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<{ type: 'activate' | 'deactivate' | 'delete'; user: any } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const { user: me } = useAuth();

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getUsers({
        page,
        limit: 10,
        search: search || undefined,
        role: roleFilter || undefined,
        hasPlan: hasPlanFilter || undefined,
      });
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, hasPlanFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleAction = async () => {
    if (!action) return;
    setActionLoading(true);
    try {
      if (action.type === 'activate') {
        await adminApi.updateUser(action.user.id, { status: 'ACTIVE' });
        toast.success('Usuário ativado!');
      } else if (action.type === 'deactivate') {
        await adminApi.updateUser(action.user.id, { status: 'INACTIVE' });
        toast.success('Usuário desativado.');
      } else {
        await adminApi.deleteUser(action.user.id);
        toast.success('Usuário excluído com sucesso!');
      }
      setAction(null);
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao executar ação');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Usuários</h2>
        <p className="text-muted-foreground mt-1">Gerenciar todos os usuários da plataforma</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por nome ou email..." className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <Select value={roleFilter} onValueChange={(v) => { setRoleFilter(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            {ROLE_OPTIONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={hasPlanFilter} onValueChange={(v) => { setHasPlanFilter(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Planos" /></SelectTrigger>
          <SelectContent>
            {PLAN_FILTERS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading && <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}
      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div><p className="text-sm font-medium text-destructive">Erro ao carregar</p><p className="text-sm text-muted-foreground">{error}</p></div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && data && (
        <>
          {data.data.length === 0 ? (
            <Card><CardContent className="p-12 flex flex-col items-center text-center">
              <UserX className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium">Nenhum usuário encontrado</p>
              <p className="text-sm text-muted-foreground mt-1">{search || roleFilter || hasPlanFilter ? 'Tente alterar os filtros da busca.' : 'Nenhum usuário cadastrado.'}</p>
            </CardContent></Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border">
                    <th className="text-left p-4 font-medium text-muted-foreground">Usuário</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Email</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Perfil</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Plano</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Criado em</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
                  </tr></thead>
                  <tbody>
                    {data.data.map((user: any) => (
                      <tr key={user.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium">{user.name}</td>
                        <td className="p-4 text-muted-foreground">{user.email}</td>
                        <td className="p-4 text-xs text-muted-foreground">{ROLE_LABELS[user.role] || user.role}</td>
                        <td className="p-4 text-muted-foreground">{user.planName ?? 'Sem plano'}</td>
                        <td className="p-4"><span className={statusBadge(user.status)}>{STATUS_LABELS[user.status] || user.status}</span></td>
                        <td className="p-4 text-muted-foreground">{formatDate(user.createdAt)}</td>
                        <td className="p-4">
                          {user.role === 'SUPER_ADMIN' || user.id === me?.id ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : (
                            <div className="flex gap-2">
                              {user.status === 'ACTIVE' ? (
                                <Button variant="outline" size="sm" onClick={() => setAction({ type: 'deactivate', user })}>
                                  <PowerOff className="h-3.5 w-3.5 mr-1" />Desativar
                                </Button>
                              ) : (
                                <Button variant="outline" size="sm" className="text-emerald-500 hover:text-emerald-500" onClick={() => setAction({ type: 'activate', user })}>
                                  <Power className="h-3.5 w-3.5 mr-1" />Ativar
                                </Button>
                              )}
                              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setAction({ type: 'delete', user })}>
                                <Trash2 className="h-3.5 w-3.5 mr-1" />Excluir
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Mostrando {((data.meta.page - 1) * data.meta.limit) + 1} a {Math.min(data.meta.page * data.meta.limit, data.meta.total)} de {data.meta.total}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={!!action && action.type === 'activate'}
        onOpenChange={(open) => !open && setAction(null)}
        title={`Ativar usuário ${action?.user?.name}?`}
        description="O usuário voltará a acessar a plataforma normalmente."
        confirmLabel="Ativar"
        onConfirm={handleAction}
        loading={actionLoading}
      />
      <ConfirmDialog
        open={!!action && action.type === 'deactivate'}
        onOpenChange={(open) => !open && setAction(null)}
        title={`Desativar usuário ${action?.user?.name}?`}
        description="O usuário não conseguirá mais acessar a plataforma até ser reativado."
        confirmLabel="Desativar"
        variant="warning"
        onConfirm={handleAction}
        loading={actionLoading}
      />
      <ConfirmDialog
        open={!!action && action.type === 'delete'}
        onOpenChange={(open) => !open && setAction(null)}
        title={`Excluir usuário ${action?.user?.name}?`}
        description="Todos os dados do usuário serão removidos permanentemente. Se ele for dono de uma empresa, ela também será excluída caso fique sem usuários. Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleAction}
        loading={actionLoading}
      />
    </motion.div>
  );
}
