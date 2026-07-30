'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { User, Shield, Building2, Users, CreditCard, Key } from 'lucide-react';
import { cn } from '@/lib/utils';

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

  return (
    <div className="flex gap-8">
      {/* Sidebar tabs */}
      <aside className="w-56 flex-shrink-0">
        <h2 className="text-xl font-bold text-foreground mb-4">Configurações</h2>
        <nav className="space-y-0.5">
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
      </aside>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {children}
      </div>
    </div>
  );
}
