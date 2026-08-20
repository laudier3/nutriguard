'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Crown, X } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface Plan {
  id: string;
  name: string;
  slug: string;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  features: Record<string, unknown>;
}

// Vantagens de ter um plano pago (baseadas nos módulos da plataforma)
const ADVANTAGES = [
  'Mais clientes, inspeções e checklists',
  'Receitas e fichas técnicas com custo e valor nutricional',
  'Rotulagem nutricional conforme RDC 429 e IN 75',
  'Financeiro, CRM e contratos integrados',
  'Treinamentos para capacitar sua equipe',
  'Suporte prioritário e mais armazenamento',
];

// Destaques por plano derivados do JSON de features (sem hardcode de
// valores — acompanha o seed.ts automaticamente)
function planHighlights(plan: Plan): string[] {
  const f = plan.features || {};
  const out: string[] = [];

  const fmt = (v: unknown, singular: string, plural: string): string | null =>
    v === -1
      ? `${singular.charAt(0).toUpperCase() + singular.slice(1)} ilimitados`
      : typeof v === 'number' && v > 0
        ? `${v} ${v === 1 ? singular : plural}`
        : null;

  const users = fmt(f.users, 'usuário', 'usuários');
  if (users) out.push(users);
  const clients = fmt(f.clients, 'cliente', 'clientes');
  if (clients) out.push(clients);
  const companies = fmt(f.companies, 'empresa', 'empresas');
  if (companies) out.push(companies);
  if (typeof f.recipes === 'number' && f.recipes !== 0) {
    out.push(
      f.recipes === -1 ? 'Receitas ilimitadas' : `${f.recipes} receitas`,
    );
  }
  if (f.labeling) out.push('Rotulagem nutricional');
  if (f.financial) out.push('Financeiro completo');
  if (f.crm) out.push('CRM e funil de vendas');
  if (f.contracts) out.push('Contratos');
  if (f.training) out.push('Treinamentos');
  if (f.whiteLabel) out.push('White label');
  if (typeof f.storage === 'string' && f.storage && f.storage !== '0MB') {
    out.push(`${f.storage} de armazenamento`);
  }
  return out.slice(0, 4);
}

/**
 * Modal exibido ao entrar na conta para quem está no plano Free (ou sem
 * plano): apresenta os planos pagos e as vantagens de assinar.
 * Mostrado uma vez por sessão (o layout controla a abertura).
 */
export function UpgradePlanModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);

  // Busca os planos ao abrir (fetch nativo: não dispara o TopLoader)
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    (async () => {
      try {
        const token =
          typeof window !== 'undefined'
            ? localStorage.getItem('access_token')
            : null;
        const res = await fetch(`${API_URL}/api/v1/subscriptions/plans`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as Plan[];
        if (Array.isArray(data)) setPlans(data);
      } catch {
        // sem planos carregados — o botão "Ver planos" continua funcional
      }
    })();
    return () => controller.abort();
  }, [open]);

  // Fecha com Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Só planos pagos (Free não aparece no modal)
  const paidPlans = useMemo(
    () =>
      plans.filter(
        (p) => (p.monthlyPrice || 0) > 0 || (p.yearlyPrice || 0) > 0,
      ),
    [plans],
  );

  const goToPlans = () => {
    onClose();
    router.push('/subscriptions/plans');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[65] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Planos NutriGuards"
        >
          {/* Backdrop — clique fecha */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl"
          >
            {/* Header */}
            <div className="relative border-b border-border bg-gradient-to-br from-primary/10 via-background to-background p-6 pb-5">
              <button
                onClick={onClose}
                aria-label="Fechar"
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl gradient-brand text-white shadow-lg">
                  <Crown className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    Desbloqueie o NutriGuards completo
                  </h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Seu plano atual tem limites. Assine e aproveite tudo o que
                    a plataforma oferece.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-6">
              {/* Vantagens */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ADVANTAGES.map((advantage) => (
                  <div key={advantage} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="text-sm text-foreground">
                      {advantage}
                    </span>
                  </div>
                ))}
              </div>

              {/* Planos */}
              <div className="space-y-3">
                {paidPlans.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Carregando planos...
                  </p>
                ) : (
                  paidPlans.map((plan) => (
                    <button
                      key={plan.id}
                      onClick={goToPlans}
                      className="group flex w-full items-center gap-4 rounded-xl border border-border bg-background p-4 text-left transition-all hover:border-primary/50 hover:shadow-md"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground">
                            {plan.name}
                          </p>
                          <p className="text-sm font-bold text-foreground">
                            {formatCurrency(plan.monthlyPrice || 0)}
                            <span className="text-xs font-normal text-muted-foreground">
                              /mês
                            </span>
                          </p>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {planHighlights(plan).join(' · ') ||
                            'Plano completo da plataforma'}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </button>
                  ))
                )}
              </div>

              {/* Ações */}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={goToPlans}
                  className="flex w-full items-center justify-center gap-2 rounded-lg gradient-brand px-4 py-2.5 text-sm font-medium text-white shadow-md transition-all hover:shadow-lg hover:brightness-110"
                >
                  Ver todos os planos
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={onClose}
                  className="w-full rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  Agora não
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
