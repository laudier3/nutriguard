'use client';

import Link from 'next/link';
import { User, Shield, Users, Building2, CreditCard, Key } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

const settingsCards = [
  { title: 'Perfil', description: 'Suas informações pessoais', icon: User, href: '/settings/profile', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { title: 'Segurança', description: 'Senha e autenticação de dois fatores', icon: Shield, href: '/settings/security', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { title: 'Sessões', description: 'Dispositivos conectados', icon: Key, href: '/settings/sessions', color: 'text-violet-500', bg: 'bg-violet-500/10' },
  { title: 'Equipe', description: 'Gerencie os membros da sua empresa', icon: Users, href: '/settings/team', color: 'text-orange-500', bg: 'bg-orange-500/10' },
  { title: 'Empresa', description: 'Dados e configurações da empresa', icon: Building2, href: '/settings/company', color: 'text-cyan-500', bg: 'bg-cyan-500/10' },
  { title: 'Assinatura', description: 'Plano e cobrança', icon: CreditCard, href: '/settings/billing', color: 'text-pink-500', bg: 'bg-pink-500/10' },
];

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Configurações</h1>
        <p className="text-muted-foreground mt-1">Gerencie sua conta e preferências</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {settingsCards.map((item) => (
          <Link key={item.href} href={item.href}>
            <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
              <CardContent className="p-6">
                <div className={`w-12 h-12 rounded-xl ${item.bg} flex items-center justify-center mb-4`}>
                  <item.icon className={`h-6 w-6 ${item.color}`} />
                </div>
                <h3 className="font-semibold text-foreground mb-1">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
