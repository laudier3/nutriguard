'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  MessageSquareHeart, Star, Paperclip, Loader2, CheckCircle2, Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { feedbackApi, uploadApi } from '@/lib/api-services';
import { FEEDBACK_CATEGORY_LABELS, FEEDBACK_PRIORITY_LABELS } from '@/lib/feedback-labels';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

const inputCls =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all duration-200';

interface Attachment {
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

interface FormConfig {
  categories: string[];
  allowSatisfaction: boolean;
}

/**
 * Formulário de feedback (modal) — reutilizado pelo widget flutuante e pela
 * página "Meus feedbacks". Captura a página de origem automaticamente e
 * permite anexos (máx. 5, 10MB cada, upload via MinIO).
 */
export function FeedbackFormDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [config, setConfig] = useState<FormConfig | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [satisfaction, setSatisfaction] = useState<number | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    feedbackApi.config()
      .then(({ data }: any) => {
        setConfig(data);
        if (data.categories?.length > 0) setCategory((prev) => prev || data.categories[0]);
      })
      .catch(() => setConfig({ categories: Object.keys(FEEDBACK_CATEGORY_LABELS), allowSatisfaction: true }));
  }, [open]);

  const reset = useCallback(() => {
    setTitle('');
    setDescription('');
    setPriority('MEDIUM');
    setSatisfaction(null);
    setAttachments([]);
    setSent(false);
  }, []);

  const handleClose = () => {
    onOpenChange(false);
    reset();
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 5 - attachments.length;
    const selected = Array.from(files).slice(0, remaining);
    if (selected.length === 0) {
      toast.error('Máximo de 5 anexos por feedback.');
      return;
    }
    if (selected.some((f) => f.size > 10 * 1024 * 1024)) {
      toast.error('Cada anexo deve ter no máximo 10MB.');
      return;
    }

    setUploading(true);
    try {
      const uploaded: Attachment[] = [];
      for (const file of selected) {
        const { data } = await uploadApi.uploadFile(file, 'feedback');
        uploaded.push({
          objectKey: data.key,
          fileName: data.name,
          mimeType: data.mimeType,
          sizeBytes: data.size,
        });
      }
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 5));
    } catch {
      toast.error('Falha ao enviar anexo. Tente novamente.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const canSubmit = title.trim().length >= 5 && description.trim().length >= 10 && category;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;

    setSubmitting(true);
    try {
      await feedbackApi.create({
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        satisfaction,
        sourcePage: pathname ?? '/',
        attachments,
      });
      setSent(true);
      reset();
      toast.success('Feedback enviado! Obrigado por ajudar a melhorar o NutriGuards.');
    } catch (error: any) {
      const message = error?.response?.data?.message;
      toast.error(typeof message === 'string' ? message : 'Falha ao enviar o feedback. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[480px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 pr-8">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-brand">
              <MessageSquareHeart className="h-4 w-4 text-white" />
            </div>
            <div>
              <DialogTitle>Enviar feedback</DialogTitle>
              <p className="text-xs text-muted-foreground">Ajude a melhorar o NutriGuards</p>
            </div>
          </div>
        </DialogHeader>

        {sent ? (
          <div className="flex flex-col items-center justify-center gap-4 p-4 text-center">
            <CheckCircle2 className="h-12 w-12 text-success" />
            <div>
              <p className="font-semibold text-foreground">Feedback enviado!</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Obrigado por contribuir. Você pode acompanhar o andamento na página Meus feedbacks.
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleClose} variant="outline">Fechar</Button>
              <Link href="/feedback/mine" onClick={handleClose}>
                <Button>Acompanhar</Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <Label>Título</Label>
              <input
                className={inputCls}
                placeholder="Resuma sua ideia em uma frase"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
              />
            </div>

            <div>
              <Label>Descrição</Label>
              <textarea
                rows={5}
                className={inputCls}
                placeholder="Conte o que aconteceu, o que você esperava e como isso impacta seu trabalho..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={5000}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Categoria</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {(config?.categories ?? Object.keys(FEEDBACK_CATEGORY_LABELS)).map((c) => (
                      <SelectItem key={c} value={c}>{FEEDBACK_CATEGORY_LABELS[c] ?? c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Prioridade</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(FEEDBACK_PRIORITY_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {config?.allowSatisfaction !== false && (
              <div>
                <Label>Como você avalia sua experiência com o NutriGuards?</Label>
                <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Nota de satisfação">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={satisfaction === value}
                      aria-label={`${value} estrela${value > 1 ? 's' : ''}`}
                      onClick={() => setSatisfaction(satisfaction === value ? null : value)}
                      className={cn(
                        'rounded-lg p-1 transition-colors',
                        satisfaction !== null && satisfaction >= value
                          ? 'text-amber-400'
                          : 'text-muted-foreground/40 hover:text-amber-300',
                      )}
                    >
                      <Star className={cn('h-6 w-6', satisfaction !== null && satisfaction >= value && 'fill-amber-400')} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label>Anexos (opcional — prints ajudam muito)</Label>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.txt,.csv,.xlsx,.doc,.docx"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || attachments.length >= 5}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground hover:bg-accent transition-colors disabled:opacity-50"
              >
                {uploading ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Enviando...</>
                ) : (
                  <><Paperclip className="h-4 w-4" /> Anexar arquivo ({attachments.length}/5)</>
                )}
              </button>
              {attachments.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {attachments.map((a) => (
                    <li key={a.objectKey} className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                      <span className="truncate">{a.fileName}</span>
                      <button
                        type="button"
                        aria-label={`Remover ${a.fileName}`}
                        onClick={() => setAttachments((prev) => prev.filter((x) => x.objectKey !== a.objectKey))}
                        className="ml-2 text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="text-xs text-muted-foreground">
              Origem: <span className="font-mono">{pathname}</span> — enviado automaticamente.
            </p>

            <Button type="submit" disabled={!canSubmit || submitting || uploading} className="w-full">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar feedback'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
