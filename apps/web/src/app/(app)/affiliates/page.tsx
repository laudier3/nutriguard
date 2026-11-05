'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Link as LinkIcon, Copy, TrendingUp, DollarSign,
  MousePointer, CheckCircle2, Wallet, QrCode,
  Loader2, AlertCircle, RefreshCw, PiggyBank, Send, Ban, Share2, Mail, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  WhatsAppIcon, FacebookIcon, InstagramIcon, XIcon, LinkedInIcon, TelegramIcon,
} from '@/components/shared/social-icons';
import { cn, formatCurrency } from '@/lib/utils';
import { affiliatesApi } from '@/lib/api-services';
import { toast } from 'sonner';

// Comissão padrão (% sobre o valor da fatura paga) quando o afiliado não
// tem taxa configurada — a taxa REAL vem do backend no dashboard.
const AFFILIATE_DEFAULT_RATE = 10;

// Regra dos 37 dias: pending = aguardando o período de retenção;
// released = liberada (disponível para saque); paid = sacada; cancelled = bloqueada.
const conversionStatusLabel = (status?: string) =>
  status === 'released' ? 'Liberada'
  : status === 'paid' ? 'Paga'
  : status === 'cancelled' ? 'Cancelada'
  : 'Aguardando 37 dias';

const conversionStatusColor = (status?: string) =>
  status === 'released' || status === 'paid' ? 'text-success'
  : status === 'cancelled' ? 'text-destructive'
  : 'text-amber-500';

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
  const [emailOpen, setEmailOpen] = useState(false);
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

  // ---------------------------------------------------------------------
  // Compartilhamento — WhatsApp/redes com texto rico; o preview (imagem
  // + título) vem das meta tags OG da página de cadastro.
  // ---------------------------------------------------------------------

  const shareText = () =>
    `🌿 NutriGuards — Gestão de Segurança Alimentar\n\nInspeções sanitárias, checklists, POP/BPF, rotulagem e muito mais. Teste grátis: ${affiliate.link}`;

  const shareWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText())}`, '_blank');
  };

  const shareFacebook = () => {
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(affiliate.link)}`, '_blank');
  };

  const shareX = () => {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}`, '_blank');
  };

  const shareLinkedIn = () => {
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(affiliate.link)}`, '_blank');
  };

  const shareTelegram = () => {
    window.open(`https://t.me/share/url?url=${encodeURIComponent(affiliate.link)}&text=${encodeURIComponent(shareText())}`, '_blank');
  };

  // Instagram não tem URL de compartilhamento web — no celular abre a
  // folha nativa (com opção Instagram); no desktop copia para bio/stories.
  const shareInstagram = async () => {
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      try {
        await navigator.share({ title: 'NutriGuards', text: shareText(), url: affiliate.link });
        return;
      } catch { /* usuário cancelou a folha nativa */ }
    }
    navigator.clipboard.writeText(affiliate.link);
    toast.success('Link copiado! Cole na bio ou nos stories do Instagram.');
  };

  // Menu nativo do sistema (inclui Instagram, Gmail e outros apps)
  const shareNative = async () => {
    if (typeof navigator === 'undefined' || !(navigator as any).share) return;
    try {
      await navigator.share({ title: 'NutriGuards', text: shareText(), url: affiliate.link });
    } catch { /* usuário cancelou */ }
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

  // Taxa de comissão REAL configurada para este afiliado (padrão 10%)
  const commissionRate =
    typeof affiliate?.commissionRate === 'number' && affiliate.commissionRate >= 0
      ? affiliate.commissionRate
      : AFFILIATE_DEFAULT_RATE;
  const referredUsers: any[] = affiliate?.referredUsers ?? [];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Afiliados</h1>
        <p className="text-muted-foreground mt-1">
          Indique clientes e ganhe{' '}
          <span className="font-semibold text-primary">{commissionRate}%</span>{' '}
          de comissão sobre cada plano pago ativado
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
              { label: 'Indicações', value: affiliate.stats?.totalReferrals ?? 0, icon: Users, color: 'text-cyan-600', bg: 'bg-cyan-500/10' },
              { label: 'Compraram plano', value: affiliate.stats?.clientsWithPlans ?? 0, icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10' },
              { label: 'Taxa Conv.', value: affiliate.stats?.conversionRate ?? '0%', icon: TrendingUp, color: 'text-violet-500', bg: 'bg-violet-500/10' },
            ].map((s) => (
              <Card key={s.label}><CardContent className="p-4 text-center">
                <div className={cn('inline-flex items-center justify-center w-8 h-8 rounded-lg mb-2', s.bg)}><s.icon className={cn('h-4 w-4', s.color)} /></div>
                <p className="text-xl font-bold text-foreground">{s.value}</p><p className="text-xs text-muted-foreground">{s.label}</p>
              </CardContent></Card>
            ))}
          </div>

          {/* Regra dos 37 dias — comissões por estágio */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              {
                label: 'Aguardando 37 dias',
                count: affiliate.stats?.conversionsAwaiting37d ?? 0,
                amount: affiliate.stats?.awaitingAmount ?? 0,
                color: 'text-amber-500', bg: 'bg-amber-500/10',
              },
              {
                label: 'Liberadas (saldo)',
                count: affiliate.stats?.commissionsReleased ?? 0,
                amount: affiliate.stats?.releasedAmount ?? 0,
                color: 'text-success', bg: 'bg-success/10',
              },
              {
                label: 'Pagas (sacadas)',
                count: affiliate.stats?.commissionsPaid ?? 0,
                amount: affiliate.stats?.paidAmount ?? 0,
                color: 'text-emerald-600', bg: 'bg-emerald-500/10',
              },
              {
                label: 'Canceladas',
                count: affiliate.stats?.commissionsCancelled ?? 0,
                amount: affiliate.stats?.cancelledAmount ?? 0,
                color: 'text-destructive', bg: 'bg-destructive/10',
              },
            ].map((s) => (
              <Card key={s.label}><CardContent className="p-4 text-center">
                <div className={cn('inline-flex items-center justify-center w-8 h-8 rounded-lg mb-2', s.bg)}><DollarSign className={cn('h-4 w-4', s.color)} /></div>
                <p className="text-xl font-bold text-foreground">{s.count}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className={cn('text-sm font-semibold mt-1', s.color)}>{formatCurrency(s.amount)}</p>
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
                <CardDescription>Compartilhe e ganhe {commissionRate}% de comissão por indicação</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 mb-3">
                  <code className="flex-1 text-xs text-foreground truncate">{affiliate.link}</code>
                  <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0" onClick={copyLink}><Copy className="h-4 w-4" /></Button>
                </div>
                <Button variant="outline" size="sm" className="w-full" onClick={copyLink}><Copy className="h-4 w-4 mr-2" />Copiar Link</Button>
              </CardContent>
            </Card>
          </div>

          {/* Compartilhar — botões com ícones coloridos das plataformas */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Share2 className="h-5 w-5 text-primary" /> Compartilhar seu link</CardTitle>
              <CardDescription>Envie por email, WhatsApp ou redes sociais e ganhe {commissionRate}% de comissão por cada cliente que ativar um plano pago</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-4 sm:grid-cols-8">
                <ShareButton label="WhatsApp" onClick={shareWhatsApp} className="bg-[#25D366]"><WhatsAppIcon className="h-5 w-5" /></ShareButton>
                <ShareButton label="Facebook" onClick={shareFacebook} className="bg-[#1877F2]"><FacebookIcon className="h-5 w-5" /></ShareButton>
                <ShareButton label="Instagram" onClick={shareInstagram} className="bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7]"><InstagramIcon className="h-5 w-5" /></ShareButton>
                <ShareButton label="X" onClick={shareX} className="bg-zinc-900"><XIcon className="h-4 w-4" /></ShareButton>
                <ShareButton label="LinkedIn" onClick={shareLinkedIn} className="bg-[#0A66C2]"><LinkedInIcon className="h-5 w-5" /></ShareButton>
                <ShareButton label="Telegram" onClick={shareTelegram} className="bg-[#229ED9]"><TelegramIcon className="h-5 w-5" /></ShareButton>
                <ShareButton label="Email" onClick={() => setEmailOpen(true)} className="bg-[#059669]"><Mail className="h-5 w-5" /></ShareButton>
                <ShareButton label="Copiar" onClick={copyLink} className="bg-zinc-500"><Copy className="h-5 w-5" /></ShareButton>
              </div>
              {typeof navigator !== 'undefined' && (navigator as any).share && (
                <Button variant="outline" size="sm" className="mt-4 w-full" onClick={shareNative}>
                  <Share2 className="h-4 w-4 mr-2" />Mais opções (menu nativo do aparelho)
                </Button>
              )}
            </CardContent>
          </Card>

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

          {/* Clientes indicados — cadastro, plano contratado e status da conversão */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Clientes Indicados</CardTitle>
              <CardDescription>Quem se cadastrou com o seu link, o plano contratado e a comissão</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {referredUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Nenhum cliente indicado ainda. Compartilhe seu link para começar!
                </p>
              ) : referredUsers.map((u: any) => {
                const sub = u.company?.subscriptions?.[0];
                const conversion = sub?.affiliateConversions?.[0];
                return (
                  <div key={u.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex items-center justify-center w-9 h-9 rounded-full bg-primary/10 text-primary text-sm font-semibold flex-shrink-0">
                        {(u.name || u.email || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{u.name || '—'}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {u.email} · {new Date(u.createdAt).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      {conversion ? (
                        <>
                          <p className="text-sm font-bold text-success">+{formatCurrency(conversion.commission)}</p>
                          <p className={cn('text-xs', conversionStatusColor(conversion.status))}>
                            {conversionStatusLabel(conversion.status)}
                          </p>
                          {conversion.status === 'pending' && conversion.releaseDueAt && (
                            <p className="text-[11px] text-muted-foreground">
                              Libera em {new Date(conversion.releaseDueAt).toLocaleDateString('pt-BR')}
                            </p>
                          )}
                          {conversion.status === 'released' && conversion.releasedAt && (
                            <p className="text-[11px] text-muted-foreground">
                              Liberada em {new Date(conversion.releasedAt).toLocaleDateString('pt-BR')}
                            </p>
                          )}
                          {conversion.status === 'cancelled' && conversion.cancelledReason && (
                            <p className="text-[11px] text-muted-foreground">{conversion.cancelledReason}</p>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {sub ? `Plano: ${sub.plan?.name ?? '—'} (${sub.status === 'TRIALING' ? 'em teste' : sub.status})` : 'Sem plano contratado'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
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
                      <p className="text-xs text-muted-foreground">
                        {new Date(c.convertedAt).toLocaleDateString('pt-BR')}
                        {typeof c.commissionRate === 'number' && c.commissionRate > 0 && (
                          <> · {c.commissionRate}% de comissão</>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-success">+{formatCurrency(c.commission)}</p>
                    <p className={cn('text-xs', conversionStatusColor(c.status))}>
                      {conversionStatusLabel(c.status)}
                    </p>
                    {c.status === 'pending' && c.releaseDueAt && (
                      <p className="text-[11px] text-muted-foreground">
                        Libera em {new Date(c.releaseDueAt).toLocaleDateString('pt-BR')}
                      </p>
                    )}
                    {c.status === 'released' && c.releasedAt && (
                      <p className="text-[11px] text-muted-foreground">
                        Liberada em {new Date(c.releasedAt).toLocaleDateString('pt-BR')}
                      </p>
                    )}
                    {c.status === 'cancelled' && c.cancelledReason && (
                      <p className="text-[11px] text-muted-foreground">{c.cancelledReason}</p>
                    )}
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

      {/* Email share dialog */}
      <EmailShareDialog
        open={emailOpen}
        onOpenChange={setEmailOpen}
        link={affiliate?.link}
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

// Botão de compartilhamento — ícone branco sobre o círculo colorido da
// plataforma (cores oficiais de cada marca).
function ShareButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className="group flex flex-col items-center gap-1.5">
      <span className={cn('flex h-11 w-11 items-center justify-center rounded-full text-white shadow-sm transition-transform group-hover:scale-110 group-active:scale-95', className)}>
        {children}
      </span>
      <span className="text-[10px] text-muted-foreground group-hover:text-foreground transition-colors">{label}</span>
    </button>
  );
}

// Convite por email — a API envia um email profissional com a imagem da
// marca, os detalhes da plataforma e o link do afiliado (mailto não
// carrega nada disso).
function EmailShareDialog({
  open,
  onOpenChange,
  link,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  link?: string;
}) {
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim());

  useEffect(() => {
    if (open) { setTo(''); setMessage(''); setSending(false); }
  }, [open]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOk) {
      toast.error('Informe um email válido');
      return;
    }
    setSending(true);
    try {
      await affiliatesApi.shareEmail({ to: to.trim(), message: message.trim() || undefined });
      toast.success('Convite enviado com imagem e detalhes da plataforma!');
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar o email');
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Mail className="h-5 w-5 text-primary" /> Enviar convite por email</DialogTitle>
          <DialogDescription>
            O destinatário recebe um email profissional com a imagem da marca, os detalhes da plataforma e o seu link.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border overflow-hidden mb-4">
          <div className="gradient-brand flex h-10 items-center justify-center text-sm font-bold text-white">🌿 NutriGuards · Convite especial</div>
          <img src="/nutris-og.jpg" alt="Prévia do email de convite" className="w-full aspect-[16/9] object-cover" />
          <p className="px-3 py-2 text-xs text-muted-foreground">… mais os detalhes da plataforma e o botão com o seu link.</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <Input
            label="Email do destinatário"
            type="email"
            placeholder="amigo@email.com"
            icon={<Mail className="h-4 w-4" />}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <div className="w-full">
            <label className="mb-1.5 block text-sm font-medium text-foreground">Mensagem pessoal (opcional)</label>
            <textarea
              rows={3}
              maxLength={500}
              placeholder="Ex.: Recomendo muito essa plataforma!"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200"
              disabled={sending}
            />
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancelar</Button>
            <Button type="submit" variant="gradient" loading={sending} disabled={!emailOk || !link}><Send className="h-4 w-4 mr-2" />Enviar convite</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
