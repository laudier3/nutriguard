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
  Bell, Settings, ChevronLeft, ChevronRight, ChevronDown,
  Shield, Lock, X, HelpCircle, Table2, FileSpreadsheet, HeartPulse, MessageSquareHeart,
  Wallet, Scale, type LucideIcon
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
  /** Cor do ícone quando inativo (classe tailwind text-*) */
  color?: string;
  roles?: string[];
  /** Feature de plano necessária (null = sempre visível) */
  feature?: string | null;
  /** Exclusivo de planos pagos */
  paidOnly?: boolean;
}

const mainNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, color: 'text-emerald-500' },
  { label: 'Clientes', href: '/clients', icon: Users, color: 'text-blue-500' },
  { label: 'Pacientes', href: '/patients', icon: HeartPulse, color: 'text-rose-500', paidOnly: true },
  { label: 'Agenda', href: '/calendar', icon: CalendarDays, color: 'text-violet-500' },
  { label: 'Checklists', href: '/checklists', icon: ClipboardCheck, color: 'text-amber-500' },
  { label: 'Inspeções', href: '/inspections', icon: SearchCheck, color: 'text-orange-500' },
  { label: 'Relatórios', href: '/reports', icon: FileText, color: 'text-cyan-500', feature: 'reports' },
  { label: 'Documentos', href: '/documents', icon: FileCheck, color: 'text-indigo-500', feature: 'signature' },
  { label: 'Planilhas', href: '/sheets', icon: Table2, color: 'text-teal-500' },
  { label: 'Gerar Planilha Exemplo', href: '/planilhas', icon: FileSpreadsheet, color: 'text-lime-600', paidOnly: true },
  { label: 'Feedback', href: '/feedback', icon: MessageSquareHeart, color: 'text-fuchsia-500', roles: ['SUPER_ADMIN'] },
];

const toolsNavItems: NavItem[] = [
  // Item 21: Rotulagem, CRM e LEIS primeiro — as "Ferramentas" mais usadas
  // aparecem sem precisar rolar
  { label: 'Rotulagem', href: '/labeling', icon: Tag, color: 'text-yellow-600', feature: 'labeling' },
  { label: 'CRM', href: '/crm', icon: LineChart, color: 'text-blue-600', feature: 'crm' },
  { label: 'LEIS', href: '/laws', icon: Scale, color: 'text-indigo-500' },
  { label: 'Receitas', href: '/recipes', icon: ChefHat, color: 'text-red-500', feature: 'recipes' },
  { label: 'Fornecedores', href: '/suppliers', icon: Truck, color: 'text-sky-500' },
  { label: 'Estoque', href: '/inventory', icon: Package, color: 'text-purple-500' },
  { label: 'Financeiro', href: '/financial', icon: DollarSign, color: 'text-green-600', feature: 'financial' },
  { label: 'Contratos', href: '/contracts', icon: FileSignature, color: 'text-pink-500', feature: 'contracts' },
  { label: 'Treinamentos', href: '/training', icon: GraduationCap, color: 'text-teal-600', feature: 'training' },
  { label: 'Meu Financeiro', href: '/financeiro', icon: Wallet, color: 'text-emerald-600' },
  { label: 'Assinatura', href: '/subscriptions/plans', icon: CreditCard, color: 'text-amber-600' },
  { label: 'Afiliados', href: '/affiliates', icon: Users2, color: 'text-cyan-600' },
];

const bottomNavItems: NavItem[] = [
  { label: 'Notificações', href: '/notifications', icon: Bell, color: 'text-yellow-500' },
  { label: 'Configurações', href: '/settings', icon: Settings, color: 'text-slate-500' },
];

export function Sidebar({ mobile = false }: { mobile?: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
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
              'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200',
              portalActive
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              collapsed && 'justify-center px-2',
            )}
            title={collapsed ? 'Meu Portal' : undefined}
          >
            <HeartPulse className={cn('h-5 w-5 flex-shrink-0', portalActive ? 'drop-shadow-sm' : 'text-rose-500')} />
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

    const sectionCollapsed = !!(title && collapsedSections[title]);

    return (
      <div className="mb-1.5">
        {!collapsed && title && (
          <button
            type="button"
            onClick={() => setCollapsedSections((prev) => ({ ...prev, [title]: !prev[title] }))}
            className="mb-0.5 px-3 py-1 w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
            aria-expanded={!sectionCollapsed}
          >
            <span>{title}</span>
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', sectionCollapsed && '-rotate-90')} />
          </button>
        )}
        {sectionCollapsed ? null : (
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
                    'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200',
                    'text-muted-foreground/60 hover:bg-accent hover:text-accent-foreground',
                    collapsed && 'justify-center px-2',
                  )}
                  title={collapsed ? `${item.label} — atualize seu plano` : undefined}
                >
                  <item.icon className={cn('h-5 w-5 flex-shrink-0 opacity-50', item.color)} />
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
                  'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  collapsed && 'justify-center px-2',
                )}
                title={collapsed ? item.label : undefined}
              >
                <item.icon className={cn('h-5 w-5 flex-shrink-0', isActive ? 'drop-shadow-sm' : item.color)} />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
        )}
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
