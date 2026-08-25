'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Tag, Percent, Plus, Pencil, Trash2, Loader2, AlertCircle, RefreshCw, Power, PowerOff } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { adminApi, subscriptionsApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

// ---------------------------------------------------------------------------
// Form schema
// ---------------------------------------------------------------------------

const couponSchema = z
  .object({
    code: z
      .string()
      .min(3, 'Mínimo 3 caracteres')
      .max(30, 'Máximo 30 caracteres')
      .regex(/^[A-Z0-9-]+$/, 'Somente letras maiúsculas, números e hífen'),
    type: z.enum(['PERCENTAGE', 'FIXED']),
    value: z.coerce
      .number({ invalid_type_error: 'Informe um valor' })
      .min(0.01, 'Valor deve ser maior que zero'),
    maxUses: z.string().optional(),
    minPlanId: z.string().nullable().optional(),
    validFrom: z.string().optional(),
    validUntil: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'PERCENTAGE' && data.value > 100) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Cupom percentual não pode exceder 100%', path: ['value'] });
    }
    if (data.validFrom && data.validUntil && new Date(data.validFrom) >= new Date(data.validUntil)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A validade deve ser posterior ao início', path: ['validUntil'] });
    }
  });

type CouponForm = z.infer<typeof couponSchema>;

