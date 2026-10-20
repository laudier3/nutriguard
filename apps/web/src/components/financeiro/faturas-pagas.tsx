'use client';

/**
 * Faturas pagas — preservadas mesmo após o cancelamento da assinatura,
 * cada uma com número, valor, datas e comprovante (PDF/link).
 */

import { FileText, Download } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';
import { methodLabel, formatDate } from './shared';

export function FaturasPagasTab({ data }: { data: any[] | null }) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Nenhuma fatura paga"
        description="As faturas pagas da sua assinatura aparecem aqui, com comprovante para download."
      />
    );
  }

  return (
    <div className="space-y-3">
      {data.map((inv) => (
        <Card key={inv.id}>
          <CardContent className="p-4">
            {/* Desktop */}
            <div className="hidden md:flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-success/10 shrink-0">
                  <FileText className="h-5 w-5 text-success" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{inv.number}</p>
                  <p className="text-xs text-muted-foreground truncate">{inv.description}</p>
                </div>
              </div>
              <div className="flex items-center gap-6 text-sm">
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Emitida em</p>
                  <p className="font-medium text-foreground">{formatDate(inv.issuedAt)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Paga em</p>
                  <p className="font-medium text-foreground">{formatDate(inv.paidAt)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Método</p>
                  <p className="font-medium text-foreground">{methodLabel(inv.method)}</p>
                </div>
                <div className="text-right w-28">
                  <p className="text-xs text-muted-foreground">Valor</p>
                  <p className="font-bold text-foreground">{formatCurrency(inv.amount)}</p>
                </div>
                {inv.pdfUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={inv.pdfUrl} target="_blank" rel="noopener noreferrer">
                      <Download className="h-4 w-4 mr-1.5" /> Comprovante
                    </a>
                  </Button>
                )}
              </div>
            </div>

            {/* Mobile */}
            <div className="md:hidden space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">{inv.number}</p>
                <span className="text-sm font-bold text-foreground">{formatCurrency(inv.amount)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {inv.description} · {methodLabel(inv.method)}
              </p>
              <p className="text-xs text-muted-foreground">
                Emitida {formatDate(inv.issuedAt)} · Paga {formatDate(inv.paidAt)}
              </p>
              {inv.pdfUrl && (
                <Button variant="outline" size="sm" asChild className="w-full">
                  <a href={inv.pdfUrl} target="_blank" rel="noopener noreferrer">
                    <Download className="h-4 w-4 mr-1.5" /> Baixar comprovante
                  </a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
