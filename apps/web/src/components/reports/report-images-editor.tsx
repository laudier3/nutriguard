'use client';

import { useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ImagePlus, Loader2, Trash2, RefreshCw, ArrowUp, ArrowDown,
  XCircle, UploadCloud, AlertTriangle, Plus, Type,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { reportsApi } from '@/lib/api-services';
import {
  ReportContentBlock,
  ReportContentWidth,
  REPORT_CONTENT_WIDTHS,
  REPORT_IMAGE_ACCEPT,
  REPORT_IMAGE_MAX_SIZE_MB,
  splitValidReportImageFiles,
} from '@/lib/report-images';
import { cn } from '@/lib/utils';

export interface ReportImageMeta {
  id: string;
  reportId: string;
  name: string;
  mimeType: string;
  size: number;
  hash?: string | null;
  width?: number | null;
  height?: number | null;
  url: string;
}

interface ReportImagesEditorProps {
  reportId: string;
  blocks: ReportContentBlock[];
  imagesById: Record<string, ReportImageMeta>;
  onChange: (blocks: ReportContentBlock[]) => void;
  onImagesChange: (imagesById: Record<string, ReportImageMeta>) => void;
}

/**
 * Editor de imagens do relatório — upload com progresso e cancelamento,
 * pré-visualização, legenda, redimensionamento proporcional (25–100%),
 * substituição, remoção com confirmação e reordenação.
 */
export function ReportImagesEditor({
  reportId,
  blocks,
  imagesById,
  onChange,
  onImagesChange,
}: ReportImagesEditorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadingName, setUploadingName] = useState('');
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ imageId: string; caption?: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // ── Upload ────────────────────────────────────────────────────────
  const handleFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;

      const { valid, errors } = splitValidReportImageFiles(files);
      for (const err of errors) toast.error(`${err.file}: ${err.message}`);
      if (!valid.length) return;

      setUploading(true);
      setProgress(0);
      setUploadingName(valid.length === 1 ? valid[0].name : `${valid.length} imagens`);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const { data: uploaded } = await reportsApi.uploadImages(reportId, valid, {
          signal: controller.signal,
          onProgress: setProgress,
        });

        const nextMeta = { ...imagesById };
        for (const img of uploaded) nextMeta[img.id] = img;

        onChange([
          ...blocks,
          ...uploaded.map((img: ReportImageMeta) => ({
            type: 'image' as const,
            imageId: img.id,
            widthPct: 100 as ReportContentWidth,
          })),
        ]);
        onImagesChange(nextMeta);

        toast.success(
          uploaded.length === 1
            ? `Imagem "${uploaded[0].name}" adicionada ao relatório.`
            : `${uploaded.length} imagens adicionadas ao relatório.`,
        );
      } catch (err: any) {
        if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') {
          toast.info('Upload cancelado.');
        } else {
          toast.error(
            'Erro ao enviar: ' + (err?.response?.data?.message || err?.message || 'tente novamente.'),
          );
        }
      } finally {
        setUploading(false);
        setProgress(0);
        setUploadingName('');
        abortRef.current = null;
      }
    },
    [reportId, blocks, imagesById, onChange, onImagesChange],
  );

  const cancelUpload = () => {
    abortRef.current?.abort();
  };

  const onPickFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ''; // permite escolher o mesmo arquivo de novo
    handleFiles(files);
  };

  // ── Substituição ──────────────────────────────────────────────────
  const handleReplace = async (imageId: string, file: File) => {
    const error = splitValidReportImageFiles([file]);
    if (error.errors.length) {
      toast.error(`${file.name}: ${error.errors[0].message}`);
      return;
    }

    setReplaceTargetId(imageId);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const { data: updated } = await reportsApi.replaceImage(imageId, file, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      onImagesChange({ ...imagesById, [imageId]: updated });
      toast.success(`Imagem substituída por "${updated.name}".`);
    } catch (err: any) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') {
        toast.info('Substituição cancelada.');
      } else {
        toast.error(
          'Erro ao substituir: ' + (err?.response?.data?.message || err?.message || 'tente novamente.'),
        );
      }
    } finally {
      setReplaceTargetId(null);
      setProgress(0);
      abortRef.current = null;
    }
  };

  // ── Blocos ────────────────────────────────────────────────────────
  const moveBlock = (index: number, dir: -1 | 1) => {
    const next = [...blocks];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const addTextBlock = () => {
    onChange([...blocks, { type: 'text' as const, text: '' }]);
  };

  const updateTextBlock = (index: number, text: string) => {
    onChange(blocks.map((b, i) => (i === index ? { type: 'text' as const, text } : b)));
  };

  const removeTextBlock = (index: number) => {
    onChange(blocks.filter((_, i) => i !== index));
    toast.info('Texto removido do conteúdo — salve o relatório para aplicar.');
  };

  const setCaption = (imageId: string, caption: string) => {
    onChange(
      blocks.map((b) =>
        b.type === 'image' && b.imageId === imageId ? { ...b, caption: caption || undefined } : b,
      ),
    );
  };

  const setWidth = (imageId: string, widthPct: ReportContentWidth) => {
    onChange(blocks.map((b) =>
      b.type === 'image' && b.imageId === imageId ? { ...b, widthPct } : b,
    ));
  };

  const confirmRemove = () => {
    if (!removeTarget) return;
    onChange(blocks.filter((b) => b.type !== 'image' || b.imageId !== removeTarget.imageId));
    toast.info('Imagem removida do conteúdo — salve o relatório para aplicar.');
    setRemoveTarget(null);
  };

  return (
    <div className="space-y-4">
      {/* Upload area */}
      <div
        className={cn(
          'rounded-xl border-2 border-dashed p-6 text-center transition-colors',
          dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/30',
        )}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={REPORT_IMAGE_ACCEPT}
          multiple
          data-testid="report-image-input"
          className="hidden"
          onChange={onPickFiles}
        />

        {uploading ? (
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <UploadCloud className="h-4 w-4 animate-pulse text-primary" />
              Enviando {uploadingName}… {progress}%
            </div>
            <div className="h-2 w-full max-w-sm mx-auto rounded-full bg-muted overflow-hidden">
              <motion.div
                className="h-full bg-primary"
                animate={{ width: `${progress}%` }}
                transition={{ ease: 'easeOut' }}
              />
            </div>
            <Button variant="ghost" size="sm" onClick={cancelUpload} disabled={!abortRef.current}>
              <XCircle className="h-4 w-4 mr-1.5" /> Cancelar upload
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4 mr-2" /> Adicionar imagem
              </Button>
              <Button variant="outline" onClick={addTextBlock}>
                <Plus className="h-4 w-4 mr-2" /> Adicionar texto
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Arraste imagens para cá ou clique no botão. JPG/JPEG, PNG ou WEBP
              · até {REPORT_IMAGE_MAX_SIZE_MB}MB por imagem. Textos aparecem no
              relatório e no PDF, entre as imagens.
            </p>
          </>
        )}
      </div>

      {/* Blocos */}
      {blocks.length > 0 && (
        <div className="space-y-3">
          {blocks.map((block, index) => {
            // ── Bloco de texto livre ────────────────────────────────
            if (block.type === 'text') {
              return (
                <div
                  key={`text-${index}`}
                  data-testid="report-text-block"
                  className="rounded-xl border border-border bg-card p-3 sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <Type className="h-3.5 w-3.5" /> Texto {index + 1}
                    </span>
                    <span className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Mover para cima"
                        disabled={index === 0}
                        onClick={() => moveBlock(index, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Mover para baixo"
                        disabled={index === blocks.length - 1}
                        onClick={() => moveBlock(index, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        title="Remover texto"
                        onClick={() => removeTextBlock(index)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  </div>
                  <textarea
                    value={block.text}
                    onChange={(e) => updateTextBlock(index, e.target.value)}
                    rows={5}
                    maxLength={8000}
                    placeholder="Escreva aqui o texto do relatório (análise, observações, recomendações…)"
                    className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y"
                  />
                </div>
              );
            }

            const image = imagesById[block.imageId];
            const replacing = replaceTargetId === block.imageId;
            return (
              <div
                key={block.imageId}
                data-testid="report-image-block"
                className="rounded-xl border border-border bg-card p-3 sm:p-4"
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  {/* Pré-visualização */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        Imagem {index + 1}
                        {image && (
                          <span className="ml-2 font-normal">
                            {image.name}
                            {image.width && image.height && ` · ${image.width}×${image.height}`}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Mover para cima"
                          disabled={index === 0}
                          onClick={() => moveBlock(index, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Mover para baixo"
                          disabled={index === blocks.length - 1}
                          onClick={() => moveBlock(index, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                    </div>

                    {image?.url ? (
                      <div className="rounded-lg bg-muted/40 p-2 flex items-center justify-center max-h-56 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={image.url}
                          alt={block.caption || `Imagem ${index + 1}`}
                          className="max-w-full max-h-48 object-contain rounded"
                        />
                      </div>
                    ) : (
                      <div className="rounded-lg bg-muted/40 p-6 text-center text-xs text-muted-foreground">
                        Pré-visualização indisponível
                      </div>
                    )}
                  </div>

                  {/* Controles */}
                  <div className="w-full sm:w-52 shrink-0 space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Largura</label>
                      <div className="grid grid-cols-4 gap-1">
                        {REPORT_CONTENT_WIDTHS.map((w) => (
                          <Button
                            key={w}
                            variant={block.widthPct === w ? 'default' : 'outline'}
                            size="sm"
                            className="h-8 px-0 text-xs"
                            onClick={() => setWidth(block.imageId, w)}
                          >
                            {w}%
                          </Button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">
                        Legenda (opcional)
                      </label>
                      <Input
                        value={block.caption ?? ''}
                        maxLength={280}
                        placeholder="Ex.: Fachada do estabelecimento"
                        onChange={(e) => setCaption(block.imageId, e.target.value)}
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        ref={replaceInputRef}
                        type="file"
                        accept={REPORT_IMAGE_ACCEPT}
                        data-testid="report-image-replace-input"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) handleReplace(block.imageId, file);
                        }}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={replacing || uploading}
                        onClick={() => replaceInputRef.current?.click()}
                      >
                        {replacing ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Substituir
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Remover imagem"
                        onClick={() =>
                          setRemoveTarget({ imageId: block.imageId, caption: block.caption })
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmação de exclusão */}
      <ConfirmDialog
        open={!!removeTarget}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        variant="destructive"
        title="Remover imagem?"
        description={
          removeTarget?.caption
            ? `A imagem "${removeTarget.caption}" será removida do relatório. Esta ação será aplicada ao salvar.`
            : 'A imagem será removida do relatório. Esta ação será aplicada ao salvar.'
        }
        confirmLabel="Remover"
        icon={AlertTriangle}
        onConfirm={confirmRemove}
      />
    </div>
  );
}
