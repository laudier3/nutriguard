'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, FileText, Download, Share2, Printer, Shield,
  CheckCircle2, AlertTriangle, XCircle, QrCode, Loader2,
  Building2, MapPin, CalendarDays, User, Clock, AlertCircle,
  RefreshCw, PenLine, Copy, X, Check, Mail, Link2, ListChecks,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { reportsApi, inspectionsApi } from '@/lib/api-services';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { normalizeContentBlocks } from '@/lib/report-images';
import { ReportImagesView } from '@/components/reports/report-images-view';
import { ReportImageMeta } from '@/components/reports/report-images-editor';
import { SignatureModal } from '@/components/reports/signature-modal';
import { loadInspectionDraft } from '@/lib/inspection-draft';
import { listQueue } from '@/lib/offline-queue';

// ── Answer rendering per question type ─────────────────────────────────────
interface ReportQuestion {
  id: string;
  text?: string;
  type?: string;
}

/** Sim/Não conforme: booleano OU texto 'yes' (formato gravado pelo app). */
function answerIsConform(answer: any): boolean {
  if (typeof answer?.booleanValue === 'boolean') return answer.booleanValue;
  const v = String(answer?.value ?? '').trim().toLowerCase();
  return ['yes', 'sim', 'true', '1', 'conforme'].includes(v);
}

/** Texto legível do resultado da resposta conforme o tipo da pergunta. */
function formatAnswerResult(question: ReportQuestion | undefined, answer: any): string {
  const type = question?.type ?? 'YES_NO';
  const value = answer?.value;
  switch (type) {
    case 'YES_NO': {
      const answered = typeof answer?.booleanValue === 'boolean' || String(value ?? '').trim() !== '';
      if (!answered) return 'Não respondida';
      return answerIsConform(answer) ? 'Conforme' : 'Não conforme';
    }
    case 'MULTIPLE_CHOICE': {
      try {
        const parsed = typeof value === 'string' ? JSON.parse(value) : value;
        if (Array.isArray(parsed)) {
          return parsed.length ? parsed.join(' · ') : 'Nenhuma opção marcada';
        }
      } catch { /* valor não-JSON */ }
      return value ? String(value) : 'Nenhuma opção marcada';
    }
    case 'SINGLE_CHOICE':
      return value ? String(value) : 'Não respondida';
    case 'NUMERIC':
      return value !== '' && value != null ? `Valor: ${value}` : 'Não respondida';
    case 'RATING': {
      const n = Math.max(0, Math.min(5, Number(value) || 0));
      return n > 0 ? `${'★'.repeat(n)}${'☆'.repeat(5 - n)}` : 'Não respondida';
    }
    case 'PHOTO':
      return Array.isArray(value) && value.length ? `${value.length} foto(s) anexada(s)` : 'Nenhuma foto';
    case 'FILE':
      return value ? String(value) : 'Nenhum arquivo';
    default:
      return value ? String(value) : 'Não respondida';
  }
}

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

