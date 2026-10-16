'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Lock, Save, Loader2, ShieldCheck, PencilLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SheetViewer, applyAddress } from '@/components/shared/sheet-viewer';
import { useQuery } from '@tanstack/react-query';
import { sheetsApi } from '@/lib/api-services';
import { toast } from 'sonner';
import type { SheetContent, SheetDetail, SheetMeta } from '@/lib/sheet-types';

// ===================================================================
// Página pública de planilha compartilhada (sem login).
// role VIEW → somente leitura; role EDIT + planilha aberta → edição.
// ===================================================================

interface SharedSheetResponse {
  share: { role: 'VIEW' | 'EDIT'; expiresAt: string | null; createdAt: string };
  sheet: SheetDetail;
  company: { name: string | null; cnpj: string | null };
}

export default function SharedSheetPage() {
  const params = useParams();
  const token = params.token as string;

  const { data, isLoading, error } = useQuery<SharedSheetResponse>({
    queryKey: ['sheets', 'shared', token],
    queryFn: async () => {
      const res = await sheetsApi.getShared(token);
      return res.data;
    },
  });

  const [content, setContent] = useState<SheetContent | null>(null);
  const [authorName, setAuthorName] = useState('');
  const [saving, setSaving] = useState(false);
  const pendingRef = useRef<Map<string, unknown>>(new Map());

  useEffect(() => {
    if (data && content === null) {
      setContent(data.sheet.content);
    }
  }, [data, content]);

  if (isLoading || !data || !content) {
    return (
      <div className="min-h-screen bg-background p-6 md:p-12 space-y-6">
        <Skeleton className="h-8 w-96 max-w-full" />
        <Skeleton className="h-6 w-72 max-w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    const message = (error as any)?.response?.data?.message ?? 'Link inválido ou expirado.';
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center space-y-3">
            <Lock className="h-8 w-8 mx-auto text-destructive" />
            <h1 className="text-lg font-semibold text-foreground">Acesso negado</h1>
            <p className="text-sm text-muted-foreground">{message}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { share, sheet, company } = data;
  const { template } = sheet;
  const editable = share.role === 'EDIT' && sheet.status === 'OPEN';

  const handleCellChange = (address: string, value: unknown) => {
    setContent((prev) => (prev ? applyAddress(prev, address, value) : prev));
    pendingRef.current.set(address, value);
  };

  const handleSave = async () => {
    if (pendingRef.current.size === 0) {
      toast.info('Nenhuma alteração pendente.');
      return;
    }
    setSaving(true);
    try {
      const updates = Array.from(pendingRef.current.entries()).map(([address, value]) => ({ address, value }));
      const res = await sheetsApi.updateShared(token, { updates, authorName: authorName || undefined });
      const result = res.data as { content: SheetContent; meta: SheetMeta };
      setContent(result.content);
      pendingRef.current.clear();
      toast.success('Alterações salvas.');
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Erro ao salvar alterações.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6 md:p-10 space-y-6">
        {/* ── Cabeçalho ───────────────────────────────────────────── */}
        <Card>
          <CardContent className="p-6 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h1 className="text-2xl font-bold text-foreground">{sheet.name}</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  {company.name ?? 'Empresa'}
                  {company.cnpj ? ` • CNPJ ${company.cnpj}` : ''}
                  {' • '}
                  {new Date(sheet.referenceDate).toLocaleDateString('pt-BR')}
                  {sheet.referenceEndAt ? ` a ${new Date(sheet.referenceEndAt).toLocaleDateString('pt-BR')}` : ''}
                  {' • Unidade: '}{sheet.unitName ?? '—'}
                  {' • Responsável: '}{sheet.responsibleName ?? '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={editable ? 'info' : 'default'}>
                  {editable ? (
                    <span className="inline-flex items-center gap-1"><PencilLine className="h-3 w-3" /> Edição</span>
                  ) : (
                    <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Visualização</span>
                  )}
                </Badge>
                {!editable && sheet.status !== 'OPEN' && (
                  <Badge variant="warning">Planilha encerrada</Badge>
                )}
              </div>
            </div>
            {editable && (
              <p className="text-xs text-muted-foreground">
                Link de edição — as alterações são validadas e registradas com sua identificação.
              </p>
            )}
          </CardContent>
        </Card>

        {/* ── Conteúdo ────────────────────────────────────────────── */}
        <Card>
          <CardContent className="p-6">
            <SheetViewer
              template={template}
              content={content}
              editable={editable}
              onChange={editable ? handleCellChange : undefined}
            />
          </CardContent>
        </Card>

        {editable && (
          <div className="flex items-end justify-between gap-4 flex-wrap rounded-xl border border-border bg-card p-4">
            <div className="space-y-1">
              {!sheet.responsibleName && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Seu nome (identificação do autor) *</label>
                  <input
                    type="text"
                    className="w-full max-w-xs rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                    placeholder="Nome completo"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                  />
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {pendingRef.current.size > 0
                  ? `${pendingRef.current.size} alteração(ões) não salva(s)`
                  : 'Sem alterações pendentes.'}
              </p>
            </div>
            <Button
              variant="gradient"
              onClick={handleSave}
              disabled={saving || (!authorName && !sheet.responsibleName)}
            >
              {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
              Salvar alterações
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
