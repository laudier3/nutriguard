'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, FileText, Download, Share2, Printer, Shield,
  CheckCircle2, AlertTriangle, XCircle, QrCode, Loader2,
  Building2, MapPin, CalendarDays, User, Clock, AlertCircle, RefreshCw, PenLine,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { reportsApi, inspectionsApi } from '@/lib/api-services';
import { cn } from '@/lib/utils';

export default function InspectionReportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [inspection, setInspection] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: inspData } = await inspectionsApi.getById(id);
      setInspection(inspData);

      // Check if there's an existing report for this inspection
      if (inspData.reports?.length > 0) {
        const { data: reportData } = await reportsApi.getById(inspData.reports[0].id);
        setReport(reportData);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      // If we have a report, use its PDF
      if (report?.id) {
        const { data } = await reportsApi.getPdfUrl(report.id);
        if (data.url) {
          window.open(data.url, '_blank');
          return;
        }
      }
      // Try to generate a new report if none exists
      if (!report) {
        const { data: newReport } = await reportsApi.create({
          title: inspection.title || 'Relatório de Inspeção',
          type: 'INSPECTION',
          inspectionId: id,
        });
        await reportsApi.generatePdf(newReport.id);
        const { data: pdfData } = await reportsApi.getPdfUrl(newReport.id);
        if (pdfData.url) {
          window.open(pdfData.url, '_blank');
          setReport(newReport);
          return;
        }
      }
      // Fallback for existing report
      if (report) {
        await reportsApi.generatePdf(report.id);
        const { data: pdfData } = await reportsApi.getPdfUrl(report.id);
        if (pdfData.url) {
          window.open(pdfData.url, '_blank');
        }
      }
    } catch (err: any) {
      alert('Erro ao gerar PDF: ' + (err?.response?.data?.message || err?.message));
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => window.print();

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

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      {/* Actions */}
      <div className="flex items-center justify-between no-print">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handlePrint}><Printer className="h-4 w-4 mr-1" /> Imprimir</Button>
          <Button variant="outline" size="sm" onClick={() => {
            navigator.clipboard.writeText(window.location.href);
            alert('Link copiado!');
          }}><Share2 className="h-4 w-4 mr-1" /> Compartilhar</Button>
          <Button variant="gradient" size="sm" onClick={handleDownload} disabled={downloading}>
            {downloading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Download className="h-4 w-4 mr-1" />}
            Baixar PDF
          </Button>
        </div>
      </div>

      {/* Report content */}
      <Card className="shadow-xl">
        <CardContent className="p-8 md:p-12">
          {/* Header */}
          <div className="flex items-center justify-between mb-8 pb-8 border-b">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand">
                <Shield className="h-6 w-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">NutriGuard</h2>
                <p className="text-xs text-muted-foreground">Consultoria em Segurança Alimentar</p>
              </div>
            </div>
            <div className="text-right">
              <h1 className="text-xl font-bold text-foreground">RELATÓRIO DE INSPEÇÃO</h1>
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

          {/* Answers */}
          {answers.length > 0 && (
            <div className="mb-6">
              <h3 className="text-sm font-bold text-foreground mb-3 pb-2 border-b">Itens Avaliados</h3>
              <div className="space-y-1">
                {answers.map((answer: any, idx: number) => (
                  <div key={answer.id || idx} className="flex items-center gap-2 text-sm py-1">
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
                      {ap.responsible && `${ap.responsible} · `}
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
                  <PenLine className="h-12 w-12 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm font-medium text-foreground">{report.signedBy}</p>
                  <p className="text-xs text-muted-foreground">Assinado em {report.signedAt ? new Date(report.signedAt).toLocaleDateString('pt-BR') : '—'}</p>
                </div>
              ) : (
                <div>
                  <div className="h-16 flex items-end justify-center mb-2">
                    <FileText className="h-12 w-12 text-muted-foreground/30" />
                  </div>
                  <p className="text-sm text-muted-foreground border-t border-border pt-2">Assinatura do Responsável Técnico</p>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between mt-8 pt-6 border-t">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <QrCode className="h-4 w-4" />
              <span>Valide este relatório em: nutriguard.com.br/validar/{inspection.id}</span>
            </div>
            <p className="text-xs text-muted-foreground">Gerado por NutriGuard em {new Date().toLocaleDateString('pt-BR')}</p>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
