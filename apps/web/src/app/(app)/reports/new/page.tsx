'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, FileText, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { reportsApi, inspectionsApi } from '@/lib/api-services';

export default function NewReportPage() {
  const router = useRouter();
  const [inspections, setInspections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState('');
  const [selectedInspection, setSelectedInspection] = useState('');
  const [type, setType] = useState('INSPECTION');

  useEffect(() => {
    const fetchInspections = async () => {
      try {
        const { data } = await inspectionsApi.getAll({ limit: 50, status: 'COMPLETED' });
        setInspections(data.data || []);
      } catch {
        // Silent fail — user can still create without linking an inspection
      } finally {
        setLoading(false);
      }
    };
    fetchInspections();
  }, []);

  const handleSubmit = async () => {
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const { data: report } = await reportsApi.create({
        title,
        type,
        inspectionId: selectedInspection || undefined,
      });
      // Vai direto para a edição: o usuário pode inserir imagens no
      // conteúdo e salvar em seguida.
      router.push(`/reports/${report.id}/edit`);
    } catch (err: any) {
      alert('Erro ao criar relatório: ' + (err?.response?.data?.message || err?.message));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Novo Relatório</h1>
          <p className="text-muted-foreground mt-1">Criar um novo relatório de inspeção ou auditoria</p>
        </div>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Título do Relatório</label>
            <Input placeholder="Ex: Relatório de Inspeção — Restaurante Sabor & Arte" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Tipo</label>
            <div className="flex gap-2">
              {['INSPECTION', 'AUDIT', 'MONTHLY', 'CUSTOM'].map((t) => (
                <Button key={t} variant={type === t ? 'default' : 'outline'} size="sm" onClick={() => setType(t)}>
                  {t === 'INSPECTION' ? 'Inspeção' : t === 'AUDIT' ? 'Auditoria' : t === 'MONTHLY' ? 'Mensal' : 'Personalizado'}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Inspeção vinculada (opcional)</label>
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando inspeções...</div>
            ) : inspections.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma inspeção concluída disponível.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {inspections.map((insp) => (
                  <label key={insp.id} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${selectedInspection === insp.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}>
                    <input type="radio" name="inspection" value={insp.id} checked={selectedInspection === insp.id} onChange={(e) => setSelectedInspection(e.target.value)} className="hidden" />
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{insp.title}</p>
                      <p className="text-xs text-muted-foreground">{insp.client?.name} · Score: {insp.score != null ? `${Math.round(insp.score)}%` : '—'}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <Button onClick={handleSubmit} disabled={submitting || !title.trim()}>
              {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
              Criar Relatório
            </Button>
            <Button variant="ghost" onClick={() => router.back()}>Cancelar</Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
