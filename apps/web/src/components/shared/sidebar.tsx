'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { NavLink } from '@/components/shared/nav-link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Users, Users2, CalendarDays, ClipboardCheck,
  SearchCheck, FileText, FileCheck, ChefHat,
  Tag, Truck, Package, DollarSign,
  LineChart, FileSignature, GraduationCap, CreditCard,
  Bell, Settings, ChevronLeft, ChevronRight,
  Shield, Lock, X, HelpCircle, Table2, FileSpreadsheet, HeartPulse, MessageSquareHeart,
  Wallet, type LucideIcon
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFileViewUrl } from '@/hooks/use-file-view-url';
import { useAuth } from '@/stores/auth-store';
import { useMobileSidebar } from '@/stores/mobile-sidebar-store';
import { hasFeature, hasPaidPlan } from '@/lib/access-control';
import { CompanySwitcher } from '@/components/shared/company-switcher';
import { HelpModal } from '@/components/shared/help-modal';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles?: string[];
  /** Feature de plano necessária (null = sempre visível) */
  feature?: string | null;
  /** Exclusivo de planos pagos */
  paidOnly?: boolean;
}

const mainNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Clientes', href: '/clients', icon: Users },
  { label: 'Pacientes', href: '/patients', icon: HeartPulse, paidOnly: true },
  { label: 'Agenda', href: '/calendar', icon: CalendarDays },
  { label: 'Checklists', href: '/checklists', icon: ClipboardCheck },
  { label: 'Inspeções', href: '/inspections', icon: SearchCheck },
  { label: 'Relatórios', href: '/reports', icon: FileText, feature: 'reports' },
  { label: 'Documentos', href: '/documents', icon: FileCheck, feature: 'signature' },
  { label: 'Planilhas', href: '/sheets', icon: Table2 },
  { label: 'Gerar Planilha Pronta', href: '/planilhas', icon: FileSpreadsheet, paidOnly: true },
  { label: 'Feedback', href: '/feedback', icon: MessageSquareHeart },
];

const toolsNavItems: NavItem[] = [
  { label: 'Receitas', href: '/recipes', icon: ChefHat, feature: 'recipes' },
  { label: 'Rotulagem', href: '/labeling', icon: Tag, feature: 'labeling' },
  { label: 'Fornecedores', href: '/suppliers', icon: Truck },
  { label: 'Estoque', href: '/inventory', icon: Package },
  { label: 'Financeiro', href: '/financial', icon: DollarSign, feature: 'financial' },
  { label: 'CRM', href: '/crm', icon: LineChart, feature: 'crm' },
  { label: 'Contratos', href: '/contracts', icon: FileSignature, feature: 'contracts' },
  { label: 'Treinamentos', href: '/training', icon: GraduationCap, feature: 'training' },
  { label: 'Meu Financeiro', href: '/financeiro', icon: Wallet },
  { label: 'Assinatura', href: '/subscriptions/plans', icon: CreditCard },
  { label: 'Afiliados', href: '/affiliates', icon: Users2 },
];

const bottomNavItems: NavItem[] = [
  { label: 'Notificações', href: '/notifications', icon: Bell },
  { label: 'Configurações', href: '/settings', icon: Settings },
];

