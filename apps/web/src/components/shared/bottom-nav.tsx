'use client';

// Bottom navigation (mobile, < lg) — barra fixa estilo app Android.
// Itens principais + botão "Menu" que abre o drawer lateral completo:
// TODAS as funcionalidades continuam acessíveis pelo menu (roles, planos,
// ferramentas), a barra inferior é apenas o acesso rápido às 4 áreas
// principais. Respeita a safe area inferior (barra de gestos Android).

import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Users, CalendarDays, ClipboardCheck, Menu, HeartPulse,
  type LucideIcon,
} from 'lucide-react';
import { NavLink } from '@/components/shared/nav-link';
import { useAuth } from '@/stores/auth-store';
import { useMobileSidebar } from '@/stores/mobile-sidebar-store';
import { cn } from '@/lib/utils';

interface BottomNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

// Áreas principais disponíveis em todos os planos (paciente CLIENT tem
// somente o portal dele + menu).
const MAIN_ITEMS: BottomNavItem[] = [
  { label: 'Início', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Clientes', href: '/clients', icon: Users },
  { label: 'Agenda', href: '/calendar', icon: CalendarDays },
  { label: 'Checklists', href: '/checklists', icon: ClipboardCheck },
];

const CLIENT_ITEMS: BottomNavItem[] = [
  { label: 'Portal', href: '/portal', icon: HeartPulse },
];

export function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { setOpen } = useMobileSidebar();

  const items = user?.role === 'CLIENT' ? CLIENT_ITEMS : MAIN_ITEMS;

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-background/95 backdrop-blur-xl border-t border-border"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {/* Filete superior na identidade da marca (gradiente esmeralda) */}
      <div aria-hidden className="gradient-brand h-[3px]" />

      <div className="flex items-stretch justify-around">
        {items.map((item) => {
          const isActive =
            pathname === item.href || pathname?.startsWith(item.href + '/');
          return (
            <NavLink
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex min-w-[64px] flex-1 flex-col items-center justify-center gap-1 min-h-14 px-1 py-2',
                'text-[11px] font-medium transition-colors duration-150 select-none',
                'active:scale-95 active:opacity-80', // feedback de toque
                isActive
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <item.icon
                className={cn(
                  'h-5 w-5 transition-transform duration-150',
                  isActive && 'scale-110 drop-shadow-sm',
                )}
                aria-hidden
              />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {/* Menu — abre o drawer com TODAS as seções do sistema */}
        <button
          onClick={() => setOpen(true)}
          aria-label="Abrir menu completo"
          className={cn(
            'flex min-w-[64px] flex-1 flex-col items-center justify-center gap-1 min-h-14 px-1 py-2',
            'text-[11px] font-medium transition-colors duration-150 select-none',
            'text-muted-foreground hover:text-foreground active:scale-95 active:opacity-80',
          )}
        >
          <Menu className="h-5 w-5" aria-hidden />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}
