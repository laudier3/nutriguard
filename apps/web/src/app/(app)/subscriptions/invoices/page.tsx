'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Download, FileText, CheckCircle2, Clock, CreditCard, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { subscriptionsApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await subscriptionsApi.getInvoices();
      setInvoices(data.data || data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar faturas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchInvoices(); }, [fetchInvoices]);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Histórico de Faturas</h2>
        <p className="text-muted-foreground mt-1">Todas as suas faturas e recibos</p>
      </div>

      {loading && <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}

      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div><p className="text-sm font-medium text-destructive">Erro ao carregar</p><p className="text-sm text-muted-foreground">{error}</p></div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchInvoices}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && (
        <Card>
          <CardHeader><CardTitle>Faturas</CardTitle><CardDescription>{invoices.length} faturas</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {invoices.length === 0 ? (
              <div className="flex flex-col items-center text-center py-8">
                <FileText className="h-10 w-10 text-muted-foreground mb-3" />
                <p className="text-sm font-medium">Nenhuma fatura encontrada</p>
                <p className="text-sm text-muted-foreground mt-1">As faturas aparecerão aqui após a primeira cobrança.</p>
              </div>
            ) : (
              invoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className={cn('flex items-center justify-center w-10 h-10 rounded-lg', inv.status === 'PAID' ? 'bg-success/10' : 'bg-amber-500/10')}>
                      {inv.status === 'PAID' ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Clock className="h-5 w-5 text-amber-500" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{inv.number}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>Venc: {inv.dueDate ? formatDate(inv.dueDate) : '—'}</span>
                        {inv.paidAt && <><span>·</span><span>Pago: {formatDate(inv.paidAt)}</span></>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-foreground">{inv.amount > 0 ? formatCurrency(inv.amount) : 'Grátis'}</span>
                    {inv.pdfUrl && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => window.open(inv.pdfUrl, '_blank')}>
                        <Download className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
