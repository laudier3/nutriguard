'use client';

/**
 * Meu Financeiro — a área de cobrança do cliente com dados REAIS do backend:
 * resumo, transações, faturas pagas, próximas cobranças, atraso e assinatura.
 */

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Wallet, Receipt, FileText, CalendarClock, AlertTriangle, CreditCard, Loader2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState } from '@/components/ui/error-state';
import { subscriptionsApi } from '@/lib/api-services';
import { ResumoTab } from '@/components/financeiro/resumo';
import { TransacoesTab } from '@/components/financeiro/transacoes';
import { FaturasPagasTab } from '@/components/financeiro/faturas-pagas';
import { ProximasTab } from '@/components/financeiro/proximas';
import { AtrasadasTab } from '@/components/financeiro/atrasadas';
import { AssinaturaTab } from '@/components/financeiro/assinatura';
import { RegularizeModal } from '@/components/financeiro/regularize-modal';

export default function FinanceiroPage() {
  const [tab, setTab] = useState('resumo');
  const [summary, setSummary] = useState<any>(null);
  const [paidInvoices, setPaidInvoices] = useState<any[] | null>(null);
  const [openInvoices, setOpenInvoices] = useState<any>(null);
  const [overdue, setOverdue] = useState<any[] | null>(null);
  const [details, setDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regularizeInvoice, setRegularizeInvoice] = useState<{ id: string; number: string; amount: number } | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [s, p, o, v, d] = await Promise.all([
        subscriptionsApi.getFinanceSummary(),
        subscriptionsApi.getPaidInvoices(),
        subscriptionsApi.getOpenInvoices(),
        subscriptionsApi.getOverdueInvoices(),
        subscriptionsApi.getFinanceDetails(),
      ]);
      setSummary(s.data);
      setPaidInvoices(p.data);
      setOpenInvoices(o.data);
      setOverdue(v.data);
      setDetails(d.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível carregar seus dados financeiros.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error) {
    return <ErrorState title="Erro ao carregar" message={error} onRetry={fetchAll} />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Meu Financeiro</h1>
        <p className="text-muted-foreground mt-1">
          Pagamentos, faturas e sua assinatura — tudo em um só lugar, com dados reais.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto justify-start gap-1">
          <TabsTrigger value="resumo"><Wallet className="h-4 w-4 mr-1.5 text-emerald-500" />Resumo</TabsTrigger>
          <TabsTrigger value="transacoes"><Receipt className="h-4 w-4 mr-1.5 text-blue-500" />Transações</TabsTrigger>
          <TabsTrigger value="faturas"><FileText className="h-4 w-4 mr-1.5 text-violet-500" />Faturas pagas</TabsTrigger>
          <TabsTrigger value="proximas"><CalendarClock className="h-4 w-4 mr-1.5 text-cyan-500" />Próximas cobranças</TabsTrigger>
          <TabsTrigger value="atrasadas">
            <AlertTriangle className="h-4 w-4 mr-1.5 text-amber-500" />Em atraso
            {(overdue ?? []).length > 0 && (
              <span className="ml-1.5 rounded-full bg-destructive text-destructive-foreground text-[10px] px-1.5 py-0.5">
                {(overdue ?? []).length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="assinatura"><CreditCard className="h-4 w-4 mr-1.5 text-rose-500" />Assinatura</TabsTrigger>
        </TabsList>

        <TabsContent value="resumo">
          <ResumoTab data={summary} onGoTo={setTab} />
        </TabsContent>
        <TabsContent value="transacoes">
          <TransacoesTab />
        </TabsContent>
        <TabsContent value="faturas">
          <FaturasPagasTab data={paidInvoices} />
        </TabsContent>
        <TabsContent value="proximas">
          <ProximasTab data={openInvoices} onRegularize={setRegularizeInvoice} />
        </TabsContent>
        <TabsContent value="atrasadas">
          <AtrasadasTab data={overdue} onRegularize={setRegularizeInvoice} />
        </TabsContent>
        <TabsContent value="assinatura">
          <AssinaturaTab data={details} onRefresh={fetchAll} />
        </TabsContent>
      </Tabs>

      <RegularizeModal
        invoice={regularizeInvoice}
        onClose={() => setRegularizeInvoice(null)}
        onPaid={fetchAll}
      />
    </motion.div>
  );
}
