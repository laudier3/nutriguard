'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, FileText, Loader2, AlertCircle, RefreshCw, Save, Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { reportsApi, inspectionsApi } from '@/lib/api-services';
import { normalizeContentBlocks, ReportContentBlock } from '@/lib/report-images';
import {
  ReportImagesEditor,
  ReportImageMeta,
} from '@/components/reports/report-images-editor';
import { toast } from 'sonner';

export default function EditReportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState('INSPECTION');
  const [inspectionId, setInspectionId] = useState('');
  const [blocks, setBlocks] = useState<ReportContentBlock[]>([]);
  const [imagesById, setImagesById] = useState<Record<string, ReportImageMeta>>({});
  const [inspections, setInspections] = useState<any[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data: report }, { data: images }, { data: inspectionsData }] = await Promise.all([
        reportsApi.getById(id),
        reportsApi.getImages(id).catch(() => ({ data: [] })),
        inspectionsApi.getAll({ limit: 50, status: 'COMPLETED' }).catch(() => ({ data: { data: [] } })),
      ]);

      setTitle(report.title ?? '');
      setType(report.type ?? 'INSPECTION');
      setInspectionId(report.inspectionId ?? '');
      setBlocks(normalizeContentBlocks(report.content));
      setImagesById(Object.fromEntries(images.map((img: ReportImageMeta) => [img.id, img])));
      setInspections(inspectionsData.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar relatório');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Informe o título do relatório.');
      return;
    }
    setSaving(true);
    try {
      await reportsApi.update(id, {
        title: title.trim(),
        type,
        inspectionId: inspectionId || null,
        content: blocks,
      });
      toast.success('Relatório salvo com sucesso.');
      router.push(`/reports/${id}`);
    } catch (err: any) {
      toast.error('Erro ao salvar: ' + (err?.response?.data?.message || err?.message));
    } finally {
      setSaving(false);
    }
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
              <Button variant="outline" size="sm" onClick={fetchData}>
                <RefreshCw className="h-4 w-4 mr-2" />Tentar novamente
              </Button>
              <Button variant="ghost" size="sm" onClick={() => router.back()}>
                <ArrowLeft className="h-4 w-4 mr-2" />Voltar
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">Editar Relatório</h1>
          <p className="text-muted-foreground mt-1">Altere os dados e adicione imagens ao conteúdo</p>
        </div>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Título do Relatório</label>
            <Input
              placeholder="Ex: Relatório de Inspeção — Restaurante Sabor & Arte"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Tipo</label>
            <div className="flex gap-2 flex-wrap">
              {['INSPECTION', 'AUDIT', 'MONTHLY', 'CUSTOM'].map((t) => (
                <Button key={t} variant={type === t ? 'default' : 'outline'} size="sm" onClick={() => setType(t)}>
                  {t === 'INSPECTION' ? 'Inspeção' : t === 'AUDIT' ? 'Auditoria' : t === 'MONTHLY' ? 'Mensal' : 'Personalizado'}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Inspeção vinculada (opcional)</label>
            {inspections.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma inspeção concluída disponível.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {inspections.map((insp) => (
                  <label
                    key={insp.id}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${inspectionId === insp.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
                  >
                    <input
                      type="radio"
                      name="inspection"
                      value={insp.id}
                      checked={inspectionId === insp.id}
                      onChange={(e) => setInspectionId(e.target.value)}
                      className="hidden"
                    />
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{insp.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {insp.client?.name} · Score: {insp.score != null ? `${Math.round(insp.score)}%` : '—'}
                      </p>
                    </div>
                  </label>
                ))}
                <label
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${!inspectionId ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
                >
                  <input
                    type="radio"
                    name="inspection"
                    value=""
                    checked={!inspectionId}
                    onChange={(e) => setInspectionId(e.target.value)}
                    className="hidden"
                  />
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">Nenhuma (relatório avulso)</span>
                </label>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Conteúdo / imagens */}
      <Card>
        <CardContent className="p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-foreground">Imagens do Relatório</h2>
            <p className="text-sm text-muted-foreground mt-1">
              As imagens aparecem no relatório na ordem abaixo (visualização, impressão e PDF).
            </p>
          </div>
          <ReportImagesEditor
            reportId={id}
            blocks={blocks}
            imagesById={imagesById}
            onChange={setBlocks}
            onImagesChange={setImagesById}
          />
        </CardContent>
      </Card>

      {/* Ações */}
      <div className="flex items-center gap-2 justify-end">
        <Button variant="outline" onClick={() => router.push(`/reports/${id}`)}>
          <Eye className="h-4 w-4 mr-2" /> Visualizar
        </Button>
        <Button variant="gradient" onClick={handleSave} disabled={saving || !title.trim()}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar Relatório
        </Button>
      </div>
    </motion.div>
  );
}
