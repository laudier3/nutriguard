'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Users, MoreVertical, Pencil, Power, PowerOff,
  Loader2, AlertCircle, RefreshCw, UserPlus, Shield, Mail,
  MailPlus, KeyRound, Lock, Unlock, TriangleAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn, getInitials } from '@/lib/utils';
import { paymentsApi, usersApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';
import { toast } from 'sonner';

// Resumo de assentos (GET /payments/seats) — usado só para o aviso de cobrança extra
interface SeatSummary {
  included: number | null;
  activeUsers: number;
  extraUsers: number;
  billedSeats: number;
  pendingSeats: number;
  hasActiveSubscription: boolean;
  pricing: {
    monthlyUnit: number;
    yearlyUnit: number;
  };
}

interface Member {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  phone?: string | null;
  emailVerified?: boolean;
  lastLoginAt?: string | null;
  accessPermissions?: { allow: string[]; deny: string[] } | null;
  invitedById?: string | null;
}

const COMPANY_ROLES = [
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'CONSULTANT', label: 'Consultor' },
  { value: 'EMPLOYEE', label: 'Funcionário' },
];

const roleLabels: Record<string, { label: string; color: string }> = {
  ADMIN: { label: 'Administrador', color: 'bg-violet-500/10 text-violet-500' },
  CONSULTANT: { label: 'Consultor', color: 'bg-blue-500/10 text-blue-500' },
  EMPLOYEE: { label: 'Funcionário', color: 'bg-emerald-500/10 text-emerald-500' },
  SUPERVISOR: { label: 'Supervisor', color: 'bg-amber-500/10 text-amber-500' },
};

// Mesmo vocabulário do backend (users.service MANAGED_RESOURCES) — permissões
// por usuário sobrescrevem o perfil apenas para recursos conhecidos.
const MANAGED_RESOURCES: { value: string; label: string }[] = [
  { value: 'clients', label: 'Clientes' },
  { value: 'patients', label: 'Pacientes' },
  { value: 'checklists', label: 'Checklists' },
  { value: 'inspections', label: 'Inspeções' },
  { value: 'events', label: 'Eventos' },
  { value: 'reports', label: 'Relatórios' },
  { value: 'documents', label: 'Documentos' },
  { value: 'recipes', label: 'Receitas' },
  { value: 'labeling', label: 'Rotulagem' },
  { value: 'suppliers', label: 'Fornecedores' },
  { value: 'inventory', label: 'Estoque' },
  { value: 'financial', label: 'Financeiro' },
  { value: 'crm', label: 'CRM' },
  { value: 'contracts', label: 'Contratos' },
  { value: 'training', label: 'Treinamentos' },
  { value: 'sheets', label: 'Planilhas' },
];

type PermState = Record<string, 'inherit' | 'allow' | 'deny'>;

const permsToApi = (perms: PermState) => {
  const allow: string[] = [];
  const deny: string[] = [];
  for (const [resource, value] of Object.entries(perms)) {
    if (value === 'allow') allow.push(resource);
    if (value === 'deny') deny.push(resource);
  }
  return { allow, deny };
};

const permsFromApi = (accessPermissions?: { allow: string[]; deny: string[] } | null): PermState => {
  const out: PermState = {};
  for (const r of (accessPermissions?.allow ?? [])) out[r] = 'allow';
  for (const r of (accessPermissions?.deny ?? [])) out[r] = 'deny';
  return out;
};

/** Editor tri-estado de permissões por usuário (least privilege). */
function PermissionEditor({
  value,
  onChange,
}: {
  value: PermState;
  onChange: (v: PermState) => void;
}) {
  return (
    <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
      <p className="text-xs text-muted-foreground">
        Sobrescreve o acesso do perfil. Padrão = segue o perfil escolhido.
      </p>
      {MANAGED_RESOURCES.map((resource) => (
        <div key={resource.value} className="flex items-center justify-between gap-3 py-1">
          <span className="text-sm text-foreground">{resource.label}</span>
          <Select
            value={value[resource.value] ?? 'inherit'}
            onValueChange={(v) =>
              onChange({ ...value, [resource.value]: v as PermState[string] })
            }
          >
            <SelectTrigger className="h-7 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="inherit">Padrão</SelectItem>
              <SelectItem value="allow">
                <span className="inline-flex items-center gap-1">
                  <Unlock className="h-3 w-3 text-success" /> Permitir
                </span>
              </SelectItem>
              <SelectItem value="deny">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3 text-destructive" /> Bloquear
                </span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      ))}
    </div>
  );
}

const inviteEmailSchema = z.object({
  email: z.string().email('Email inválido'),
  role: z.enum(['ADMIN', 'SUPERVISOR', 'CONSULTANT', 'EMPLOYEE'], {
    errorMap: () => ({ message: 'Selecione um perfil' }),
  }),
});