export function Sidebar({ mobile = false }: { mobile?: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const logoUrl = useFileViewUrl(companyLogo);
  const [helpOpen, setHelpOpen] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();
  const { setOpen: setMobileOpen } = useMobileSidebar();

  const isAdmin = user?.role === 'SUPER_ADMIN';

  // Fetch company logo — declarado ANTES do early return do CLIENT:
  // hooks devem rodar incondicionalmente (regra react-hooks/rules-of-hooks).
  // O guard de role preserva o comportamento: CLIENT não busca logo.
  useEffect(() => {
    if (!user?.companyId || user?.role === 'CLIENT') return;
    import('@/lib/api-services').then(({ companiesApi }) => {
      companiesApi.getProfile().then(({ data }: any) => {
        if (data?.logo) setCompanyLogo(data.logo);
      }).catch(() => {});
    });
  }, [user?.companyId, user?.role]);

  // Paciente (role CLIENT): sidebar mínima — somente o portal dele
  if (user?.role === 'CLIENT') {
    const portalActive = pathname?.startsWith('/portal');
    return (
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 72 : 264 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="relative flex flex-col border-r border-border bg-sidebar h-screen sticky top-0 z-30"
      >
        <div className={cn(
          'flex items-center h-16 border-b border-border px-4',
          collapsed && !mobile ? 'justify-center' : 'gap-3',
        )}>
          <div className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand shadow-md flex-shrink-0">
            <Shield className="w-5 h-5 text-white" />
          </div>
          {(!collapsed || mobile) && (
            <span className="font-bold text-lg text-foreground whitespace-nowrap flex-1">
              NutriGuards
            </span>
          )}
          {mobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-center w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent flex-shrink-0"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3">
          <NavLink
            href="/portal"
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
              portalActive
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              collapsed && 'justify-center px-2',
            )}
            title={collapsed ? 'Meu Portal' : undefined}
          >
            <HeartPulse className={cn('h-5 w-5 flex-shrink-0', portalActive && 'drop-shadow-sm')} />
            {!collapsed && <span>Meu Portal</span>}
          </NavLink>
        </div>

        {!mobile && (
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="absolute -right-3 top-20 flex items-center justify-center w-6 h-6 rounded-full border border-border bg-background text-muted-foreground hover:text-foreground transition-colors shadow-sm"
          >
            {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
          </button>
        )}
      </motion.aside>
    );
  }

  const renderNavSection = (title: string, items: NavItem[]) => {
    const features = user?.plan?.features;
    const planSlug = user?.plan?.slug || 'free';

    const filteredItems = items.filter((item) => {
      // Role-gated items
      if (item.roles && !item.roles.includes(user?.role || '')) return false;
      return true;
    });

    if (filteredItems.length === 0) return null;

    return (
      <div className="mb-4">
        {!collapsed && (
          <h3 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </h3>
        )}
        <nav className="space-y-0.5">
          {filteredItems.map((item) => {
            // Verifica acesso pelo plano (feature flag ou exclusivo de pago)
            const moduleId = item.href.replace(/^\//, '').split('/')[0];
            const canAccess = item.paidOnly
              ? hasPaidPlan(user?.plan, user?.role)
              : !item.feature || hasFeature(features, moduleId, user?.role, planSlug);
            const isLocked = !canAccess && user?.role !== 'SUPER_ADMIN';
            const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');

            if (isLocked) {
              return (
                <NavLink
                  key={item.href}
                  href="/subscriptions/plans"
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                    'text-muted-foreground/60 hover:bg-accent hover:text-accent-foreground',
                    collapsed && 'justify-center px-2',
                  )}
                  title={collapsed ? `${item.label} — atualize seu plano` : undefined}
                >
                  <item.icon className="h-5 w-5 flex-shrink-0 opacity-50" />
                  {!collapsed && (
                    <>
                      <span className="flex-1">{item.label}</span>
                      <Lock className="h-3.5 w-3.5 opacity-60" />
                    </>
                  )}
                </NavLink>
              );
            }

            return (
              <NavLink
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  collapsed && 'justify-center px-2',
                )}
                title={collapsed ? item.label : undefined}
              >
                <item.icon className={cn('h-5 w-5 flex-shrink-0', isActive && 'drop-shadow-sm')} />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>
    );
  };

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 264 }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
      className="relative flex flex-col border-r border-border bg-sidebar h-screen sticky top-0 z-30"
    >
      {/* Logo */}
      <div className={cn(
        'flex items-center h-16 border-b border-border px-4',
        collapsed && !mobile ? 'justify-center' : 'gap-3',
      )}>
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Logo"
            className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
          />
        ) : (
          <div className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand shadow-md flex-shrink-0">
            <Shield className="w-5 h-5 text-white" />
          </div>
        )}
        {(!collapsed || mobile) && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="font-bold text-lg text-foreground whitespace-nowrap flex-1"
          >
            NutriGuards
          </motion.span>
        )}
        {/* Mobile close button */}
        {mobile && (
          <button
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent flex-shrink-0"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Company switcher */}
      <div className="border-b border-border px-3 py-3">
        <CompanySwitcher collapsed={collapsed && !mobile} />
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-4 px-3">
        {renderNavSection('Principal', mainNavItems)}
        {renderNavSection('Ferramentas', toolsNavItems)}
        {isAdmin && renderNavSection('Admin', [
          { label: 'Administração', href: '/admin', icon: Shield },
        ])}
      </div>

      {/* Bottom */}
      <div className="border-t border-border px-3 py-3">
        {renderNavSection('', bottomNavItems)}
        <button
          onClick={() => {
            setHelpOpen(true);
            if (mobile) setMobileOpen(false);
          }}
          className={cn(
            'w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
            'text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-all duration-200',
            collapsed && !mobile && 'justify-center px-2',
          )}
          title={collapsed && !mobile ? 'Ajuda' : undefined}
        >
          <HelpCircle className="h-5 w-5 flex-shrink-0" />
          {(!collapsed || mobile) && <span>Ajuda</span>}
        </button>
      </div>

      {/* Help modal */}
      <HelpModal open={helpOpen} onOpenChange={setHelpOpen} />

      {/* Collapse toggle — desktop only */}
      {!mobile && (
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute -right-3 top-20 flex items-center justify-center w-6 h-6 rounded-full border border-border bg-background text-muted-foreground hover:text-foreground transition-colors shadow-sm"
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
        </button>
      )}
    </motion.aside>
  );
}
