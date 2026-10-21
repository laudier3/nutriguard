'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ThumbsUp, Loader2, Send, Trash2, Sparkles, ShieldCheck, Paperclip,
  Star, ExternalLink, Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';
import { feedbackApi, adminFeedbackApi, adminApi, uploadApi } from '@/lib/api-services';
import {
  FEEDBACK_CATEGORY_LABELS, FEEDBACK_CATEGORY_ICONS,
  FEEDBACK_PRIORITY_LABELS, FEEDBACK_PRIORITY_VARIANTS,
  FEEDBACK_STATUS_LABELS, FEEDBACK_STATUS_VARIANTS, FEEDBACK_STATUS_ORDER,
} from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';

const inputCls =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all duration-200';

interface FeedbackDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feedbackId: string | null;
  /** 'user' = portal/meus feedbacks; 'admin' = painel administrativo */
  variant: 'user' | 'admin';
  onChanged?: () => void;
}

/**
 * Detalhe do feedback com conversa (comentários), histórico de status,
 * votos e — no painel admin — triagem (status, prioridade, responsável,
 * moderação), resposta oficial, resumo por IA e exclusão.
 */
export function FeedbackDetailDialog({ open, onOpenChange, feedbackId, variant, onChanged }: FeedbackDetailDialogProps) {
  const { user } = useAuth();

  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [posting, setPosting] = useState(false);
  const [voting, setVoting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Admin-only state
  const [admins, setAdmins] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [aiSummary, setAiSummary] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const isAdmin = variant === 'admin';

  const load = useCallback(async () => {
    if (!feedbackId) return;
    setLoading(true);
    setError(null);
    setDetail(null);
    setAiSummary(null);
    setNote('');
    try {
      const { data } = isAdmin
        ? await adminFeedbackApi.getById(feedbackId)
        : await feedbackApi.getById(feedbackId);
      setDetail(data);
      if (isAdmin) {
        setStatus(data.status);
        setPriority(data.priority);
        setAssignedToId(data.assignedToId ?? '');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Falha ao carregar o feedback.');
    } finally {
      setLoading(false);
    }
  }, [feedbackId, isAdmin]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (open && isAdmin) {
      adminApi.getUsers({ role: 'SUPER_ADMIN', limit: 50 })
        .then(({ data }: any) => setAdmins(data?.data ?? data ?? []))
        .catch(() => setAdmins([]));
    }
  }, [open, isAdmin]);

  const handleVote = async () => {
    if (!detail || voting) return;
    setVoting(true);
    try {
      if (detail.myVote) {
        await feedbackApi.unvote(detail.id);
      } else {
        await feedbackApi.vote(detail.id);
      }
      await load();
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao votar.');
    } finally {
      setVoting(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || comment.trim().length < 2 || posting) return;
    setPosting(true);
    try {
      if (isAdmin) {
        await adminFeedbackApi.reply(detail.id, { body: comment.trim() });
      } else {
        await feedbackApi.addComment(detail.id, { body: comment.trim() });
      }
      setComment('');
      await load();
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao comentar.');
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!detail) return;
    try {
      if (isAdmin) {
        await adminFeedbackApi.deleteComment(detail.id, commentId);
      } else {
        await feedbackApi.deleteComment(detail.id, commentId);
      }
      await load();
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao excluir o comentário.');
    }
  };

  const handleSaveTriage = async () => {
    if (!detail || saving) return;
    setSaving(true);
    try {
      await adminFeedbackApi.update(detail.id, {
        status,
        priority,
        assignedToId: assignedToId || null,
        isPublic: detail.isPublic,
        note: note.trim() || undefined,
      });
      setNote('');
      await load();
      onChanged?.();
      toast.success('Feedback atualizado.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao atualizar.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublic = async () => {
    if (!detail || saving) return;
    setSaving(true);
    try {
      await adminFeedbackApi.update(detail.id, { isPublic: !detail.isPublic });
      await load();
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao atualizar a visibilidade.');
    } finally {
      setSaving(false);
    }
  };

  const handleAiSummary = async () => {
    if (!detail || aiLoading) return;
    setAiLoading(true);
    setAiSummary(null);
    try {
      const { data } = await adminFeedbackApi.aiSummary(detail.id);
      setAiSummary(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha na análise de IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!detail || deleting) return;
    setDeleting(true);
    try {
      await adminFeedbackApi.delete(detail.id);
      setConfirmDelete(false);
      onOpenChange(false);
      onChanged?.();
      toast.success('Feedback excluído.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao excluir.');
    } finally {
      setDeleting(false);
    }
  };

  const openAttachment = async (key: string) => {
    try {
      const { data } = await uploadApi.getSignedUrl({ key, expiresIn: 3600 });
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Falha ao abrir o anexo.');
    }
  };

  const canDeleteComment = (comment: any) =>
    isAdmin || comment.authorId === user?.id || user?.role === 'SUPER_ADMIN';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] max-h-[92vh] overflow-y-auto">
        {loading && (
          <div className="space-y-3 py-2">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}

        {error && (
          <div className="py-6 text-center text-sm text-destructive">{error}</div>
        )}

        {detail && (
          <>
            <DialogHeader className="text-left">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                {(() => {
                  const Icon = FEEDBACK_CATEGORY_ICONS[detail.category] ?? Sparkles;
                  return <Icon className="h-4 w-4 text-primary" aria-hidden />;
                })()}
                <Badge variant="outline">{FEEDBACK_CATEGORY_LABELS[detail.category] ?? detail.category}</Badge>
                <Badge variant={FEEDBACK_PRIORITY_VARIANTS[detail.priority] ?? 'info'}>
                  Prioridade {FEEDBACK_PRIORITY_LABELS[detail.priority] ?? detail.priority}
                </Badge>
                <Badge variant={FEEDBACK_STATUS_VARIANTS[detail.status] ?? 'outline'}>
                  {FEEDBACK_STATUS_LABELS[detail.status] ?? detail.status}
                </Badge>
                {detail.isPublic && <Badge variant="success">Público</Badge>}
              </div>
              <DialogTitle className="pt-2">{detail.title}</DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span>{detail.author?.name ?? 'Usuário'}</span>
                <span aria-hidden>•</span>
                <span>{new Date(detail.createdAt).toLocaleDateString('pt-BR')}</span>
                {detail.company && (
                  <>
                    <span aria-hidden>•</span>
                    <span>{detail.company.name}</span>
                  </>
                )}
                {detail.satisfaction != null && (
                  <>
                    <span aria-hidden>•</span>
                    <span className="flex items-center gap-0.5 text-amber-500">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                      {detail.satisfaction}/5
                    </span>
                  </>
                )}
              </DialogDescription>
            </DialogHeader>

            <p className="whitespace-pre-wrap text-sm text-foreground">{detail.description}</p>

            {detail.attachments?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {detail.attachments.map((a: any) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openAttachment(a.objectKey)}
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-foreground hover:bg-accent transition-colors"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    <span className="max-w-[180px] truncate">{a.fileName}</span>
                    <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden />
                  </button>
                ))}
              </div>
            )}

            {/* Voto (portal — apenas públicos) */}
            {!isAdmin && detail.isPublic && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={detail.myVote ? 'default' : 'outline'}
                  onClick={handleVote}
                  disabled={voting || detail.authorId === user?.id}
                  title={detail.authorId === user?.id ? 'Você não pode votar no próprio feedback' : undefined}
                  aria-pressed={detail.myVote}
                >
                  {voting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
                  {detail.myVote ? 'Votado' : 'Votar'} ({detail._count?.votes ?? 0})
                </Button>
              </div>
            )}

            {/* ── ADMIN: triagem ─────────────────────────────── */}
            {isAdmin && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Triagem</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Status</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {FEEDBACK_STATUS_ORDER.map((s) => (
                          <SelectItem key={s} value={s}>{FEEDBACK_STATUS_LABELS[s]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Prioridade</Label>
                    <Select value={priority} onValueChange={setPriority}>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(FEEDBACK_PRIORITY_LABELS).map(([v, l]) => (
                          <SelectItem key={v} value={v}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Responsável</Label>
                    <Select value={assignedToId || 'none'} onValueChange={(v) => setAssignedToId(v === 'none' ? '' : v)}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Sem responsável" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem responsável</SelectItem>
                        {admins.map((a: any) => (
                          <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end pb-1">
                    <Button
                      type="button"
                      variant={detail.isPublic ? 'outline' : 'default'}
                      size="sm"
                      onClick={handleTogglePublic}
                      disabled={saving}
                      className="w-full"
                    >
                      {detail.isPublic ? 'Tornar privado' : 'Publicar no portal'}
                    </Button>
                  </div>
                </div>
                <div>
                  <Label>Nota interna (aparece no histórico se o status mudar)</Label>
                  <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: em triagem com o time de produto" maxLength={500} />
                </div>
                <Button type="button" size="sm" onClick={handleSaveTriage} disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar triagem'}
                </Button>
              </div>
            )}

            {/* ── Histórico de status ─────────────────────────── */}
            {detail.statusEvents?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Histórico de status</p>
                <ol className="space-y-1.5">
                  {detail.statusEvents.map((ev: any) => (
                    <li key={ev.id} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <Clock className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden />
                      <span>
                        {ev.fromStatus ? (
                          <>
                            {FEEDBACK_STATUS_LABELS[ev.fromStatus] ?? ev.fromStatus} → {FEEDBACK_STATUS_LABELS[ev.toStatus] ?? ev.toStatus}
                          </>
                        ) : (
                          <>{FEEDBACK_STATUS_LABELS[ev.toStatus] ?? ev.toStatus}</>
                        )}
                        {' '}por {ev.changedBy?.name ?? '—'} em {new Date(ev.createdAt).toLocaleDateString('pt-BR')}
                        {ev.note && <span className="block text-muted-foreground/80">“{ev.note}”</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* ── IA: resumo da conversa (admin) ───────────────── */}
            {isAdmin && detail.comments?.length > 0 && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden /> Resumo da conversa (IA)
                  </p>
                  <Button type="button" size="sm" variant="outline" onClick={handleAiSummary} disabled={aiLoading}>
                    {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gerar'}
                  </Button>
                </div>
                {aiSummary && (
                  <div className="mt-2 space-y-1 text-sm text-foreground">
                    <p>{aiSummary.summary}</p>
                    {aiSummary.sentiment && (
                      <Badge variant={aiSummary.sentiment === 'POSITIVO' ? 'success' : aiSummary.sentiment === 'NEGATIVO' ? 'destructive' : 'info'}>
                        Sentimento: {aiSummary.sentiment}
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Conversa ─────────────────────────────────────── */}
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Conversa ({detail.comments?.length ?? 0})
              </p>
              {(!detail.comments || detail.comments.length === 0) && (
                <p className="text-sm text-muted-foreground">Ainda não há comentários. Seja o primeiro a falar!</p>
              )}
              <ul className="space-y-3">
                {detail.comments?.map((c: any) => (
                  <li key={c.id} className={cn('rounded-xl border p-3', c.isAdminReply ? 'border-primary/30 bg-primary/5' : 'border-border bg-muted/30')}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{c.author?.name ?? 'Usuário'}</span>
                        {c.isAdminReply && (
                          <Badge variant="default" size="sm" className="gap-1">
                            <ShieldCheck className="h-3 w-3" aria-hidden /> Time NutriGuards
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {new Date(c.createdAt).toLocaleDateString('pt-BR')}
                        </span>
                        {canDeleteComment(c) && (
                          <button
                            type="button"
                            aria-label="Excluir comentário"
                            onClick={() => handleDeleteComment(c.id)}
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{c.body}</p>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleComment} className="flex gap-2">
                <input
                  className={inputCls}
                  placeholder={isAdmin ? 'Responder o autor...' : 'Escreva um comentário...'}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={2000}
                  aria-label="Comentário"
                />
                <Button type="submit" size="icon" disabled={comment.trim().length < 2 || posting} aria-label="Enviar comentário">
                  {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </form>
            </div>

            {/* ── ADMIN: exclusão ──────────────────────────────── */}
            {isAdmin && (
              <div className="flex justify-end border-t border-border pt-3">
                <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4" /> Excluir feedback
                </Button>
              </div>
            )}
          </>
        )}
      </DialogContent>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir feedback"
        description="Esta ação remove o feedback, votos, comentários e anexos permanentemente. Deseja continuar?"
        variant="destructive"
        confirmLabel="Excluir"
        onConfirm={handleDelete}
        loading={deleting}
      />
    </Dialog>
  );
}