type InviteEmailForm = z.infer<typeof inviteEmailSchema>;

const inviteCreateSchema = z.object({
  name: z.string().min(2, 'O nome deve ter pelo menos 2 caracteres'),
  email: z.string().email('Email inválido'),
  password: z
    .string()
    .min(8, 'A senha deve ter pelo menos 8 caracteres')
    .regex(/[A-Z]/, 'A senha deve conter uma letra maiúscula')
    .regex(/[0-9]/, 'A senha deve conter um número'),
  role: z.enum(['ADMIN', 'SUPERVISOR', 'CONSULTANT', 'EMPLOYEE'], {
    errorMap: () => ({ message: 'Selecione um perfil' }),
  }),
  phone: z.string().optional(),
});

type InviteCreateForm = z.infer<typeof inviteCreateSchema>;

const editSchema = z.object({
  name: z.string().min(2, 'O nome deve ter pelo menos 2 caracteres'),
  role: z.enum(['ADMIN', 'SUPERVISOR', 'CONSULTANT', 'EMPLOYEE'], {
    errorMap: () => ({ message: 'Selecione um perfil' }),
  }),
  phone: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'PENDING_VERIFICATION']),
});

type EditForm = z.infer<typeof editSchema>;

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive mt-1">{message}</p>;
}

