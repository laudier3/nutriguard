'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Users, MoreVertical, Pencil, Power, PowerOff,
  Loader2, AlertCircle, RefreshCw, UserPlus, Shield, Mail,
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
import { usersApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';
import { toast } from 'sonner';

interface Member {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  phone?: string | null;
  emailVerified?: boolean;
  lastLoginAt?: string | null;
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

const inviteSchema = z.object({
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

type InviteForm = z.infer<typeof inviteSchema>;

const editSchema = z.object({
  name: z.string().min(2, 'O nome deve ter pelo menos 2 caracteres'),
  role: z.enum(['ADMIN', 'SUPERVISOR', 'CONSULTANT', 'EMPLOYEE'], {
    errorMap: () => ({ message: 'Selecione um perfil' }),
  }),
  phone: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']),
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
  const [editing, setEditing] = useState<Member | null>(null);
  const [toggling, setToggling] = useState<Member | null>(null);
  const [toggleLoading, setToggleLoading] = useState(false);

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

  const inviteForm = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { name: '', email: '', password: '', role: 'EMPLOYEE', phone: '' },
  });

  const editForm = useForm<EditForm>({ resolver: zodResolver(editSchema) });

  const handleInvite = async (values: InviteForm) => {
    try {
      await usersApi.create(values);
      toast.success(`Convite enviado! ${values.name} já pode acessar a empresa.`);
      setInviteOpen(false);
      inviteForm.reset();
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
    setEditing(member);
  };

  const handleEdit = async (values: EditForm) => {
    if (!editing) return;
    try {
      await usersApi.update(editing.id, values);
      toast.success('Membro atualizado com sucesso!');
      setEditing(null);
      fetchMembers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar membro');
    }
  };

  const handleToggleStatus = async () => {
    if (!toggling) return;
    setToggleLoading(true);
    const newStatus = toggling.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await usersApi.update(toggling.id, { status: newStatus });
      toast.success(newStatus === 'ACTIVE' ? 'Membro ativado!' : 'Membro desativado.');
      setToggling(null);
      fetchMembers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao alterar status');
    } finally {
      setToggleLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Equipe</h2>
          <p className="text-muted-foreground mt-1">Gerencie os membros da sua empresa</p>
        </div>
        <Button variant="gradient" size="sm" onClick={() => setInviteOpen(true)}>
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
                      member.status === 'ACTIVE'
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : 'bg-slate-500/10 text-slate-500',
                    )}>
                      {member.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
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
                            className={member.status === 'ACTIVE' ? 'text-destructive' : 'text-success'}
                          >
                            {member.status === 'ACTIVE' ? (
                              <><PowerOff className="h-4 w-4 mr-2" /> Desativar</>
                            ) : (
                              <><Power className="h-4 w-4 mr-2" /> Ativar</>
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
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" /> Convidar Membro
            </DialogTitle>
            <DialogDescription>
              O membro receberá acesso imediato com o perfil escolhido.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={inviteForm.handleSubmit(handleInvite)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="inv-name">Nome</Label>
              <Input id="inv-name" placeholder="Nome completo" {...inviteForm.register('name')} />
              <FieldError message={inviteForm.formState.errors.name?.message} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="inv-email">Email</Label>
              <Input id="inv-email" type="email" placeholder="email@empresa.com" {...inviteForm.register('email')} />
              <FieldError message={inviteForm.formState.errors.email?.message} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="inv-password">Senha inicial</Label>
              <Input id="inv-password" type="password" placeholder="••••••••" {...inviteForm.register('password')} />
              <FieldError message={inviteForm.formState.errors.password?.message} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Perfil</Label>
                <Select
                  value={inviteForm.watch('role')}
                  onValueChange={(v) => inviteForm.setValue('role', v as InviteForm['role'], { shouldValidate: true })}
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
                <FieldError message={inviteForm.formState.errors.role?.message} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-phone">Telefone (opcional)</Label>
                <Input id="inv-phone" placeholder="(11) 99999-9999" {...inviteForm.register('phone')} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="gradient" loading={inviteForm.formState.isSubmitting}>
                Convidar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog de edição */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-[425px]">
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
                  </SelectContent>
                </Select>
              </div>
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
          toggling?.status === 'ACTIVE'
            ? `Desativar ${toggling?.name}?`
            : `Ativar ${toggling?.name}?`
        }
        description={
          toggling?.status === 'ACTIVE'
            ? 'O membro não conseguirá mais acessar a plataforma até ser reativado.'
            : 'O membro voltará a acessar a plataforma normalmente.'
        }
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Desativar' : 'Ativar'}
        variant={toggling?.status === 'ACTIVE' ? 'warning' : 'default'}
        onConfirm={handleToggleStatus}
        loading={toggleLoading}
      />
    </motion.div>
  );
}
