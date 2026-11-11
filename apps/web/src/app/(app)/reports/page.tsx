'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, Search, FileText, Download, Eye,
  MoreVertical, Clock, PenLine, Loader2, AlertCircle, RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { reportsApi } from '@/lib/api-services';
import { cn } from '@/lib/utils';

const statusStyles: Record<string, { label: string; color: string; bg: string }> = {
  DRAFT: { label: 'Rascunho', color: 'text-muted-foreground', bg: 'bg-muted' },
  GENERATED: { label: 'Gerado', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  SIGNED: { label: 'Assinado', color: 'text-success', bg: 'bg-success/10' },
  ARCHIVED: { label: 'Arquivado', color: 'text-amber-500', bg: 'bg-amber-500/10' },
};

export default function ReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const router = useRouter();

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await reportsApi.getAll({
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setReports(data.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar relatórios');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const handleDownload = async (e: React.MouseEvent, report: any) => {
    e.stopPropagation();
    setDownloadingId(report.id);

    const doDownload = async (url: string) => {
      // Fetch PDF as blob and trigger browser download
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `relatorio-${report.title?.replace(/\s+/g, '-') || report.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    };

    try {
      const { data } = await reportsApi.getPdfUrl(report.id);
      if (data.url) {
        await doDownload(data.url);
      } else {
        throw new Error('URL não disponível');
      }
    } catch {
      // Tenta gerar o PDF primeiro e depois baixar
      try {
        await reportsApi.generatePdf(report.id);
        const { data: newData } = await reportsApi.getPdfUrl(report.id);
        if (newData.url) {
          await doDownload(newData.url);
        } else {
          throw new Error('URL não disponível');
        }
      } catch (genErr: any) {
        alert('Erro ao gerar PDF: ' + (genErr?.response?.data?.message || genErr?.message));
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-foreground">Relatórios</h1>
          <p className="text-muted-foreground mt-1">Relatórios de inspeção, auditoria e mais</p>
        </div>
        <Button variant="gradient" className="flex-shrink-0" onClick={() => router.push('/reports/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Relatório
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar relatórios..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {['', 'DRAFT', 'GENERATED', 'SIGNED'].map((s) => (
              <Button key={s} variant={statusFilter === s ? 'default' : 'outline'} size="sm" onClick={() => setStatusFilter(s)}>
                {s === '' ? 'Todos' : statusStyles[s]?.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {loading && (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div>
                <p className="text-sm font-medium text-destructive">Erro ao carregar</p>
                <p className="text-sm text-muted-foreground">{error}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchReports}>
              <RefreshCw className="h-4 w-4 mr-2" />Tentar novamente
            </Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && reports.length === 0 && (
        <Card>
          <CardContent className="p-12 flex flex-col items-center text-center">
            <FileText className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-sm font-medium">Nenhum relatório encontrado</p>
            <p className="text-sm text-muted-foreground mt-1">
              {search || statusFilter ? 'Tente alterar os filtros.' : 'Crie seu primeiro relatório de inspeção.'}
            </p>
          </CardContent>
        </Card>
      )}

      {!loading && !error && reports.length > 0 && (
        <div className="space-y-3">
          {reports.map((report, i) => (
            <motion.div key={report.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/reports/${report.id}`)}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10">
                      <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground truncate">{report.title}</h3>
                        <span className={cn('text-xs px-1.5 py-0.5 rounded-full font-medium', statusStyles[report.status]?.bg, statusStyles[report.status]?.color)}>
                          {statusStyles[report.status]?.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-muted-foreground">
                        {report.inspection?.client?.name && <span>Cliente: {report.inspection.client.name}</span>}
                        {report.signedBy && <span className="flex items-center gap-1"><PenLine className="h-3 w-3" /> {report.signedBy}</span>}
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {new Date(report.createdAt).toLocaleDateString('pt-BR')}</span>
                      </div>
                    </div>
                    {report.inspection?.score != null && (
                      <span className={cn('text-lg font-bold', report.inspection.score >= 80 ? 'text-success' : 'text-warning')}>
                        {Math.round(report.inspection.score)}%
                      </span>
                    )}
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Visualizar" onClick={(e) => { e.stopPropagation(); router.push(`/reports/${report.id}`); }}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Baixar PDF"
                        disabled={downloadingId === report.id}
                        onClick={(e) => handleDownload(e, report)}
                      >
                        {downloadingId === report.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
