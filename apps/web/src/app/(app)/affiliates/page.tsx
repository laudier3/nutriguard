'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Users, Link, Copy, TrendingUp, DollarSign,
  MousePointer, CheckCircle2, Wallet, ArrowRight,
  History, ExternalLink, Clock, Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';

const mockAffiliate = {
  name: 'João Silva',
  code: 'AFF-USR001-ABC123',
  link: 'https://nutriguards.com.br/register?ref=AFF-USR001-ABC123',
  status: 'APPROVED',
  balance: 1247.50,
  totalEarned: 3247.50,
  commissionRate: 20,
  stats: { clicks: 458, conversions: 23, conversionRate: '5.0%' },
  commissions: [
    { id: '1', amount: 247.00, commission: 49.40, convertedAt: '2026-07-28', status: 'approved' },
    { id: '2', amount: 247.00, commission: 49.40, convertedAt: '2026-07-15', status: 'approved' },
    { id: '3', amount: 597.00, commission: 119.40, convertedAt: '2026-06-20', status: 'paid' },
  ],
  payouts: [
    { id: '1', amount: 500.00, status: 'PAID', createdAt: '2026-06-25' },
    { id: '2', amount: 250.00, status: 'PENDING', createdAt: '2026-07-29' },
  ],
};

export default function AffiliatesPage() {
  const router = useRouter();
  const [affiliate] = useState(mockAffiliate);

  const copyLink = () => {
    navigator.clipboard.writeText(affiliate.link);
    toast.success('Link copiado!');
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Afiliados</h1>
          <p className="text-muted-foreground mt-1">Programa de afiliados NutriGuards</p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/affiliates/commissions')}>
          <History className="h-4 w-4 mr-1" /> Histórico Completo
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Cliques', value: affiliate.stats.clicks, icon: MousePointer, color: 'text-blue-500', bg: 'bg-blue-500/10' },
          { label: 'Conversões', value: affiliate.stats.conversions, icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10' },
          { label: 'Taxa Conv.', value: affiliate.stats.conversionRate, icon: TrendingUp, color: 'text-violet-500', bg: 'bg-violet-500/10' },
          { label: 'Comissão', value: `${affiliate.commissionRate}%`, icon: DollarSign, color: 'text-amber-500', bg: 'bg-amber-500/10' },
        ].map((s) => (
          <Card key={s.label}><CardContent className="p-4 text-center">
            <div className={cn('inline-flex items-center justify-center w-8 h-8 rounded-lg mb-2', s.bg)}><s.icon className={cn('h-4 w-4', s.color)} /></div>
            <p className="text-xl font-bold text-foreground">{s.value}</p><p className="text-xs text-muted-foreground">{s.label}</p>
          </CardContent></Card>
        ))}
      </div>

      {/* Balance & Link */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" /> Saldo Disponível</CardTitle></CardHeader>
          <CardContent>
            <p className="text-4xl font-extrabold text-foreground mb-1">{formatCurrency(affiliate.balance)}</p>
            <p className="text-sm text-muted-foreground mb-4">Total ganho: {formatCurrency(affiliate.totalEarned)}</p>
            <Button variant="gradient" className="w-full" onClick={() => router.push('/affiliates/payouts')} disabled={affiliate.balance < 50}>
              <DollarSign className="h-4 w-4 mr-2" /> Solicitar Saque
            </Button>
            <p className="text-xs text-muted-foreground text-center mt-2">Mínimo: R$ 50,00</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Link className="h-5 w-5 text-primary" /> Seu Link</CardTitle><CardDescription>Compartilhe e ganhe {affiliate.commissionRate}% de comissão</CardDescription></CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 mb-3">
              <code className="flex-1 text-xs text-foreground truncate">{affiliate.link}</code>
              <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0" onClick={copyLink}><Copy className="h-4 w-4" /></Button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" size="sm" className="text-xs" onClick={copyLink}>Copiar Link</Button>
              <Button variant="outline" size="sm" className="text-xs">WhatsApp</Button>
              <Button variant="outline" size="sm" className="text-xs">Email</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent commissions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Comissões Recentes</CardTitle>
          <Button variant="ghost" size="sm" onClick={() => router.push('/affiliates/commissions')}>Ver todas <ArrowRight className="h-4 w-4 ml-1" /></Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {affiliate.commissions.map((c) => (
            <div key={c.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <div>
                  <p className="text-sm font-medium text-foreground">Venda: {formatCurrency(c.amount)}</p>
                  <p className="text-xs text-muted-foreground">{new Date(c.convertedAt).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-success">+{formatCurrency(c.commission)}</p>
                <p className={cn('text-xs', c.status === 'paid' ? 'text-success' : 'text-amber-500')}>{c.status === 'paid' ? 'Pago' : 'Pendente'}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Payouts */}
      <Card>
        <CardHeader><CardTitle>Saques</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {affiliate.payouts.map((p) => (
            <div key={p.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div className="flex items-center gap-3">
                <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg', p.status === 'PAID' ? 'bg-success/10' : 'bg-amber-500/10')}>
                  <DollarSign className={cn('h-4 w-4', p.status === 'PAID' ? 'text-success' : 'text-amber-500')} />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{formatCurrency(p.amount)}</p>
                  <p className="text-xs text-muted-foreground">{new Date(p.createdAt).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
              <span className={cn('text-xs px-2 py-0.5 rounded-full', p.status === 'PAID' ? 'bg-success/10 text-success' : 'bg-amber-500/10 text-amber-500')}>
                {p.status === 'PAID' ? 'Pago' : 'Processando'}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </motion.div>
  );
}