export default function InspectionReportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const reportRef = useRef<HTMLDivElement>(null);
  const autoCreatedRef = useRef(false);

  const [inspection, setInspection] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const [imagesById, setImagesById] = useState<Record<string, ReportImageMeta>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [signOpen, setSignOpen] = useState(false);

  // Reteste 23/12 (item 1): fotos que existem SÓ no aparelho (rascunho/fila
  // ainda não sincronizados) ganham o aviso "foto pendente de sincronização"
  const [pendingPhotos, setPendingPhotos] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!id) return;
    const compute = async () => {
      const pend = new Set<string>();
      try {
        const draft = await loadInspectionDraft(id);
        for (const d of Object.values(draft?.answers ?? {})) {
          if ((d.photos?.length ?? 0) > 0) pend.add(d.questionId);
        }
        const queue = await listQueue();
        for (const item of queue) {
          const m = item.path.match(/\/inspections\/[^/]+\/answers$/);
          if (!m) continue;
          const photos = item.body?.answers?.flatMap((a: any) => a.photos ?? []) ?? [];
          if (photos.length > 0) {
            for (const a of item.body.answers) {
              if ((a.photos?.length ?? 0) > 0) pend.add(a.questionId);
            }
          }
        }
      } catch { /* segue sem avisos */ }
      setPendingPhotos(pend);
    };
    void compute();
    const onSynced = () => { setPendingPhotos(new Set()); void fetchData(); };
    window.addEventListener('ng:offline-synced', onSynced);
    return () => window.removeEventListener('ng:offline-synced', onSynced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: inspData } = await inspectionsApi.getById(id);
      setInspection(inspData);

      // Item 2 do reteste: todo relatório de inspeção CONCLUÍDA nasce
      // automaticamente (aparece em /reports) e o PDF+QR são gerados na
      // hora — o QR fica visível antes mesmo de assinar.
      if (inspData.status === 'COMPLETED' && (!inspData.reports || inspData.reports.length === 0) && !autoCreatedRef.current) {
        autoCreatedRef.current = true;
        try {
          const { data: created } = await reportsApi.create({
            type: 'INSPECTION',
            title: inspData.title || 'Relatório de Inspeção',
            inspectionId: id,
          });
          await reportsApi.generatePdf(created.id);
          inspData.reports = [{ id: created.id }];
          toast.success('Relatório gerado automaticamente — já está na lista de Relatórios.');
        } catch (err: any) {
          toast.error('Não foi possível gerar o relatório automaticamente: ' + (err?.response?.data?.message || 'tente novamente.'));
        }
      }

      if (inspData.reports?.length > 0) {
        const [{ data: reportData }, { data: images }] = await Promise.all([
          reportsApi.getById(inspData.reports[0].id),
          reportsApi.getImages(inspData.reports[0].id).catch(() => ({ data: [] })),
        ]);
        setReport(reportData);
        setImagesById(Object.fromEntries(images.map((img: ReportImageMeta) => [img.id, img])));
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Item 2 dos diferenciais: após a sincronização offline, recarrega e
  // gera o relatório pendente automaticamente
  useEffect(() => {
    const onSynced = () => fetchData();
    window.addEventListener('ng:offline-synced', onSynced);
    return () => window.removeEventListener('ng:offline-synced', onSynced);
  }, [fetchData]);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareTitle = inspection?.title || 'Relatório de Inspeção';
  const shareDesc = `Relatório de inspeção — ${inspection?.client?.name || 'Cliente'} — Score: ${inspection?.score != null ? Math.round(inspection.score) + '%' : 'N/A'}`;

  // ── PDF Download (real PDF via backend jsPDF) ──────────────────────
  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      let reportId = report?.id;

      // If no report exists for this inspection, create one first
      if (!reportId) {
        const { data: newReport } = await reportsApi.create({
          type: 'INSPECTION',
          title: inspection?.title || 'Relatório de Inspeção',
          inspectionId: id,
        });
        reportId = newReport.id;
        setReport(newReport);
      }

      // PDF gerado e baixado via API (stream autenticado — sem CORS/MinIO)
      await reportsApi.download(reportId, `relatorio-${inspection?.title?.replace(/\s+/g, '-') || id}.pdf`);
      toast.success('PDF baixado com sucesso!');
      // Recarrega para exibir o QR Code recém-gerado
      fetchData();
    } catch (err: any) {
      toast.error('Erro ao gerar PDF: ' + (err?.response?.data?.message || 'Tente novamente em instantes.'));
    } finally {
      setDownloading(false);
    }
  };

  // ── Share ──────────────────────────────────────────────────────────
  const handleShare = async () => {
    // Try native share API first (mobile)
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareDesc, url: shareUrl });
        return;
      } catch {
        // User cancelled or API failed — fall through to custom modal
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

  // ── Loading / Error / Empty states ─────────────────────────────────
  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl mx-auto py-10">
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex flex-col items-center text-center gap-4">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <p className="text-sm font-medium text-destructive">Erro ao carregar</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
              <Button variant="ghost" size="sm" onClick={() => router.back()}><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  if (!inspection) return null;

  const client = inspection.client || {};
  const score = inspection.score;
  const answers = inspection.answers || [];
  const nonConformities = inspection.nonConformities || [];
  const actionPlans = inspection.actionPlans || [];

  // Mapa pergunta → tipo/opções para renderizar cada resposta no formato certo
  const questionById = new Map<string, ReportQuestion>();
  for (const section of inspection.checklist?.sections || []) {
    for (const q of section.questions || []) {
      questionById.set(q.id, q);
    }
  }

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
        {/* Actions bar — item 2: assinar/baixar/compartilhar sempre visíveis */}
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2 flex-wrap">
            {report?.id && report.status !== 'SIGNED' && (
              <Button type="button" variant="gradient" size="sm" className="relative z-50" onClick={() => setSignOpen(true)}>
                <PenLine className="h-4 w-4 mr-1.5" /> Assinar digitalmente
              </Button>
            )}
            {report?.id && report.status === 'SIGNED' && (
              <Badge variant="success" className="h-8 px-3">
                <PenLine className="h-3.5 w-3.5 mr-1" /> Assinado
              </Badge>
            )}
            <Button variant="outline" size="sm" onClick={handleShare}>
              <Share2 className="h-4 w-4 mr-1.5" /> Compartilhar
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-1.5" /> Imprimir
            </Button>
            <Button variant="gradient" size="sm" onClick={handleDownloadPdf} disabled={downloading}>
              {downloading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
              Baixar PDF
            </Button>
          </div>
        </div>

        {/* Item 2: inspeção finalizada offline aguardando sincronização */}
        {inspection && inspection.status === 'IN_PROGRESS' && (
          <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 no-print">
            <Loader2 className="h-4 w-4 animate-spin flex-shrink-0" />
            <span>
              <strong>Relatório pendente de sincronização.</strong> Sua inspeção foi finalizada offline —
              quando o aparelho reconectar, as respostas sincronizam e o relatório é gerado automaticamente.
            </span>
          </div>
        )}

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

                {/* Preview info */}
                <div className="p-3 rounded-xl bg-muted/50 mb-4">
                  <p className="text-sm font-medium text-foreground truncate">{shareTitle}</p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{shareDesc}</p>
                </div>

                {/* Share targets grid */}
                <div className="grid grid-cols-4 gap-3">
                  {SHARE_TARGETS.map((target) => {
                    const IconComponent = target.icon;
                    return (
                      <button
                        key={target.label}
                        onClick={() => handleShareTarget(target)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl transition-all hover:scale-105 active:scale-95"
                      >
                        <div className={cn(
                          'flex items-center justify-center w-12 h-12 rounded-xl transition-colors',
                          target.color,
                        )}>
                          {typeof IconComponent === 'function' ? <IconComponent /> : <IconComponent className="h-5 w-5" />}
                        </div>
                        <span className="text-xs text-muted-foreground text-center leading-tight">
                          {target.label === 'Copiar Link' && copied ? 'Copiado!' : target.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Manual link copy */}
                <div className="mt-4 flex items-center gap-2 p-2 rounded-lg bg-muted/30 border border-border">
                  <input
                    readOnly
                    value={shareUrl}
                    className="flex-1 bg-transparent text-xs text-muted-foreground outline-none border-none"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => { navigator.clipboard.writeText(shareUrl); toast.success('Link copiado!'); }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Printable report */}
        <div id="printable-report" ref={reportRef}>
          <Card className="shadow-xl">
            <CardContent className="p-8 md:p-12">
              {/* Header */}
              <div className="flex items-center justify-between mb-8 pb-8 border-b">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand">
                    <Shield className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">NutriGuards</h2>
                    <p className="text-xs text-muted-foreground">Consultoria em Segurança Alimentar</p>
                  </div>
                </div>
                <div className="text-right">
                  {/* Item 9: o título do relatório deve aparecer (não um cabeçalho fixo) */}
                  <h1 className="text-xl font-bold text-foreground">{report?.title || 'Relatório de Inspeção'}</h1>
                  <p className="text-sm text-muted-foreground">Nº {inspection.id?.slice(0, 8).toUpperCase()}</p>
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
                    <p className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Data: {inspection.completedAt ? new Date(inspection.completedAt).toLocaleDateString('pt-BR') : inspection.scheduledAt ? new Date(inspection.scheduledAt).toLocaleDateString('pt-BR') : '—'}</p>
                    <p className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> Inspetor: {inspection.inspector?.name || '—'}</p>
                    <p><Clock className="h-3.5 w-3.5 inline mr-1" />Status: {inspection.status === 'COMPLETED' ? 'Concluída' : inspection.status === 'IN_PROGRESS' ? 'Em Andamento' : inspection.status}</p>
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

              {/* Imagens do conteúdo do relatório (na ordem inserida) */}
              {report && (
                <ReportImagesView
                  blocks={normalizeContentBlocks(report.content)}
                  imagesById={imagesById}
                />
              )}

              {/* Answers */}
              {answers.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-bold text-foreground mb-3 pb-2 border-b">Itens Avaliados</h3>
                  <div className="space-y-2">
                    {answers.map((answer: any, idx: number) => {
                      const question = questionById.get(answer.questionId);
                      const isYesNo = (question?.type ?? 'YES_NO') === 'YES_NO';
                      const conform = answerIsConform(answer);
                      return (
                        <div key={answer.id || idx} className="flex items-start gap-2 text-sm py-1">
                          <span className="text-xs font-bold text-muted-foreground mt-0.5 w-5 text-right flex-shrink-0">
                            {idx + 1}.
                          </span>
                          {isYesNo ? (
                            conform ? (
                              <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" />
                            )
                          ) : (
                            <ListChecks className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className={isYesNo && !conform ? 'text-foreground font-medium' : 'text-foreground'}>
                              {question?.text || 'Questão'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatAnswerResult(question, answer)}
                            </p>
                            {/* Reteste 23/12 (item 1): observação do item no relatório */}
                            {answer.notes?.trim() && (
                              <p className="text-xs text-foreground/80 mt-1">
                                <span className="font-medium text-muted-foreground">Observação: </span>
                                {answer.notes}
                              </p>
                            )}
                            {/* Fotos anexadas ao item */}
                            {(answer.photos?.length ?? 0) > 0 && (
                              <div className="flex flex-wrap gap-2 mt-1.5">
                                {answer.photos.map((photo: string, i: number) => (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    key={i}
                                    src={photo}
                                    alt={`Foto ${i + 1} do item`}
                                    className="h-20 w-20 rounded-lg border border-border object-cover"
                                  />
                                ))}
                              </div>
                            )}
                            {pendingPhotos.has(answer.questionId) && (
                              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                                <Clock className="h-3 w-3" /> foto pendente de sincronização
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Non-conformities */}
              {nonConformities.length > 0 && (
                <div className="mb-6 p-4 rounded-xl bg-destructive/5 border border-destructive/20">
                  <h3 className="text-sm font-bold text-destructive flex items-center gap-2 mb-3">
                    <AlertTriangle className="h-4 w-4" /> NÃO CONFORMIDADES
                  </h3>
                  <div className="space-y-2">
                    {nonConformities.map((nc: any, i: number) => (
                      <div key={nc.id || i} className="text-sm">
                        <p className="text-foreground">{i + 1}. {nc.description}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Gravidade: {nc.severity === 'HIGH' ? 'Alta' : nc.severity === 'MEDIUM' ? 'Média' : nc.severity === 'LOW' ? 'Baixa' : nc.severity === 'CRITICAL' ? 'Crítica' : nc.severity}
                          {nc.deadline && ` · Prazo: ${new Date(nc.deadline).toLocaleDateString('pt-BR')}`}
                        </p>
                        {/* Reteste 23/12 (item 1): observação e fotos do item na NC */}
                        {nc.notes?.trim() && (
                          <p className="text-xs text-foreground/80 mt-1">
                            <span className="font-medium text-muted-foreground">Observação: </span>
                            {nc.notes}
                          </p>
                        )}
                        {(nc.photos?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-2 mt-1.5">
                            {nc.photos.map((photo: string, pi: number) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={pi}
                                src={photo}
                                alt={`Foto ${pi + 1} da não conformidade`}
                                className="h-20 w-20 rounded-lg border border-border object-cover"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Plans */}
              {actionPlans.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-bold text-foreground mb-3 pb-2 border-b">Planos de Ação</h3>
                  <div className="space-y-2">
                    {actionPlans.map((ap: any, i: number) => (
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
                  {report?.signedBy ? (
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
                      {report?.id && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-2 h-7 px-3 text-xs no-print"
                          onClick={() => setSignOpen(true)}
                        >
                          <PenLine className="h-3.5 w-3.5 mr-1" /> Assinar novamente
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="h-16 flex items-end justify-center mb-2">
                        <FileText className="h-12 w-12 text-muted-foreground/30" />
                      </div>
                      <p className="text-sm text-muted-foreground border-t border-border pt-2">Assinatura do Responsável Técnico</p>
                      {report?.id && (
                        <Button
                          type="button"
                          variant="gradient"
                          size="sm"
                          className="mt-3 h-8 no-print relative z-50"
                          onClick={() => setSignOpen(true)}
                        >
                          <PenLine className="h-4 w-4 mr-1.5" /> Assinar digitalmente
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 mt-8 pt-6 border-t">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Item 4 (reteste): QR code escaneável visível na tela.
                      O QR do PDF aponta para o ID do RELATÓRIO (não da inspeção) */}
                  {report?.qrCodeUrl ? (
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
                      <span className="break-words">Valide este relatório em: nutriguards.com.br/validar/{report?.id || inspection.id}</span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">Gerado por NutriGuards em {new Date().toLocaleDateString('pt-BR')}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </motion.div>

      {/* Assinatura digital */}
      {report?.id && (
        <SignatureModal
          open={signOpen}
          onOpenChange={setSignOpen}
          reportId={report.id}
          onSigned={() => fetchData()}
        />
      )}
    </>
  );
}
