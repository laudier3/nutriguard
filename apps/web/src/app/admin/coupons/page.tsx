'use client';

import { motion } from 'framer-motion';
import { Tag, Percent, Plus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const mockCoupons = [
  { code: 'BOASVINDAS', discount: '20%', type: 'percent', usage: 45, maxUsage: 100, active: true },
  { code: 'ANUAL10', discount: 'R$ 10', type: 'fixed', usage: 12, maxUsage: 50, active: true },
  { code: 'BLACKFRIDAY', discount: '30%', type: 'percent', usage: 0, maxUsage: 200, active: false },
];

export default function AdminCouponsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Cupons</h2>
          <p className="text-muted-foreground mt-1">Gerenciar cupons de desconto</p>
        </div>
        <Button size="sm"><Plus className="h-4 w-4 mr-2" />Novo Cupom</Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              <th className="text-left p-4 font-medium text-muted-foreground">Código</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Desconto</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Uso</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
            </tr></thead>
            <tbody>
              {mockCoupons.map((coupon) => (
                <tr key={coupon.code} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="p-4"><span className="font-mono font-medium bg-muted px-2 py-1 rounded text-xs">{coupon.code}</span></td>
                  <td className="p-4">
                    <div className="flex items-center gap-1.5">
                      {coupon.type === 'percent' ? <Percent className="h-4 w-4 text-muted-foreground" /> : <Tag className="h-4 w-4 text-muted-foreground" />}
                      <span>{coupon.discount}</span>
                    </div>
                  </td>
                  <td className="p-4 text-muted-foreground">{coupon.usage} / {coupon.maxUsage}</td>
                  <td className="p-4">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${coupon.active ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-500/10 text-slate-500'}`}>
                      {coupon.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm">Editar</Button>
                      <Button variant="outline" size="sm">{coupon.active ? 'Desativar' : 'Ativar'}</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