const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const planNameById = (id?: string | null) => plans.find((p) => p.id === id)?.name;

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data }, plansRes] = await Promise.all([
        adminApi.getCoupons({ limit: 100 }),
        subscriptionsApi.getPlans(),
      ]);
      setCoupons(data.data);
      setPlans(plansRes.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const toggleActive = async (coupon: any) => {
    try {
      await adminApi.updateCoupon(coupon.id, { isActive: !coupon.isActive });
      toast.success(coupon.isActive ? 'Cupom desativado.' : 'Cupom ativado!');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao alterar status');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await adminApi.deleteCoupon(deleting.id);
      toast.success('Cupom excluído com sucesso!');
      setDeleting(null);
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao excluir cupom');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Cupons</h2>
          <p className="text-muted-foreground mt-1">Gerenciar cupons de desconto</p>
        </div>
        <Button size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />Novo Cupom
        </Button>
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

      {!loading && !error && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border">
                <th className="text-left p-4 font-medium text-muted-foreground">Código</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Desconto</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Uso</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Vigência</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
              </tr></thead>
              <tbody>
                {coupons.length === 0 ? (
                  <tr><td colSpan={6} className="p-8 text-center text-sm text-muted-foreground">Nenhum cupom cadastrado.</td></tr>
                ) : coupons.map((coupon: any) => (
                  <tr key={coupon.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    <td className="p-4"><span className="font-mono font-medium bg-muted px-2 py-1 rounded text-xs">{coupon.code}</span></td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5">
                        {coupon.type === 'PERCENTAGE' ? <Percent className="h-4 w-4 text-muted-foreground" /> : <Tag className="h-4 w-4 text-muted-foreground" />}
                        <span>{coupon.type === 'PERCENTAGE' ? `${coupon.value}%` : formatCurrency(coupon.value)}</span>
                        {coupon.minPlanId && <span className="text-xs text-muted-foreground">· plano {planNameById(coupon.minPlanId) ?? '—'}+</span>}
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground">{coupon.currentUses} / {coupon.maxUses ?? '∞'}</td>
                    <td className="p-4 text-muted-foreground text-xs">
                      {coupon.validFrom || coupon.validUntil
                        ? `${coupon.validFrom ? formatDate(coupon.validFrom) : '—'} até ${coupon.validUntil ? formatDate(coupon.validUntil) : '—'}`
                        : '—'}
                    </td>
                    <td className="p-4">
                      <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                        coupon.isActive ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-500/10 text-slate-500')}>
                        {coupon.isActive ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => { setEditing(coupon); setDialogOpen(true); }}>
                          <Pencil className="h-3.5 w-3.5 mr-1" />Editar
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => toggleActive(coupon)}>
                          {coupon.isActive ? <><PowerOff className="h-3.5 w-3.5 mr-1" />Desativar</> : <><Power className="h-3.5 w-3.5 mr-1" />Ativar</>}
                        </Button>
                        {coupon.currentUses === 0 && (
                          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleting(coupon)}>
                            <Trash2 className="h-3.5 w-3.5 mr-1" />Excluir
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / edit dialog */}
      <CouponDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        coupon={editing}
        plans={plans}
        onSaved={() => { setDialogOpen(false); fetchData(); }}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Excluir cupom ${deleting?.code}?`}
        description="Esta ação não pode ser desfeita. Cupons já utilizados não podem ser excluídos — neste caso, desative o cupom."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleDelete}
        loading={deleteLoading}
      />
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Create / edit dialog
// ---------------------------------------------------------------------------

function CouponDialog({
  open,
  onOpenChange,
  coupon,
  plans,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coupon: any | null;
  plans: any[];
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    formState: { errors },
  } = useForm<CouponForm>({
    resolver: zodResolver(couponSchema),
    defaultValues: { type: 'PERCENTAGE', value: undefined as any },
  });

  const type = watch('type');

  useEffect(() => {
    if (open) {
      reset({
        code: coupon?.code ?? '',
        type: coupon?.type ?? 'PERCENTAGE',
        value: coupon?.value ?? (undefined as any),
        maxUses: coupon?.maxUses ? String(coupon.maxUses) : '',
        minPlanId: coupon?.minPlanId ?? null,
        validFrom: toLocalInput(coupon?.validFrom),
        validUntil: toLocalInput(coupon?.validUntil),
      });
    }
  }, [open, coupon, reset]);

  const onSubmit = async (data: CouponForm) => {
    setSaving(true);
    try {
      const payload: any = {
        code: data.code.toUpperCase(),
        type: data.type,
        value: data.value,
        maxUses: data.maxUses ? parseInt(data.maxUses) : null,
        minPlanId: data.minPlanId || null,
        validFrom: data.validFrom ? new Date(data.validFrom).toISOString() : '',
        validUntil: data.validUntil ? new Date(data.validUntil).toISOString() : '',
      };
      if (coupon) {
        await adminApi.updateCoupon(coupon.id, payload);
        toast.success('Cupom atualizado com sucesso!');
      } else {
        await adminApi.createCoupon(payload);
        toast.success('Cupom criado com sucesso!');
      }
      onSaved();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao salvar cupom');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Tag className="h-5 w-5 text-primary" /> {coupon ? 'Editar Cupom' : 'Novo Cupom'}</DialogTitle>
          <DialogDescription>Configure o desconto e as regras de uso do cupom.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-1">
              <Input
                label="Código *"
                placeholder="WELCOME10"
                className="uppercase"
                error={errors.code?.message}
                {...register('code', { setValueAs: (v) => v.toUpperCase() })}
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-sm font-medium text-foreground">Tipo de desconto *</label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PERCENTAGE">Porcentagem (%)</SelectItem>
                      <SelectItem value="FIXED">Valor fixo (R$)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={type === 'PERCENTAGE' ? 'Valor (%)*' : 'Valor (R$)*'}
              type="number"
              step="0.01"
              min="0.01"
              placeholder={type === 'PERCENTAGE' ? '10' : '50'}
              error={errors.value?.message}
              {...register('value')}
            />
            <Input
              label="Limite de usos (opcional)"
              type="number"
              min="1"
              placeholder="Vazio = ilimitado"
              error={errors.maxUses?.message}
              {...register('maxUses')}
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground">Plano mínimo (opcional)</label>
            <Controller
              control={control}
              name="minPlanId"
              render={({ field }) => (
                <Select value={field.value || 'none'} onValueChange={(v) => field.onChange(v === 'none' ? null : v)}>
                  <SelectTrigger className="mt-1.5"><SelectValue placeholder="Qualquer plano" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Qualquer plano</SelectItem>
                    {plans.map((plan: any) => (
                      <SelectItem key={plan.id} value={plan.id}>{plan.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Válido a partir de" type="datetime-local" error={errors.validFrom?.message} {...register('validFrom')} />
            <Input label="Válido até" type="datetime-local" error={errors.validUntil?.message} {...register('validUntil')} />
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" variant="gradient" loading={saving}>{coupon ? 'Salvar alterações' : 'Criar cupom'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
