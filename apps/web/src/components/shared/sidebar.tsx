'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Users, CalendarDays, ClipboardCheck,
  SearchCheck, FileText, FileCheck, ChefHat,
  Tag, Truck, Package, DollarSign,
  LineChart, FileSignature, GraduationCap,
  Bell, Settings, ChevronLeft, ChevronRight,
  Shield, type LucideIcon
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles?: string[];
}

const mainNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Clientes', href: '/clients', icon: Users },
  { label: 'Agenda', href: '/calendar', icon: CalendarDays },
  { label: 'Checklists', href: '/checklists', icon: ClipboardCheck },
  { label: 'Inspeções', href: '/inspections', icon: SearchCheck },
  { label: 'Relatórios', href: '/reports', icon: FileText },
  { label: 'Documentos', href: '/documents', icon: FileCheck },
];

const toolsNavItems: NavItem[] = [
  { label: 'Receitas', href: '/recipes', icon: ChefHat },
  { label: 'Rotulagem', href: '/labeling', icon: Tag },
  { label: 'Fornecedores', href: '/suppliers', icon: Truck },
  { label: 'Estoque', href: '/inventory', icon: Package },
  { label: 'Financeiro', href: '/financial', icon: DollarSign },
  { label: 'CRM', href: '/crm', icon: LineChart },
  { label: 'Contratos', href: '/contracts', icon: FileSignature },
  { label: 'Treinamentos', href: '/training', icon: GraduationCap },
];

const bottomNavItems: NavItem[] = [
  { label: 'Notificações', href: '/notifications', icon: Bell },
  { label: 'Configurações', href: '/settings', icon: Settings },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();

  const isAdmin = user?.role === 'SUPER_ADMIN';

  const renderNavSection = (title: string, items: NavItem[]) => {
    const filteredItems = items.filter((item) => {
      if (!item.roles) return true;
      return item.roles.includes(user?.role || '');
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
            const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');
            return (
              <Link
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
              </Link>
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
        collapsed ? 'justify-center' : 'gap-3',
      )}>
        <div className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand shadow-md flex-shrink-0">
          <Shield className="w-5 h-5 text-white" />
        </div>
        {!collapsed && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="font-bold text-lg text-foreground whitespace-nowrap"
          >
            NutriGuard
          </motion.span>
        )}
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
      </div>

      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-20 flex items-center justify-center w-6 h-6 rounded-full border border-border bg-background text-muted-foreground hover:text-foreground transition-colors shadow-sm"
      >
        {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
      </button>
    </motion.aside>
  );
}
