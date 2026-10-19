'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Sidebar } from '@/components/shared/sidebar';
import { Header } from '@/components/shared/header';
import { TopLoader } from '@/components/shared/top-loader';
import { PageLoading } from '@/components/shared/page-loading';
import { UpgradePlanModal } from '@/components/shared/upgrade-plan-modal';
import { NavigationProvider } from '@/stores/navigation-store';
import { MobileSidebarContext } from '@/stores/mobile-sidebar-store';
import { useAuth } from '@/stores/auth-store';
import { hasFeature, hasPaidPlan, getFeatureLabel, MODULE_ACCESS } from '@/lib/access-control';
import { shouldRequireCompany } from '@/lib/company-gate';
import { toast } from 'sonner';

// ── Company gate ─────────────────────────────────────────────────────────
// Usuário sem empresa só pode acessar /settings/company (criação).
// Qualquer outra rota mostra a mensagem e redireciona.
function useCompanyGate() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!shouldRequireCompany(pathname, user)) return;
    toast.error('Cadastre sua empresa para começar a usar o NutriGuards.', {
      id: 'company-gate',
    });
    router.replace('/settings/company');
  }, [pathname, user, isAuthenticated, router]);
}

// ── Plan gate ───────────────────────────────────────────────────────────
function usePlanGate() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isAuthenticated || !user) return;

    // SUPER_ADMIN has access to everything — skip plan gate
    if (user.role === 'SUPER_ADMIN') return;

    const moduleName = pathname.replace(/^\//, '').split('/')[0];
    const access = MODULE_ACCESS[moduleName];
    if (!access || access.always) return;

    // Módulo exclusivo de plano pago (ex.: Gerar Planilha Pronta)
    if (access.paidOnly) {
      if (!hasPaidPlan(user.plan, user.role)) {
        toast.error('Este módulo requer um plano pago.', { id: 'plan-gate' });
        router.replace('/subscriptions/plans');
      }
      return;
    }

    const features = user.plan?.features;
    const planSlug = user.plan?.slug;
    if (!hasFeature(features, moduleName, undefined, planSlug)) {
      const featureName = access.feature ? getFeatureLabel(access.feature) : moduleName;
      toast.error(`O módulo "${featureName}" requer um plano superior.`, { id: 'plan-gate' });
      router.replace('/subscriptions/plans');
    }
  }, [pathname, user, isAuthenticated, router]);
}

// ── Layout ──────────────────────────────────────────────────────────────
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // ── Modal de upgrade ───────────────────────────────────────────────────
  // Abre uma vez por sessão quando o usuário não tem plano pago
  // (Free ou sem assinatura). SUPER_ADMIN fica de fora.
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const upgradeShownRef = useRef(false);
  const needsUpgrade =
    !!user &&
    user.role !== 'SUPER_ADMIN' &&
    user.role !== 'CLIENT' &&
    user.companyId !== null &&
    (!user.plan || user.plan.plan === 'FREE');

  useEffect(() => {
    if (needsUpgrade && !upgradeShownRef.current) {
      upgradeShownRef.current = true;
      setUpgradeOpen(true);
    }
  }, [needsUpgrade]);

  // Close sidebar on route change (mobile)
  useEffect(() => { setSidebarOpen(false); }, [pathname]);

  // Auth gate
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, isAuthenticated, router, pathname]);

  // Plan gate
  usePlanGate();

  // Company gate (usuário sem empresa → criar empresa primeiro)
  useCompanyGate();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand shadow-lg animate-pulse">
            <span className="text-white font-bold text-xl">N</span>
          </div>
          <p className="text-sm text-muted-foreground animate-pulse">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <MobileSidebarContext.Provider
      value={{ open: sidebarOpen, setOpen: setSidebarOpen, toggle: () => setSidebarOpen((v) => !v) }}
    >
      <NavigationProvider>
        <TopLoader />
        <PageLoading />
        {/* Convite de upgrade para quem está no Free / sem plano */}
        <UpgradePlanModal
          open={upgradeOpen}
          onClose={() => setUpgradeOpen(false)}
        />
        <div className="flex min-h-screen">
          {/* Desktop sidebar */}
          <aside className="hidden lg:block flex-shrink-0">
            <Sidebar />
          </aside>

          {/* Mobile sidebar overlay */}
          {sidebarOpen && (
            <div className="fixed inset-0 z-50 lg:hidden">
              {/* Backdrop */}
              <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={() => setSidebarOpen(false)}
              />
              {/* Drawer */}
              <div className="absolute left-0 top-0 bottom-0 w-[280px] animate-slide-in-left">
                <Sidebar mobile />
              </div>
            </div>
          )}

          {/* Main area */}
          <div className="flex-1 flex flex-col min-w-0">
            <Header />
            <main className="flex-1 overflow-auto p-4 md:p-6 pb-[calc(env(safe-area-inset-bottom,0px)+28px)] lg:pb-6">
              {children}
            </main>
          </div>

          {/* Faixa verde inferior no mobile — espelha a barra de status do topo */}
          <div aria-hidden className="fixed bottom-0 inset-x-0 z-30 lg:hidden pointer-events-none">
            <div
              className="gradient-brand"
              style={{ height: 'calc(env(safe-area-inset-bottom, 0px) + 24px)' }}
            />
          </div>
        </div>
      </NavigationProvider>
    </MobileSidebarContext.Provider>
  );
}