export default function TeamSettingsPage() {
  const { user: me } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  // 'email' = convite por email (senha definida pelo convidado); 'password' = senha inicial
  const [inviteMode, setInviteMode] = useState<'email' | 'password'>('email');
  const [invitePerms, setInvitePerms] = useState<PermState>({});
  const [editing, setEditing] = useState<Member | null>(null);
  const [editPerms, setEditPerms] = useState<PermState>({});
  const [toggling, setToggling] = useState<Member | null>(null);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [seatSummary, setSeatSummary] = useState<SeatSummary | null>(null);

  const fetchSeatSummary = useCallback(async () => {
    try {
      const { data } = await paymentsApi.getSeats();
      setSeatSummary(data);
    } catch {
      // Falha ao carregar assentos não deve impedir o convite — só esconde o aviso
      setSeatSummary(null);
    }
  }, []);

  useEffect(() => {
    fetchSeatSummary();
  }, [fetchSeatSummary]);

  const fetchMembers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { data } = await usersApi.getAll();
      setMembers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Erro ao carregar membros da equipe');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const inviteEmailForm = useForm<InviteEmailForm>({
    resolver: zodResolver(inviteEmailSchema),
    defaultValues: { email: '', role: 'EMPLOYEE' },
  });

  const inviteCreateForm = useForm<InviteCreateForm>({
    resolver: zodResolver(inviteCreateSchema),
    defaultValues: { name: '', email: '', password: '', role: 'EMPLOYEE', phone: '' },
  });

  const editForm = useForm<EditForm>({ resolver: zodResolver(editSchema) });

  const openInvite = () => {
    inviteEmailForm.reset();
    inviteCreateForm.reset();
    setInvitePerms({});
    setInviteMode('email');
    setInviteOpen(true);
  };

  const handleInviteByEmail = async (values: InviteEmailForm) => {
    try {
      await usersApi.invite({
        email: values.email,
        role: values.role,
        permissions: permsToApi(invitePerms),
      });
      toast.success(`Convite enviado para ${values.email}! O membro define a própria senha pelo link.`);
      setInviteOpen(false);
      fetchMembers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar convite');
    }
  };

  const handleInviteWithPassword = async (values: InviteCreateForm) => {
    try {
      await usersApi.create({
        ...values,
        permissions: permsToApi(invitePerms),
      });
      toast.success(`${values.name} já pode acessar a empresa.`);
      setInviteOpen(false);
      fetchMembers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao criar membro');
    }
  };

  const openEdit = (member: Member) => {
    editForm.reset({
      name: member.name,
      role: member.role as EditForm['role'],
      phone: member.phone ?? '',
      status: member.status as EditForm['status'],
    });
    setEditPerms(permsFromApi(member.accessPermissions));
    setEditing(member);
  };

  const handleEdit = async (values: EditForm) => {
    if (!editing) return;
    try {
      const res = await usersApi.update(editing.id, {
        ...values,
        permissions: permsToApi(editPerms),
      });
      const wasDeactivated = editing.status !== 'INACTIVE' && values.status === 'INACTIVE';
      const seatSync = res?.data?.seatSync;
      if (wasDeactivated && seatSync) {
        toast.success(
          seatSync.prorated
            ? 'Membro desativado. Assento estornado da fatura (crédito proporcional).'
            : 'Membro desativado. A cobrança do assento permanece válida na fatura atual e sai a partir da próxima.',
          { duration: 7000 },
        );
      } else {
        toast.success('Membro atualizado com sucesso!');
      }
      setEditing(null);
      fetchMembers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar membro');
    }
  };

  const handleToggleStatus = async () => {
    if (!toggling) return;
    setToggleLoading(true);
    const newStatus = toggling.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    try {
      const res = await usersApi.update(toggling.id, { status: newStatus });
      if (newStatus === 'ACTIVE') {
        toast.success('Membro ativado!');
      } else {
        const seatSync = res?.data?.seatSync;
        toast.success(
          seatSync
            ? seatSync.prorated
              ? 'Membro desativado. Assento estornado da fatura (crédito proporcional).'
              : 'Membro desativado. A cobrança do assento permanece válida na fatura atual e sai a partir da próxima.'
            : 'Membro desativado.',
          { duration: 7000 },
        );
      }
      setToggling(null);
      fetchMembers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao alterar status');
    } finally {
      setToggleLoading(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'PENDING_VERIFICATION') {
      return { label: 'Convite pendente', className: 'bg-amber-500/10 text-amber-500' };
    }
    return status === 'ACTIVE'
      ? { label: 'Ativo', className: 'bg-emerald-500/10 text-emerald-500' }
      : { label: 'Inativo', className: 'bg-slate-500/10 text-slate-500' };
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-foreground">Equipe</h2>
          <p className="text-muted-foreground mt-1">Gerencie os membros da sua empresa</p>
        </div>
        <Button variant="gradient" size="sm" onClick={openInvite}>
          <UserPlus className="h-4 w-4 mr-2" /> Convidar Membro
        </Button>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
            <Button variant="outline" size="sm" onClick={fetchMembers}>
              <RefreshCw className="h-4 w-4 mr-2" /> Tentar novamente
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !error && (
        <Card>
          <CardHeader>
            <CardTitle>Membros ({members.length})</CardTitle>
            <CardDescription>Usuários com acesso à sua empresa</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {members.length === 0 && (
              <div className="flex flex-col items-center text-center py-10 gap-3">
                <Users className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">
                  Nenhum membro além de você. Convide sua equipe para começar.
                </p>
              </div>
            )}
            {members.map((member) => {
              const isMe = member.id === me?.id;
              const badge = statusBadge(member.status);
              return (
                <div
                  key={member.id}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg gradient-brand text-white text-sm font-bold flex-shrink-0">
                      {getInitials(member.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-foreground truncate">
                          {member.name}
                          {isMe && <span className="text-xs text-muted-foreground ml-1">(você)</span>}
                        </p>
                        <span className={cn('text-xs px-1.5 py-0.5 rounded-full font-medium flex-shrink-0', roleLabels[member.role]?.color)}>
                          {roleLabels[member.role]?.label || member.role}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate flex items-center gap-1">
                        <Mail className="h-3 w-3 flex-shrink-0" /> {member.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={cn(
                      'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                      badge.className,
                    )}>
                      {badge.label}
                    </span>
                    {isMe ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEdit(member)}>
                            <Pencil className="h-4 w-4 mr-2" /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setToggling(member)}
                            className={member.status === 'INACTIVE' ? 'text-success' : 'text-destructive'}
                          >
                            {member.status === 'INACTIVE' ? (
                              <><Power className="h-4 w-4 mr-2" /> Ativar</>
                            ) : (
                              <><PowerOff className="h-4 w-4 mr-2" /> Desativar</>
                            )}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Dialog de convite */}
      <Dialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (open) fetchSeatSummary();
        }}
      >
        <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" /> Convidar Membro
            </DialogTitle>
            <DialogDescription>
              {inviteMode === 'email'
                ? 'O membro recebe um link por email e define a própria senha (recomendado).'
                : 'Crie o acesso imediato definindo a senha inicial.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={inviteMode === 'email' ? 'gradient' : 'outline'}
              size="sm"
              onClick={() => setInviteMode('email')}
            >
              <MailPlus className="h-4 w-4 mr-2" /> Enviar por email
            </Button>
            <Button
              type="button"
              variant={inviteMode === 'password' ? 'gradient' : 'outline'}
              size="sm"
              onClick={() => setInviteMode('password')}
            >
              <KeyRound className="h-4 w-4 mr-2" /> Senha inicial
            </Button>
          </div>

          {/* Aviso de cobrança extra: plano sem assentos disponíveis */}
          {seatSummary?.hasActiveSubscription &&
            typeof seatSummary.included === 'number' &&
            seatSummary.included >= 0 &&
            seatSummary.activeUsers >= seatSummary.included && (
              <div
                role="alert"
                className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300 flex items-start gap-2"
              >
                <TriangleAlert className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  Seu plano inclui <strong>{seatSummary.included}</strong> usuário(s) e todos os
                  assentos estão em uso. Este novo membro será cobrado como{' '}
                  <strong>
                    assento extra de{' '}
                    {seatSummary.pricing.monthlyUnit.toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}
                    /mês por usuário
                  </strong>{' '}
                  (
                  {seatSummary.pricing.yearlyUnit.toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                  })}
                  /ano no ciclo anual), lançado na próxima fatura.
                </span>
              </div>
            )}

          {inviteMode === 'email' ? (
            <form onSubmit={inviteEmailForm.handleSubmit(handleInviteByEmail)} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="inv-email">Email</Label>
                <Input id="inv-email" type="email" placeholder="email@empresa.com" {...inviteEmailForm.register('email')} />
                <FieldError message={inviteEmailForm.formState.errors.email?.message} />
              </div>
              <div className="space-y-1">
                <Label>Perfil</Label>
                <Select
                  value={inviteEmailForm.watch('role')}
                  onValueChange={(v) => inviteEmailForm.setValue('role', v as InviteEmailForm['role'], { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {COMPANY_ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError message={inviteEmailForm.formState.errors.role?.message} />
              </div>
              <div className="space-y-1 rounded-lg border p-3">
                <Label className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" /> Permissões (opcional)
                </Label>
                <PermissionEditor value={invitePerms} onChange={setInvitePerms} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="gradient" loading={inviteEmailForm.formState.isSubmitting}>
                  Enviar convite
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <form onSubmit={inviteCreateForm.handleSubmit(handleInviteWithPassword)} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="inv-name">Nome</Label>
                <Input id="inv-name" placeholder="Nome completo" {...inviteCreateForm.register('name')} />
                <FieldError message={inviteCreateForm.formState.errors.name?.message} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-email">Email</Label>
                <Input id="inv-email" type="email" placeholder="email@empresa.com" {...inviteCreateForm.register('email')} />
                <FieldError message={inviteCreateForm.formState.errors.email?.message} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-password">Senha inicial</Label>
                <Input id="inv-password" type="password" placeholder="••••••••" {...inviteCreateForm.register('password')} />
                <FieldError message={inviteCreateForm.formState.errors.password?.message} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Perfil</Label>
                  <Select
                    value={inviteCreateForm.watch('role')}
                    onValueChange={(v) => inviteCreateForm.setValue('role', v as InviteCreateForm['role'], { shouldValidate: true })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {COMPANY_ROLES.map((r) => (
                        <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={inviteCreateForm.formState.errors.role?.message} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-phone">Telefone (opcional)</Label>
                  <Input id="inv-phone" placeholder="(11) 99999-9999" {...inviteCreateForm.register('phone')} />
                </div>
              </div>
              <div className="space-y-1 rounded-lg border p-3">
                <Label className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" /> Permissões (opcional)
                </Label>
                <PermissionEditor value={invitePerms} onChange={setInvitePerms} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="gradient" loading={inviteCreateForm.formState.isSubmitting}>
                  Criar acesso
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog de edição */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" /> Editar Membro
            </DialogTitle>
            <DialogDescription>
              Atualize as informações de acesso de {editing?.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={editForm.handleSubmit(handleEdit)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="edit-name">Nome</Label>
              <Input id="edit-name" {...editForm.register('name')} />
              <FieldError message={editForm.formState.errors.name?.message} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-phone">Telefone (opcional)</Label>
              <Input id="edit-phone" placeholder="(11) 99999-9999" {...editForm.register('phone')} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Perfil</Label>
                <Select
                  value={editForm.watch('role')}
                  onValueChange={(v) => editForm.setValue('role', v as EditForm['role'], { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {COMPANY_ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError message={editForm.formState.errors.role?.message} />
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <Select
                  value={editForm.watch('status')}
                  onValueChange={(v) => editForm.setValue('status', v as EditForm['status'], { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Ativo</SelectItem>
                    <SelectItem value="INACTIVE">Inativo</SelectItem>
                    <SelectItem value="PENDING_VERIFICATION">Convite pendente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1 rounded-lg border p-3">
              <Label className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-muted-foreground" /> Permissões por recurso
              </Label>
              <PermissionEditor value={editPerms} onChange={setEditPerms} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="gradient" loading={editForm.formState.isSubmitting}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de ativar/desativar */}
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(open) => !open && setToggling(null)}
        title={
          toggling?.status === 'INACTIVE'
            ? `Ativar ${toggling?.name}?`
            : `Desativar ${toggling?.name}?`
        }
        description={
          toggling?.status === 'INACTIVE'
            ? 'O membro voltará a acessar a plataforma normalmente.'
            : 'O membro não conseguirá mais acessar a plataforma até ser reativado.'
        }
        confirmLabel={toggling?.status === 'INACTIVE' ? 'Ativar' : 'Desativar'}
        variant={toggling?.status === 'INACTIVE' ? 'default' : 'warning'}
        onConfirm={handleToggleStatus}
        loading={toggleLoading}
      />
    </motion.div>
  );
}
