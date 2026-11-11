'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Save, Download, Share2, History, Lock, LockOpen,
  AlertTriangle, AlertCircle, CheckCircle2, Info, Copy, Trash2, Loader2, FileSpreadsheet, Wand2,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { SheetViewer, applyAddress } from '@/components/shared/sheet-viewer';
import { cn } from '@/lib/utils';
import {
  useSheet, useUpdateSheetCells, useSaveSheet, useAddRows, useRemoveRow,
  useCloseSheet, useReopenSheet, useArchiveSheet, useDuplicateSheet, useDeleteSheet,
  useSheetVersions, useRestoreVersion, useSheetShares, useCreateShare, useRevokeShare,
  useAutofillSheet, useFillDownSheet, useVerifySheet, downloadSheetExport,
} from '@/hooks/use-sheets';
import {
  SHEET_STATUS_LABELS, categoryLabel, type SheetContent,
} from '@/lib/sheet-types';
import { toast } from 'sonner';

const AUTOSAVE_MS = 1200;

export default function SheetEditorPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { data: sheet, isLoading, error } = useSheet(id);

  // Estado local do conteúdo (working copy)
  const [content, setContent] = useState<SheetContent | null>(null);
  const [dirty, setDirty] = useState(0);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const pendingRef = useRef<Map<string, unknown>>(new Map());

  // Mutations
  const updateCells = useUpdateSheetCells(id);
  const save = useSaveSheet(id);
  const autofill = useAutofillSheet(id);
  const fillDown = useFillDownSheet(id);
  const addRows = useAddRows(id);
  const removeRow = useRemoveRow(id);
  const closeSheet = useCloseSheet(id);
  const reopenSheet = useReopenSheet(id);
  const archiveSheet = useArchiveSheet(id);
  const deleteSheet = useDeleteSheet(id);
  const duplicateSheet = useDuplicateSheet(id);
  const restoreVersion = useRestoreVersion(id);

  // Sincroniza working copy quando a planilha carrega
  useEffect(() => {
    if (sheet && !content) {
      setContent(sheet.content);
    }
  }, [sheet, content]);

  // Autosave: envia alterações pendentes após inatividade
  useEffect(() => {
    if (!content || pendingRef.current.size === 0) return;
    const timer = setTimeout(async () => {
      const updates = Array.from(pendingRef.current.entries()).map(([address, value]) => ({ address, value }));
      pendingRef.current.clear();
      setDirty(0);
      try {
        const result = await updateCells.mutateAsync(updates);
        setContent((prev) => mergeEvaluated(prev, result.content));
      } catch {
        // erro já exibido pelo hook; as alterações locais permanecem
      }
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  if (isLoading || !sheet || !content) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Planilha não encontrada" message={(error as any)?.message} onRetry={() => router.push('/sheets')} />;
  }

  const { template, meta } = sheet;
  const editable = sheet.status === 'OPEN';

  const handleCellChange = (address: string, value: unknown) => {
    setContent((prev) => (prev ? applyAddress(prev, address, value) : prev));
    pendingRef.current.set(address, value);
    setDirty(pendingRef.current.size);
  };

  const handleAddRow = (tableKey: string) => {
    addRows.mutateAsync({ table: tableKey, count: 1 })
      .then((res) => setContent(mergeEvaluated(content, res.content)))
      .catch(() => undefined);
  };

  const handleRemoveRow = (tableKey: string, rowIndex: number) => {
    removeRow.mutateAsync({ table: tableKey, rowIndex })
      .then((res) => setContent(mergeEvaluated(content, res.content)))
      .catch(() => undefined);
  };

  const handleFillDown = async (tableKey: string) => {
    if (fillDown.isPending) return;
    // pendências primeiro: o fill-down copia SÓ para células vazias no servidor
    if (!(await flushPending())) return;
    try {
      const result = await fillDown.mutateAsync(tableKey);
      setContent((prev) => mergeEvaluated(prev, result.content));
      if (result.filled.length > 0) {
        toast.success(
          `${result.filled.length} célula(s) copiada(s) da linha anterior — confira os valores.`,
        );
      } else {
        toast.info('Nada a copiar: as linhas seguintes já estão preenchidas.');
      }
    } catch {
      // erro já exibido pelo hook
    }
  };

  /** Envia as alterações pendentes imediatamente. Retorna false se falhar. */
  const flushPending = async (): Promise<boolean> => {
    if (pendingRef.current.size === 0) return true;
    const updates = Array.from(pendingRef.current.entries()).map(([address, value]) => ({ address, value }));
    pendingRef.current.clear();
    setDirty(0);
    try {
      const result = await updateCells.mutateAsync(updates);
      setContent((prev) => mergeEvaluated(prev, result.content));
      return true;
    } catch {
      return false;
    }
  };

  const handleSave = async () => {
    // envia pendências imediatamente antes de versionar
    if (!(await flushPending())) return;
    await save.mutateAsync({});
  };

  const handleAutofill = async () => {
    // pendências primeiro: o autofill preenche SÓ células vazias no servidor
    if (!(await flushPending())) return;
    try {
      const result = await autofill.mutateAsync();
      setContent((prev) => mergeEvaluated(prev, result.content));
      const remaining = result.meta.totalRequired - result.meta.filledRequired;
      const skippedCount = result.skipped.length;
      if (result.filled.length > 0 || skippedCount > 0) {
        // Resumo da execução: preenchido + ignorado + pendências
        toast.success(
          `${result.filled.length} célula(s) preenchida(s) automaticamente.` +
          (skippedCount > 0 ? ` ${skippedCount} ignorada(s) por validação.` : '') +
          ` Progresso: ${result.meta.progressPercent}%. ` +
          (remaining > 0
            ? `${remaining} campo(s) obrigatório(s) ainda pendente(s) — marcados em amarelo: digite as medições reais (temperatura, ppm etc.).`
            : 'Planilha completa.'),
        );
      } else {
        toast.info(
          `Nada a preencher automaticamente. ` +
          (remaining > 0
            ? `${remaining} campo(s) obrigatório(s) pendente(s) — marcados em amarelo: medições e julgamentos devem ser digitados a partir de dados reais.`
            : 'Células já preenchidas ou modelo sem limites determináveis.'),
        );
      }
    } catch {
      // erro já exibido pelo hook
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 p-6">
      {/* ── Cabeçalho ─────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <button
            onClick={() => router.push('/sheets')}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Planilhas
          </button>
          <h1 className="text-2xl font-bold text-foreground">{sheet.name}</h1>
          {sheet.demo && (
            <div className="inline-flex items-center gap-2 rounded-md border border-destructive/60 bg-destructive/10 px-3 py-1.5 text-sm font-semibold text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap text-sm text-muted-foreground">
            <Badge variant={sheet.status === 'OPEN' ? 'success' : sheet.status === 'CLOSED' ? 'warning' : 'default'}>
              {SHEET_STATUS_LABELS[sheet.status]}
            </Badge>
            <span>{categoryLabel(sheet.category)}</span>
            <span>•</span>
            <span>{sheet.referenceDate ? new Date(sheet.referenceDate).toLocaleDateString('pt-BR') : ''}
              {sheet.referenceEndAt ? ` a ${new Date(sheet.referenceEndAt).toLocaleDateString('pt-BR')}` : ''}</span>
            <span>•</span>
            <span>Unidade: {sheet.unitName ?? '—'}</span>
            <span>•</span>
            <span>Responsável: {sheet.responsibleName ?? '—'}</span>
            <span>•</span>
            <span>Versão {sheet.version}</span>
            {dirty > 0 && (
              <span className="inline-flex items-center gap-1 text-primary">
                <Loader2 className="h-3 w-3 animate-spin" /> {updateCells.isPending ? 'salvando…' : `${dirty} alteração(ões) não salva(s)`}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleAutofill}
            disabled={!editable || autofill.isPending}
            loading={autofill.isPending}
          >
            <Wand2 className="h-4 w-4 mr-1.5" /> Preencher automaticamente
          </Button>
          <Button variant="outline" size="sm" onClick={handleSave} disabled={!editable || save.isPending}>
            <Save className="h-4 w-4 mr-1.5" /> Salvar versão
          </Button>
          <ExportMenu sheetId={id} />
          <ShareDialog sheetId={id} disabled={false} />
          <VersionsDialog
            sheetId={id}
            onRestore={(version) => restoreVersion.mutateAsync(version).then((res) => {
              setContent(res.content);
            })}
            disabled={!editable}
          />
          {editable ? (
            <CloseConfirm onConfirm={() => closeSheet.mutateAsync({}).catch(() => undefined)} />
          ) : sheet.status === 'CLOSED' ? (
            <Button variant="outline" size="sm" onClick={() => reopenSheet.mutateAsync({}).catch(() => undefined)}>
              <LockOpen className="h-4 w-4 mr-1.5" /> Reabrir
            </Button>
          ) : null}
          {sheet.status !== 'ARCHIVED' && (
            <DuplicateDialog onDuplicate={async (dto) => {
              const dup = await duplicateSheet.mutateAsync(dto);
              router.push(`/sheets/${dup.id}`);
            }} />
          )}
          {sheet.status !== 'ARCHIVED' && (
            <ConfirmDialog
              open={archiveOpen}
              onOpenChange={setArchiveOpen}
              title="Arquivar planilha"
              description="A planilha será movida para o arquivo e não poderá mais ser editada. Esta ação não remove o histórico."
              confirmLabel="Arquivar"
              variant="warning"
              onConfirm={() => archiveSheet.mutateAsync({}).then(() => router.push('/sheets')).catch(() => undefined)}
              loading={archiveSheet.isPending}
            />
          )}
          {sheet.status !== 'ARCHIVED' && (
            <Button variant="ghost" size="sm" onClick={() => setArchiveOpen(true)}>
              Arquivar
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4 mr-1.5" /> Apagar
          </Button>
          <ConfirmDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            title="Apagar planilha definitivamente"
            description="A planilha e todo o seu histórico de versões serão removidos permanentemente. Esta ação não pode ser desfeita."
            confirmLabel="Apagar definitivamente"
            variant="destructive"
            onConfirm={() => deleteSheet.mutateAsync({}).then(() => router.push('/sheets')).catch(() => undefined)}
            loading={deleteSheet.isPending}
          />
        </div>
      </div>

      {/* ── Progresso ─────────────────────────────────────────────── */}
      <Card>
        <CardContent className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
            <span className="font-medium text-foreground">
              Preenchimento obrigatório: {meta.filledRequired}/{meta.totalRequired}
              {meta.conformityPercent !== null && `  •  Conformidade: ${meta.conformityPercent}%`}
            </span>
            <span className="text-muted-foreground">
              {meta.nonConformityCount > 0 && `${meta.nonConformityCount} não conformidade(s)`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all', meta.progressPercent >= 100 ? 'bg-success' : 'bg-primary')}
              style={{ width: `${Math.min(100, meta.progressPercent)}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* ── Verificação pré-exportação ────────────────────────────── */}
      <VerifyCard sheetId={id} />

      {/* ── Alertas ───────────────────────────────────────────────── */}
      {meta.alerts.length > 0 && (
        <Card className="border-warning/50">
          <CardContent className="p-4 space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Alertas ({meta.alerts.length})</h3>
            <ul className="space-y-1.5">
              {meta.alerts.map((alert, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  {alert.level === 'error' ? (
                    <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                  ) : alert.level === 'warning' ? (
                    <AlertCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                  ) : (
                    <Info className="h-4 w-4 text-info shrink-0 mt-0.5" />
                  )}
                  <span className="text-foreground/90">{alert.message}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* ── Parâmetros e referências ───────────────────────────────── */}
      {(template.params?.length || template.legalRefs?.length || template.instructions?.length) && (
        <Card className="bg-muted/30">
          <CardContent className="p-4 space-y-3 text-sm">
            {!!template.params?.length && (
              <div>
                <h4 className="font-semibold text-foreground mb-1.5">Parâmetros do modelo</h4>
                <ul className="space-y-1 text-muted-foreground">
                  {template.params.map((p) => (
                    <li key={p.key}>
                      • {p.label}: <strong className="text-foreground">{p.value}{p.unit ?? ''}</strong> — {p.source}
                      {p.article ? ` (${p.article})` : ''}
                      {p.scopeNote ? ` — ${p.scopeNote}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!template.legalRefs?.length && (
              <div>
                <h4 className="font-semibold text-foreground mb-1.5">Referências normativas</h4>
                <ul className="space-y-1 text-muted-foreground">
                  {template.legalRefs.map((ref, i) => (
                    <li key={i}>
                      • {ref.norm}{ref.article ? ` — ${ref.article}` : ''}{ref.note ? `: ${ref.note}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!template.instructions?.length && (
              <div>
                <h4 className="font-semibold text-foreground mb-1.5">Instruções de preenchimento</h4>
                <ul className="space-y-1 text-muted-foreground">
                  {template.instructions.map((instr, i) => (
                    <li key={i}>• {instr}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Conteúdo ──────────────────────────────────────────────── */}
      <Card>
        <CardContent className="p-6">
          <SheetViewer
            template={template}
            content={content}
            editable={editable}
            onChange={handleCellChange}
            onAddRow={handleAddRow}
            onRemoveRow={handleRemoveRow}
            onFillDown={handleFillDown}
          />
        </CardContent>
      </Card>

      {!editable && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" />
          Esta planilha está {sheet.status === 'CLOSED' ? 'encerrada' : 'arquivada'} e não aceita edições.
        </div>
      )}
    </motion.div>
  );
}

/** O servidor reavalia o conteúdo inteiro — a resposta sempre substitui a working copy. */
function mergeEvaluated(local: SheetContent | null, evaluated: SheetContent): SheetContent {
  return evaluated;
}

// ─────────────────────────────────────────────────────────────────────
// Diálogos auxiliares
// ─────────────────────────────────────────────────────────────────────

function ExportMenu({ sheetId }: { sheetId: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const verify = useVerifySheet(sheetId);
  const run = async (format: 'xlsx' | 'pdf' | 'csv') => {
    setBusy(format);
    try {
      // Verificação pré-exportação (informativa — nunca bloqueia o download)
      const check = verify.refetch().catch(() => undefined);
      await downloadSheetExport(sheetId, format);
      const result = await check;
      if (result?.data && !result.data.ok) {
        toast.warning(
          `Exportado com pendências: ${result.data.pendingCount} célula(s) ainda a preencher — confira o card de verificação.`,
        );
      } else {
        toast.success(`Exportação ${format.toUpperCase()} concluída.`);
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Erro na exportação');
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex items-center gap-1.5">
      {(['xlsx', 'pdf', 'csv'] as const).map((format) => (
        <Button key={format} variant="outline" size="sm" onClick={() => run(format)} disabled={busy !== null}>
          {busy === format ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
          {format.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}

/** Verificação pré-exportação: linhas esperadas × existentes + pendências honestas. */
function VerifyCard({ sheetId }: { sheetId: string }) {
  const { data: verify, isFetching, refetch } = useVerifySheet(sheetId);
  if (!verify) return null;

  return (
    <Card className={verify.ok ? 'border-success/50' : 'border-warning/50'}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            {verify.ok ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-success" />
                Verificação pré-exportação — pronto para exportar
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4 text-warning" />
                Verificação pré-exportação — pendências encontradas
              </>
            )}
          </h3>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-1.5" />
            )}
            Verificar agora
          </Button>
        </div>

        <ul className="space-y-1 text-sm text-muted-foreground">
          {verify.tables.map((t) => (
            <li key={t.key} className="flex items-center gap-2">
              {t.ok ? (
                <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-warning shrink-0" />
              )}
              <span>
                {t.title}: {t.actual}/{t.expected} linha(s) esperada(s)
              </span>
            </li>
          ))}
        </ul>

        {verify.pendingCount > 0 && (
          <div className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-warning">
              {verify.pendingCount} célula(s) obrigatória(s) ainda pendente(s):
            </p>
            <ul className="space-y-0.5">
              {verify.pending.slice(0, 8).map((p) => (
                <li key={p.address}>
                  • {p.label} <span className="text-muted-foreground/70">({p.address})</span>
                </li>
              ))}
              {verify.pending.length > 8 && <li>• …</li>}
            </ul>
            <p>
              O download <strong>não</strong> é bloqueado — mas o arquivo sairá com células a preencher.
            </p>
          </div>
        )}

        {verify.ok && (
          <p className="text-xs text-success">
            Estrutura completa, sem pendências e preenchimento em {verify.progressPercent}% — pode exportar.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ShareDialog({ sheetId, disabled }: { sheetId: string; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<'VIEW' | 'EDIT'>('VIEW');
  const [expiresAt, setExpiresAt] = useState('');
  const { data: sharesData } = useSheetShares(sheetId);
  const createShare = useCreateShare(sheetId);
  const revokeShare = useRevokeShare(sheetId);
  const [createdToken, setCreatedToken] = useState<string | null>(null);

  const shares = sharesData?.data ?? [];

  const handleCreate = async () => {
    const result = await createShare.mutateAsync({
      role,
      ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
    });
    setCreatedToken(result.url ?? null);
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} disabled={disabled}>
        <Share2 className="h-4 w-4 mr-1.5" /> Compartilhar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Compartilhamento por link</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground">Permissão do link</label>
                <select
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'VIEW' | 'EDIT')}
                >
                  <option value="VIEW">Visualização</option>
                  <option value="EDIT">Edição</option>
                </select>
              </div>
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground">Expira em (opcional)</label>
                <input
                  type="date"
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </div>
              <Button onClick={handleCreate} disabled={createShare.isPending}>
                Criar link
              </Button>
            </div>

            {createdToken && (
              <div className="rounded-lg border border-success/50 bg-success/10 p-3 space-y-2">
                <p className="text-sm font-medium text-foreground">Link criado — copie agora (não será exibido novamente):</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 break-all rounded-md bg-muted px-2 py-1.5 text-xs">
                    {typeof window !== 'undefined' ? `${window.location.origin}${createdToken}` : createdToken}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}${createdToken}`);
                      toast.success('Link copiado.');
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">Links existentes</h4>
              {shares.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum link criado ainda.</p>
              )}
              {shares.map((share) => (
                <div key={share.id} className="flex items-center justify-between rounded-lg border border-border p-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <Badge variant={share.active ? (share.role === 'EDIT' ? 'info' : 'default') : 'default'}>
                      {share.role === 'EDIT' ? 'Edição' : 'Visualização'}
                    </Badge>
                    <span className="text-muted-foreground text-xs">
                      {share.active
                        ? share.expiresAt
                          ? `expira em ${new Date(share.expiresAt).toLocaleDateString('pt-BR')}`
                          : 'sem expiração'
                        : 'revogado'}
                    </span>
                  </div>
                  {share.active && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => revokeShare.mutate(share.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-1" /> Revogar
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function VersionsDialog({
  sheetId, onRestore, disabled,
}: {
  sheetId: string;
  onRestore: (version: number) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { data: versionsData } = useSheetVersions(sheetId);
  const [confirmVersion, setConfirmVersion] = useState<number | null>(null);
  const versions = versionsData?.data ?? [];

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <History className="h-4 w-4 mr-1.5" /> Versões
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Histórico de versões</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {versions.map((v) => (
              <div key={v.version} className="flex items-center justify-between rounded-lg border border-border p-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Badge variant="default">v{v.version}</Badge>
                    {v.changes}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {new Date(v.createdAt).toLocaleString('pt-BR')} • preenchimento {v.meta?.progressPercent ?? 0}%
                  </p>
                </div>
                {!disabled && (
                  <Button variant="outline" size="sm" onClick={() => setConfirmVersion(v.version)}>
                    Restaurar
                  </Button>
                )}
              </div>
            ))}
            {versions.length === 0 && <p className="text-sm text-muted-foreground">Sem versões.</p>}
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmVersion !== null}
        onOpenChange={(o) => !o && setConfirmVersion(null)}
        title={`Restaurar versão ${confirmVersion ?? ''}`}
        description="O conteúdo atual será substituído pelo da versão selecionada e uma nova versão será criada."
        confirmLabel="Restaurar"
        variant="warning"
        onConfirm={() => {
          if (confirmVersion !== null) {
            onRestore(confirmVersion);
            setConfirmVersion(null);
            setOpen(false);
          }
        }}
      />
    </>
  );
}

function CloseConfirm({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Lock className="h-4 w-4 mr-1.5" /> Encerrar
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Encerrar planilha"
        description="Ao encerrar, a planilha será travada para edição e uma versão final será registrada. Você poderá reabri-la depois."
        confirmLabel="Encerrar"
        variant="warning"
        onConfirm={onConfirm}
      />
    </>
  );
}

function DuplicateDialog({
  onDuplicate,
}: {
  onDuplicate: (dto: { referenceDate: string; referenceEndAt?: string; period?: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [referenceDate, setReferenceDate] = useState('');
  const [referenceEndAt, setReferenceEndAt] = useState('');

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Copy className="h-4 w-4 mr-1.5" /> Duplicar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Duplicar para novo período</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Nova data de referência *</label>
              <input
                type="date"
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                value={referenceDate}
                onChange={(e) => setReferenceDate(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Data final (opcional)</label>
              <input
                type="date"
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm mt-1"
                value={referenceEndAt}
                onChange={(e) => setReferenceEndAt(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={!referenceDate}
              onClick={() => {
                onDuplicate({
                  referenceDate,
                  ...(referenceEndAt ? { referenceEndAt } : {}),
                });
                setOpen(false);
              }}
            >
              <FileSpreadsheet className="h-4 w-4 mr-1.5" /> Duplicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
