'use client';

import { motion } from 'framer-motion';
import { Download, FileText, CheckCircle2, Clock, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

const invoicesList = [
  { id: '1', number: 'INV-2026-00042', amount: 247.00, dueDate: '2026-08-15', paidAt: '2026-08-14', status: 'paid', method: 'PIX' },
  { id: '2', number: 'INV-2026-00028', amount: 247.00, dueDate: '2026-07-15', paidAt: '2026-07-14', status: 'paid', method: 'Cartão de Crédito' },
  { id: '3', number: 'INV-2026-00014', amount: 247.00, dueDate: '2026-06-15', paidAt: '2026-06-15', status: 'paid', method: 'Boleto' },
  { id: '4', number: 'INV-2026-00007', amount: 97.00, dueDate: '2026-05-15', paidAt: '2026-05-14', status: 'paid', method: 'PIX' },
  { id: '5', number: 'INV-2026-00001', amount: 0, dueDate: '2026-04-15', paidAt: '2026-04-15', status: 'paid', method: 'Trial' },
];

export default function InvoicesPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Histórico de Faturas</h2>
        <p className="text-muted-foreground mt-1">Todas as suas faturas e recibos</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Faturas</CardTitle>
          <CardDescription>{invoicesList.length} faturas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {invoicesList.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className={cn('flex items-center justify-center w-10 h-10 rounded-lg', inv.status === 'paid' ? 'bg-success/10' : 'bg-amber-500/10')}>
                  {inv.status === 'paid' ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Clock className="h-5 w-5 text-amber-500" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{inv.number}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Venc: {formatDate(inv.dueDate)}</span>
                    <span>·</span>
                    <span>Pago: {formatDate(inv.paidAt)}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1"><CreditCard className="h-3 w-3" /> {inv.method}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-foreground">{inv.amount > 0 ? formatCurrency(inv.amount) : 'Grátis'}</span>
                <Button variant="ghost" size="icon" className="h-8 w-8"><Download className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </motion.div>
  );
}
