'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, FileText, Download, Share2, Printer, Shield,
  CheckCircle2, AlertTriangle, XCircle, QrCode, Loader2,
  Building2, MapPin, CalendarDays, User, Clock, AlertCircle, RefreshCw, PenLine,
  Copy, X, Mail, Link2, Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { reportsApi } from '@/lib/api-services';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { normalizeContentBlocks } from '@/lib/report-images';
import { ReportImagesView } from '@/components/reports/report-images-view';
import { ReportImageMeta } from '@/components/reports/report-images-editor';
import { SignatureModal } from '@/components/reports/signature-modal';

// ── Share targets ──────────────────────────────────────────────────────────
interface ShareTarget {
  label: string;
  icon: any;
  color: string;
  getUrl: (shareUrl: string, title: string, description: string) => string;
}

const SHARE_TARGETS: ShareTarget[] = [
  {
    label: 'Copiar Link',
    icon: Link2,
    color: 'bg-foreground/10 text-foreground',
    getUrl: () => '',
  },
  {
    label: 'WhatsApp',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.626.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
      </svg>
    ),
    color: 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20',
    getUrl: (url, title) => `https://wa.me/?text=${encodeURIComponent(`${title} — ${url}`)}`,
  },
  {
    label: 'Email',
    icon: Mail,
    color: 'bg-blue-500/10 text-blue-600 hover:bg-blue-500/20',
    getUrl: (url, title, desc) => `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${desc}%0A%0A${url}`)}`,
  },
  {
    label: 'Telegram',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.161c-.18 1.897-.962 6.502-1.359 8.627-.168.9-.5 1.201-.82 1.23-.697.064-1.226-.46-1.901-.903-1.056-.692-1.653-1.123-2.678-1.799-1.185-.781-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.015-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.139-5.062 3.345-.479.329-.913.489-1.302.481-.428-.009-1.252-.242-1.865-.441-.751-.244-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.831-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635.099-.002.321.023.465.138.121.097.156.24.172.405z"/>
      </svg>
    ),
    color: 'bg-sky-500/10 text-sky-600 hover:bg-sky-500/20',
    getUrl: (url, title) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  {
    label: 'Twitter / X',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
      </svg>
    ),
    color: 'bg-neutral-500/10 text-neutral-600 hover:bg-neutral-500/20',
    getUrl: (url, title) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  {
    label: 'Facebook',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
      </svg>
    ),
    color: 'bg-blue-600/10 text-blue-600 hover:bg-blue-600/20',
    getUrl: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    label: 'LinkedIn',
    icon: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
      </svg>
    ),
    color: 'bg-blue-700/10 text-blue-700 hover:bg-blue-700/20',
    getUrl: (url, title) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
  },
];

export default function ReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [report, setReport] = useState<any>(null);
  const [imagesById, setImagesById] = useState<Record<string, ReportImageMeta>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [signOpen, setSignOpen] = useState(false);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data }, { data: images }] = await Promise.all([
        reportsApi.getById(id),
        reportsApi.getImages(id).catch(() => ({ data: [] })),
      ]);
      setReport(data);
      setImagesById(Object.fromEntries(images.map((img: ReportImageMeta) => [img.id, img])));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar relatório');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchReport(); }, [fetchReport]);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareTitle = report?.title || 'Relatório de Inspeção';
  const inspection = report?.inspection || {};
  const client = inspection.client || {};
  const shareDesc = `Relatório de inspeção — ${client.name || 'Cliente'} — Score: ${inspection.score != null ? Math.round(inspection.score) + '%' : 'N/A'}`;

  // ── PDF Download (PDF real gerado no backend e baixado via API) ────
  const handleDownload = async () => {
    setDownloading(true);
    try {
      await reportsApi.download(id, `relatorio-${report?.title?.replace(/\s+/g, '-') || id}.pdf`);
      toast.success('PDF baixado com sucesso!');
      // Recarrega o relatório para exibir o QR Code recém-gerado
      fetchReport();
    } catch (err: any) {
      toast.error('Erro ao gerar PDF: ' + (err?.response?.data?.message || 'Tente novamente em instantes.'));
    } finally {
      setDownloading(false);
    }
  };

  // ── Share ──────────────────────────────────────────────────────────
  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareDesc, url: shareUrl });
        return;
      } catch {
        // fall through to custom modal
      }
    }
    setShowShare(true);
  };

  const handleShareTarget = (target: ShareTarget) => {
    if (target.label === 'Copiar Link') {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopied(true);
        toast.success('Link copiado!');
        setTimeout(() => setCopied(false), 2000);
      });
      return;
    }
    const url = target.getUrl(shareUrl, shareTitle, shareDesc);
    window.open(url, '_blank', 'noopener,noreferrer');
    setShowShare(false);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl mx-auto py-10">
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex flex-col items-center text-center gap-4">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <div>
              <p className="text-sm font-medium text-destructive">Erro ao carregar relatório</p>
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={fetchReport}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
              <Button variant="ghost" size="sm" onClick={() => router.back()}><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  if (!report) return null;

  const score = inspection.score;

  return (
    <>
      {/* Print styles */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #printable-report, #printable-report * { visibility: visible; }
          #printable-report { position: absolute; left: 0; top: 0; width: 100%; padding: 0; }
          .no-print { display: none !important; }
          @page { margin: 15mm; size: A4; }
        }
      `}</style>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <Button variant="ghost" size="icon" className="flex-shrink-0" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push(`/reports/${id}/edit`)}>
              <Pencil className="h-4 w-4 mr-1.5" /> Editar
            </Button>
            <Button variant="outline" size="sm" onClick={handleShare}><Share2 className="h-4 w-4 mr-1.5" /> Compartilhar</Button>
            <Button variant="outline" size="sm" onClick={handlePrint}><Printer className="h-4 w-4 mr-1.5" /> Imprimir</Button>
            <Button variant="gradient" size="sm" onClick={handleDownload} disabled={downloading}>
              {downloading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
              Baixar PDF
            </Button>
          </div>
        </div>

        {/* Share modal */}
        <AnimatePresence>
          {showShare && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm no-print"
              onClick={() => setShowShare(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                className="bg-card border border-border rounded-2xl shadow-2xl p-6 w-full max-w-sm mx-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-foreground">Compartilhar Relatório</h3>
                  <button
                    onClick={() => setShowShare(false)}
                    className="flex items-center justify-center w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-muted/50 mb-4">
                  <p className="text-sm font-medium text-foreground truncate">{shareTitle}</p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{shareDesc}</p>
                </div>

                <div className="grid grid-cols-4 gap-3">
                  {SHARE_TARGETS.map((target) => {
                    const IconComponent = target.icon;
                    return (
                      <button
                        key={target.label}
                        onClick={() => handleShareTarget(target)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl transition-all hover:scale-105 active:scale-95"
                      >
                        <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl transition-colors', target.color)}>
                          {typeof IconComponent === 'function' ? <IconComponent /> : <IconComponent className="h-5 w-5" />}
                        </div>
                        <span className="text-xs text-muted-foreground text-center leading-tight">
                          {target.label === 'Copiar Link' && copied ? 'Copiado!' : target.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center gap-2 p-2 rounded-lg bg-muted/30 border border-border">
                  <input
                    readOnly
                    value={shareUrl}
                    className="flex-1 bg-transparent text-xs text-muted-foreground outline-none border-none"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                  <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText(shareUrl); toast.success('Link copiado!'); }}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Report content */}
        <div id="printable-report">
          <Card className="shadow-xl">
            <CardContent className="p-8 md:p-12">
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-8 border-b">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand flex-shrink-0">
                    <Shield className="h-6 w-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-foreground">NutriGuards</h2>
                    <p className="text-xs text-muted-foreground">Consultoria em Segurança Alimentar</p>
                  </div>
                </div>
                <div className="text-right ml-auto">
                  {/* Item 9: o título do relatório deve aparecer (não um cabeçalho fixo) */}
                  <h1 className="text-xl font-bold text-foreground">{report.title || 'Relatório de Inspeção'}</h1>
                  <p className="text-sm text-muted-foreground">Nº {report.id?.slice(0, 8).toUpperCase()}</p>
                </div>
              </div>

              {/* Info */}
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div>
                  <h3 className="text-sm font-semibold text-foreground mb-3">Dados do Estabelecimento</h3>
                  <div className="space-y-1.5 text-sm text-muted-foreground">
                    <p className="font-medium text-foreground">{client.name || '—'}</p>
                    {client.cnpj && <p>CNPJ: {client.cnpj}</p>}
                    {client.city && <p className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {client.city}{client.state ? `/${client.state}` : ''}</p>}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground mb-3">Dados da Inspeção</h3>
                  <div className="space-y-1.5 text-sm text-muted-foreground">
                    <p className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Data: {inspection.completedAt ? new Date(inspection.completedAt).toLocaleDateString('pt-BR') : '—'}</p>
                    <p className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> Inspetor: {inspection.inspector?.name || '—'}</p>
                    <p><Clock className="h-3.5 w-3.5 inline mr-1" />Status: {report.status === 'SIGNED' ? 'Assinado' : report.status === 'GENERATED' ? 'Gerado' : report.status === 'DRAFT' ? 'Rascunho' : report.status}</p>
                  </div>
                </div>
              </div>

              {/* Score */}
              {score != null && (
                <div className="text-center py-6 mb-8 bg-muted/30 rounded-xl">
                  <p className="text-sm text-muted-foreground mb-2">RESULTADO DA INSPEÇÃO</p>
                  <span className={cn('text-6xl font-extrabold', score >= 80 ? 'text-success' : score >= 60 ? 'text-warning' : 'text-destructive')}>
                    {Math.round(score)}%
                  </span>
                </div>
              )}

              {/* Imagens do conteúdo (na ordem em que foram inseridas) */}
              <ReportImagesView
                blocks={normalizeContentBlocks(report.content)}
                imagesById={imagesById}
              />

              {/* Answers */}
              {inspection.answers?.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-bold text-foreground mb-3 pb-2 border-b">Itens Avaliados</h3>
                  <div className="space-y-1">
                    {inspection.answers.map((answer: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-2 text-sm py-1">
                        {answer.booleanValue ? (
                          <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
                        ) : (
                          <XCircle className="h-4 w-4 text-destructive flex-shrink-0" />
                        )}
                        <span className={answer.booleanValue ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                          Questão {idx + 1}: {answer.booleanValue ? 'Conforme' : 'Não conforme'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Non-conformities */}
              {inspection.nonConformities?.length > 0 && (
                <div className="mb-6 p-4 rounded-xl bg-destructive/5 border border-destructive/20">
                  <h3 className="text-sm font-bold text-destructive flex items-center gap-2 mb-3">
                    <AlertTriangle className="h-4 w-4" /> NÃO CONFORMIDADES
                  </h3>
                  <div className="space-y-2">
                    {inspection.nonConformities.map((nc: any, i: number) => (
                      <div key={nc.id || i} className="text-sm">
                        <p className="text-foreground">{i + 1}. {nc.description}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Gravidade: {nc.severity === 'HIGH' ? 'Alta' : nc.severity === 'MEDIUM' ? 'Média' : nc.severity === 'LOW' ? 'Baixa' : nc.severity}
                          {nc.deadline && ` · Prazo: ${new Date(nc.deadline).toLocaleDateString('pt-BR')}`}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Plans */}
              {inspection.actionPlans?.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-bold text-foreground mb-3 pb-2 border-b">Planos de Ação</h3>
                  <div className="space-y-2">
                    {inspection.actionPlans.map((ap: any, i: number) => (
                      <div key={ap.id || i} className="flex items-center gap-2 text-sm py-1">
                        <span className={cn('w-2 h-2 rounded-full flex-shrink-0', ap.status === 'COMPLETED' ? 'bg-emerald-500' : ap.status === 'IN_PROGRESS' ? 'bg-blue-500' : 'bg-amber-500')} />
                        <span className="text-foreground">{ap.description}</span>
                        <span className="text-xs text-muted-foreground ml-auto">
                          {ap.responsibleName && `${ap.responsibleName} · `}
                          {ap.deadline && `Prazo: ${new Date(ap.deadline).toLocaleDateString('pt-BR')}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Notes & Signature */}
              <div className="grid grid-cols-2 gap-8 mt-8 pt-6 border-t">
                <div>
                  <h3 className="text-sm font-semibold text-foreground mb-2">Observações Gerais</h3>
                  <p className="text-sm text-muted-foreground">{inspection.generalNotes || 'Nenhuma observação.'}</p>
                </div>
                <div className="text-center">
                  {report.signedBy ? (
                    <div>
                      {report.signatureUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={report.signatureUrl}
                          alt={`Assinatura de ${report.signedBy}`}
                          className="mx-auto mb-2 max-w-[220px] max-h-[80px] object-contain"
                        />
                      )}
                      <p className="text-sm font-medium text-foreground">{report.signedBy}</p>
                      {report.signerDocument && (
                        <p className="text-xs text-muted-foreground">{report.signerDocument}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Assinado em {report.signedAt ? new Date(report.signedAt).toLocaleString('pt-BR') : '—'}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-2 h-7 px-3 text-xs no-print"
                        onClick={() => setSignOpen(true)}
                      >
                        <PenLine className="h-3.5 w-3.5 mr-1" /> Assinar novamente
                      </Button>
                    </div>
                  ) : (
                    <div>
                      <div className="h-16 flex items-end justify-center mb-2">
                        <FileText className="h-12 w-12 text-muted-foreground/30" />
                      </div>
                      <p className="text-sm text-muted-foreground border-t border-border pt-2">
                        Assinatura do Responsável Técnico
                      </p>
                      <Button
                        variant="gradient"
                        size="sm"
                        className="mt-3 h-8 no-print"
                        onClick={() => setSignOpen(true)}
                      >
                        <PenLine className="h-4 w-4 mr-1.5" /> Assinar digitalmente
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 mt-8 pt-6 border-t">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Item 4 (reteste): QR code escaneável visível na tela */}
                  {report.qrCodeUrl ? (
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={report.qrCodeUrl}
                        alt="QR Code de validação do relatório"
                        className="w-20 h-20 rounded-lg border border-border bg-white p-1"
                      />
                      <div className="text-xs text-muted-foreground">
                        <p className="font-medium text-foreground">Escaneie para validar a autenticidade</p>
                        <p className="break-words">nutriguards.com.br/validar/{report.id}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                      <QrCode className="h-4 w-4 flex-shrink-0" />
                      <span className="break-words">Valide este relatório em: nutriguards.com.br/validar/{report.id}</span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Gerado por NutriGuards em {new Date().toLocaleDateString('pt-BR')}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </motion.div>

      {/* Assinatura digital */}
      <SignatureModal
        open={signOpen}
        onOpenChange={setSignOpen}
        reportId={report.id}
        onSigned={() => fetchReport()}
      />
    </>
  );
}
