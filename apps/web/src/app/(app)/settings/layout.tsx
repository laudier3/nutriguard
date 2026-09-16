'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { User, Shield, Building2, Users, CreditCard, Key, ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

const settingsTabs = [
  { label: 'Perfil', href: '/settings/profile', icon: User },
  { label: 'Segurança', href: '/settings/security', icon: Shield },
  { label: 'Sessões', href: '/settings/sessions', icon: Key },
  { label: 'Empresa', href: '/settings/company', icon: Building2 },
  { label: 'Equipe', href: '/settings/team', icon: Users },
  { label: 'Cobrança', href: '/settings/billing', icon: CreditCard },
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const activeTab = settingsTabs.find((tab) => pathname === tab.href) ?? settingsTabs[0];

  return (
    <div className="flex flex-col gap-6 md:flex-row md:gap-8">
      {/* Título + navegação */}
      <div className="w-full md:w-56 md:flex-shrink-0">
        <h2 className="text-xl font-bold text-foreground mb-4">Configurações</h2>

        {/* Mobile: menu suspenso das abas */}
        <div className="md:hidden">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm font-medium text-foreground shadow-sm transition-all duration-200 hover:bg-accent"
              data-no-loading
            >
              <span className="flex items-center gap-3">
                <activeTab.icon className="h-4 w-4" />
                <span>{activeTab.label}</span>
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 text-muted-foreground transition-transform duration-200',
                  menuOpen && 'rotate-180',
                )}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[calc(100vw-2rem)] min-w-0">
              {settingsTabs.map((tab) => {
                const isActive = pathname === tab.href;
                return (
                  <DropdownMenuItem key={tab.href} asChild>
                    <Link
                      href={tab.href}
                      className={cn(
                        'flex items-center gap-3 px-2 py-2.5 text-sm font-medium',
                        isActive ? 'text-primary' : 'text-foreground',
                      )}
                      data-no-loading
                    >
                      <tab.icon className="h-4 w-4" />
                      <span>{tab.label}</span>
                      {isActive && <Check className="ml-auto h-4 w-4" />}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Desktop: sidebar de abas */}
        <nav className="hidden md:block space-y-0.5">
          {settingsTabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                <tab.icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {children}
      </div>
    </div>
  );
}
