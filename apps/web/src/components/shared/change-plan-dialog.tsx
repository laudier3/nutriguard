'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle, ArrowDown, ArrowUp, CheckCircle2, Loader2,
  Sparkles, TrendingDown, TrendingUp, Unlock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { subscriptionsApi } from '@/lib/api-services';
import { formatPlanFeature, getFeatureLabel } from '@/lib/access-control';
import { NON_IMPLEMENTED_FEATURES } from '@/lib/plan-display';
import { cn, formatCurrency } from '@/lib/utils';

interface ChangePlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: any; // plano de destino
  billingCycle: 'MONTHLY' | 'YEARLY';
  onDone: (message: string) => void;
}

interface Preview {
  direction: 'new' | 'upgrade' | 'downgrade' | 'same';
  currentPlan: { id: string; name: string; order: number } | null;
  targetPlan: { id: string; name: string; order: number };
  priceDifference: { monthly: number; yearly: number };
  unlockedFeatures: string[];
  newLimits: Record<string, any>;
  validation: { ok: boolean; violations: Array<{ resource: string; current: number; max: number }> };
}

const DIRECTION_CONFIG: Record<string, { label: string; icon: any; className: string }> = {
  upgrade: { label: 'Upgrade', icon: TrendingUp, className: 'bg-success/10 text-success' },
  downgrade: { label: 'Downgrade', icon: TrendingDown, className: 'bg-amber-500/10 text-amber-500' },
  new: { label: 'Nova assinatura', icon: Sparkles, className: 'bg-primary/10 text-primary' },
  same: { label: 'Plano atual', icon: CheckCircle2, className: 'bg-muted text-muted-foreground' },
};

export function ChangePlanDialog({ open, onOpenChange, plan, billingCycle, onDone }: ChangePlanDialogProps) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !plan) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    subscriptionsApi
      .getChangePlanPreview(plan.id)
      .then(({ data }) => setPreview(data))
      .catch((err: any) => setError(err?.response?.data?.message || err?.message || 'Erro ao carregar a pré-visualização'))
      .finally(() => setLoading(false));
  }, [open, plan]);

  const handleConfirm = async () => {
    if (!plan || !preview) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data } = await subscriptionsApi.upgrade({ planId: plan.id });
      onDone(data?.message || `Plano alterado para ${plan.name} com sucesso`);
      onOpenChange(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao alterar o plano');
    } finally {
      setSubmitting(false);
    }
  };

  // Só exibe features desbloqueadas que têm implementação real
  const visibleUnlocked = (preview?.unlockedFeatures || []).filter(
    (key) => !NON_IMPLEMENTED_FEATURES.has(key),
  );

  const diff = preview?.priceDifference;
  const priceDiff = billingCycle === 'YEARLY' ? diff?.yearly ?? 0 : diff?.monthly ?? 0;
  const priceDiffLabel = billingCycle === 'YEARLY' ? '/ano' : '/mês';
  const validation = preview?.validation ?? { ok: true, violations: [] };
  const directionCfg = DIRECTION_CONFIG[preview?.direction || 'same'] || DIRECTION_CONFIG.same;
  const DirectionIcon = directionCfg.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Mudar para o plano {plan?.name}
          </DialogTitle>
          <DialogDescription>
            {preview?.currentPlan
              ? `${preview.currentPlan.name} → ${preview.targetPlan.name}`
              : 'Confira o que muda na sua assinatura.'}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        {!loading && error && !preview && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/5 border border-destructive/30">
            <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" />
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        {preview && (
          <div className="space-y-4">
            {/* Direção + preço */}
            <div className="flex items-center justify-between gap-3">
              <span className={cn('inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full', directionCfg.className)}>
                <DirectionIcon className="h-3.5 w-3.5" />
                {directionCfg.label}
              </span>
              <div className="text-right">
                <p className="text-sm text-muted-foreground">
                  Diferença {billingCycle === 'YEARLY' ? 'anual' : 'mensal'}
                </p>
                <p className={cn('text-lg font-bold', preview.direction === 'downgrade' ? 'text-success' : 'text-foreground')}>
                  {preview.direction === 'downgrade' ? '- ' : '+ '}{formatCurrency(Math.abs(priceDiff))}
                  <span className="text-sm font-normal text-muted-foreground">{priceDiffLabel}</span>
                </p>
              </div>
            </div>

            {/* Features desbloqueadas */}
            {visibleUnlocked.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <Unlock className="h-4 w-4 text-success" /> O que você desbloqueia
                </p>
                <ul className="space-y-1.5">
                  {visibleUnlocked.map((key) => (
                    <li key={key} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      <span className="text-muted-foreground">
                        {formatPlanFeature(key, plan?.features?.[key]) ?? getFeatureLabel(key as any)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Novos limites */}
            {preview.newLimits && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  {preview.direction === 'upgrade' ? <ArrowUp className="h-4 w-4 text-success" /> : <ArrowDown className="h-4 w-4 text-amber-500" />}
                  Novos limites
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {((
                    [
                      ['users', 'Usuários'],
                      ['clients', 'Clientes'],
                      ['inspections', 'Inspeções/mês'],
                      ['checklists', 'Checklists'],
                      ['storage', 'Armazenamento'],
                    ] as const
                  )).map(([key, label]) => {
                    const value = preview.newLimits[key];
                    if (value == null) return null;
                    const display = value === -1 ? 'Ilimitado' : String(value);
                    return (
                      <div key={key} className="p-2.5 rounded-lg bg-muted/50 border border-border text-sm">
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="font-semibold text-foreground">{display}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Validação de downgrade */}
            {!validation.ok && (
              <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/30 space-y-2">
                <p className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4" /> Downgrade bloqueado — uso acima dos limites do plano
                </p>
                <ul className="space-y-1">
                  {validation.violations.map((v) => (
                    <li key={v.resource} className="text-xs text-destructive flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-destructive flex-shrink-0" />
                      {getFeatureLabel(v.resource as any)}: {v.current} em uso &gt; {v.max} permitidos
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Exclua o excedente ou escolha outro plano para continuar.
                </p>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/5 border border-destructive/30">
                <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" />
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="sm:justify-between sm:flex-row-reverse">
          <Button
            variant="gradient"
            onClick={handleConfirm}
            disabled={submitting || loading || !preview || (preview.direction !== 'upgrade' && preview.direction !== 'downgrade') || !validation.ok}
          >
            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Confirmar mudança
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
