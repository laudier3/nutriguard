'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Link as LinkIcon, Copy, TrendingUp, DollarSign,
  MousePointer, CheckCircle2, Wallet, QrCode,
  Loader2, AlertCircle, RefreshCw, PiggyBank, Send, Ban,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { cn, formatCurrency } from '@/lib/utils';
import { affiliatesApi } from '@/lib/api-services';
import { toast } from 'sonner';

const AFFILIATE_FIXED_COMMISSION = 50; // R$ 50 por indicação

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

const pixSchema = z.object({
  pixKey: z.string().min(3, 'Informe sua chave PIX'),
});

type PixForm = z.infer<typeof pixSchema>;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function AffiliatesPage() {
  const [affiliate, setAffiliate] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [pixOpen, setPixOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await affiliatesApi.getDashboard();
      setAffiliate(data);
      if (data.status === 'APPROVED') {
        const [comm, pays] = await Promise.all([
          affiliatesApi.getCommissions(),
          affiliatesApi.getPayouts(),
        ]);
        setCommissions(comm.data);
        setPayouts(pays.data);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const copyLink = () => {
    navigator.clipboard.writeText(affiliate.link);
    toast.success('Link copiado!');
  };

  const requestWithdraw = async () => {
    const amount = parseFloat(withdrawAmount.replace(',', '.'));
    if (!amount || isNaN(amount)) {
      toast.error('Informe um valor válido');
      return;
    }
    setActionLoading(true);
    try {
      await affiliatesApi.withdraw({ amount });
      toast.success('Saque solicitado com sucesso!');
      setWithdrawOpen(false);
      setWithdrawAmount('');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao solicitar saque');
    } finally {
      setActionLoading(false);
    }
  };

  const shareWhatsApp = () => {
    const text = encodeURIComponent(`Conheça o NutriGuards e ganhe descontos: ${affiliate.link}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  const shareEmail = () => {
    window.location.href = `mailto:?subject=NutriGuards&body=${encodeURIComponent(`Conheça o NutriGuards: ${affiliate.link}`)}`;
  };

  // ---------------------------------------------------------------------
  // Loading / error
  // ---------------------------------------------------------------------

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error) {
    return (
      <Card className="border-destructive/50 bg-destructive/5">
        <CardContent className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <div><p className="text-sm font-medium text-destructive">Erro ao carregar</p><p className="text-sm text-muted-foreground">{error}</p></div>
          </div>
          <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Afiliados</h1>
        <p className="text-muted-foreground mt-1">
          Indique clientes e ganhe <span className="font-semibold text-primary">{formatCurrency(AFFILIATE_FIXED_COMMISSION)}</span> por cada um que ativar um plano pago
        </p>
      </div>

      {affiliate?.status === 'REJECTED' ? (
        <StatusCard
          icon={<Ban className="h-6 w-6 text-destructive" />}
          title="Participação rejeitada"
          description="Sua participação no programa de afiliados não foi aprovada. Entre em contato com o suporte para mais informações."
        />
      ) : affiliate?.status === 'SUSPENDED' ? (
        <StatusCard
          icon={<Ban className="h-6 w-6 text-destructive" />}
          title="Conta suspensa"
          description="Sua conta de afiliado está suspensa. Entre em contato com o suporte para mais informações."
        />
      ) : affiliate ? (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Cliques', value: affiliate.stats?.clicksCount ?? 0, icon: MousePointer, color: 'text-blue-500', bg: 'bg-blue-500/10' },
              { label: 'Conversões', value: affiliate.stats?.conversionsCount ?? 0, icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10' },
              { label: 'Taxa Conv.', value: affiliate.stats?.conversionRate ?? '0%', icon: TrendingUp, color: 'text-violet-500', bg: 'bg-violet-500/10' },
              { label: 'Comissão', value: `+${formatCurrency(AFFILIATE_FIXED_COMMISSION)}`, icon: DollarSign, color: 'text-amber-500', bg: 'bg-amber-500/10' },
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
                <Button variant="gradient" className="w-full" onClick={() => setWithdrawOpen(true)} disabled={affiliate.balance < 50}>
                  <DollarSign className="h-4 w-4 mr-2" /> Solicitar Saque
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-2">Mínimo: R$ 50,00</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><LinkIcon className="h-5 w-5 text-primary" /> Seu Link</CardTitle>
                <CardDescription>Compartilhe e ganhe {formatCurrency(AFFILIATE_FIXED_COMMISSION)} por indicação</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 mb-3">
                  <code className="flex-1 text-xs text-foreground truncate">{affiliate.link}</code>
                  <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0" onClick={copyLink}><Copy className="h-4 w-4" /></Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="outline" size="sm" className="text-xs" onClick={copyLink}>Copiar Link</Button>
                  <Button variant="outline" size="sm" className="text-xs" onClick={shareWhatsApp}>WhatsApp</Button>
                  <Button variant="outline" size="sm" className="text-xs" onClick={shareEmail}>Email</Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* PIX key */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5 text-primary" /> Chave PIX</CardTitle>
              <Button variant="outline" size="sm" onClick={() => setPixOpen(true)}>Editar</Button>
            </CardHeader>
            <CardContent className="text-sm">
              {affiliate.pixKey ? (
                <p className="text-foreground">{affiliate.pixKey}</p>
              ) : (
                <p className="text-muted-foreground">Cadastre sua chave PIX para receber seus ganhos.</p>
              )}
            </CardContent>
          </Card>

          {/* Recent commissions */}
          <Card>
            <CardHeader><CardTitle>Comissões Recentes</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {commissions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Nenhuma comissão ainda. Compartilhe seu link para começar!</p>
              ) : commissions.map((c: any) => (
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
                    <p className={cn('text-xs', c.status === 'approved' ? 'text-amber-500' : c.status === 'paid' ? 'text-success' : 'text-muted-foreground')}>
                      {c.status === 'approved' ? 'Aguardando saque' : c.status === 'paid' ? 'Pago' : 'Pendente'}
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Payouts */}
          <Card>
            <CardHeader><CardTitle>Saques</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {payouts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Nenhum saque solicitado.</p>
              ) : payouts.map((p: any) => (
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
                  <span className={cn('text-xs px-2 py-0.5 rounded-full',
                    p.status === 'PAID' ? 'bg-success/10 text-success' :
                    p.status === 'REJECTED' ? 'bg-destructive/10 text-destructive' : 'bg-amber-500/10 text-amber-500')}>
                    {p.status === 'PAID' ? 'Pago' : p.status === 'REJECTED' ? 'Rejeitado' : 'Processando'}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* Withdraw dialog */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><PiggyBank className="h-5 w-5 text-primary" /> Solicitar Saque</DialogTitle>
            <DialogDescription>
              Saldo disponível: {formatCurrency(affiliate?.balance ?? 0)} · Mínimo: R$ 50,00
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              label="Valor (R$)"
              placeholder="50,00"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">O valor será enviado para a chave PIX cadastrada.</p>
          </div>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setWithdrawOpen(false)} disabled={actionLoading}>Cancelar</Button>
            <Button variant="gradient" onClick={requestWithdraw} loading={actionLoading}><Send className="h-4 w-4 mr-2" />Solicitar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PIX key dialog */}
      <PixDialog
        open={pixOpen}
        onOpenChange={setPixOpen}
        initialPixKey={affiliate?.pixKey}
        onSaved={() => { setPixOpen(false); fetchData(); }}
      />
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatusCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <Card>
      <CardContent className="p-12 flex flex-col items-center text-center">
        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-muted mb-4">{icon}</div>
        <p className="text-base font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground mt-2 max-w-md">{description}</p>
      </CardContent>
    </Card>
  );
}

function PixDialog({
  open,
  onOpenChange,
  initialPixKey,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialPixKey?: string | null;
  onSaved: () => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<PixForm>({ resolver: zodResolver(pixSchema) });

  useEffect(() => {
    if (open) reset({ pixKey: initialPixKey ?? '' });
  }, [open, reset, initialPixKey]);

  const [saving, setSaving] = useState(false);

  const onSubmit = async (data: PixForm) => {
    setSaving(true);
    try {
      await affiliatesApi.updateBankData(data);
      toast.success('Chave PIX atualizada com sucesso!');
      onSaved();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar chave PIX');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><QrCode className="h-5 w-5 text-primary" /> Chave PIX</DialogTitle>
          <DialogDescription>Informe a chave PIX para receber seus ganhos.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Chave PIX"
            placeholder="CPF, email, telefone ou chave aleatória"
            icon={<QrCode className="h-4 w-4" />}
            error={errors.pixKey?.message}
            {...register('pixKey')}
          />
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" variant="gradient" loading={saving}>Salvar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
