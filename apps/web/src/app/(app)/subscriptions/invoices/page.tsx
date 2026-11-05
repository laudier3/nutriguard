'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Download, FileText, CheckCircle2, Clock, CreditCard, Loader2, AlertCircle, RefreshCw, ChevronDown, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { subscriptionsApi } from '@/lib/api-services';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

/** Quebra transparente da fatura: plano + assentos extras (se houver). */
function InvoiceBreakdown({ breakdown }: { breakdown: any }) {
  if (!breakdown) return null;
  const items: any[] = Array.isArray(breakdown.items) ? breakdown.items : [];
  if (!items.length) return null;
  return (
    <div className="mt-3 w-full rounded-lg bg-muted/50 p-3 space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Composição da fatura</p>
      {items.map((item: any, i: number) => (
        <div key={i} className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground flex items-center gap-1.5">
            {item.kind === 'seat' && <Users className="h-3.5 w-3.5" />}
            {item.description || 'Item'}
            {item.quantity > 1 && <span className="text-muted-foreground/70">× {item.quantity}</span>}
          </span>
          <span className="font-medium text-foreground">{formatCurrency(item.amount ?? 0)}</span>
        </div>
      ))}
      {typeof breakdown.seatsQuantity === 'number' && breakdown.seatsQuantity > 0 && (
        <div className="flex items-center justify-between text-xs pt-1 border-t border-border/60">
          <span className="text-muted-foreground">
            Assentos extras: {breakdown.seatsQuantity} × {formatCurrency(breakdown.seatUnitPrice ?? 0)}
          </span>
          <span className="font-semibold text-foreground">{formatCurrency(breakdown.seatsAmount ?? 0)}</span>
        </div>
      )}
    </div>
  );
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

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

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Histórico de Faturas</h2>
        <p className="text-muted-foreground mt-1">Todas as suas faturas e recibos, com a composição de cada cobrança</p>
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
              invoices.map((inv) => {
                const isExpanded = expanded.has(inv.id);
                const hasBreakdown = !!inv.breakdown && Array.isArray(inv.breakdown.items) && inv.breakdown.items.length > 0;
                return (
                  <div key={inv.id} className="rounded-lg hover:bg-muted/50 transition-colors">
                    <div className="flex items-center justify-between p-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={cn('flex items-center justify-center w-10 h-10 rounded-lg shrink-0', inv.status === 'PAID' ? 'bg-success/10' : 'bg-amber-500/10')}>
                          {inv.status === 'PAID' ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Clock className="h-5 w-5 text-amber-500" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{inv.number}</p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>Venc: {inv.dueDate ? formatDate(inv.dueDate) : '—'}</span>
                            {inv.paidAt && <><span>·</span><span>Pago: {formatDate(inv.paidAt)}</span></>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground">{inv.amount > 0 ? formatCurrency(inv.amount) : 'Grátis'}</span>
                        {hasBreakdown && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => toggle(inv.id)} aria-label="Ver composição">
                            <ChevronDown className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-180')} />
                          </Button>
                        )}
                        {inv.pdfUrl && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => window.open(inv.pdfUrl, '_blank')}>
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {isExpanded && <InvoiceBreakdown breakdown={inv.breakdown} />}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
