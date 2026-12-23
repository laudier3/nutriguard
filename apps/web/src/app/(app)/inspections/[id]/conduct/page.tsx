'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Camera, MapPin, CheckCircle2, XCircle,
  AlertTriangle, ChevronRight, ChevronLeft, Clock,
  Star, Loader2, Ban, CloudUpload, HardDrive,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useInspection, useCompleteInspection } from '@/hooks/use-inspections';
import { inspectionsApi } from '@/lib/api-services';
import { enqueueOffline } from '@/lib/offline-queue';
import {
  saveInspectionDraft,
  loadInspectionDraft,
  removeInspectionDraftQuestions,
  clearInspectionDraft,
  type DraftAnswer,
} from '@/lib/inspection-draft';

interface QuestionState {
  questionId: string;
  sectionId: string;
  value: any;
  answered: boolean;
  notes?: string;
  /** Fotos anexadas a QUALQUER item (reteste 23/12) — data URLs locais */
  photos?: string[];
}

/** Valor conta como respondido se não for vazio, lista vazia ou '[]'. */
function isAnsweredValue(question: any, value: any): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') {
    const t = value.trim();
    if (t === '' || t === '[]') return false;
  }
  if (Array.isArray(value) && value.length === 0) return false;
  return true;
}

export default function InspectionConductPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { data: insp, isLoading, error, refetch } = useInspection(id);
  const completeInspection = useCompleteInspection();

  const [currentSection, setCurrentSection] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuestionState>>({});
  const [submitting, setSubmitting] = useState(false);
  const [answersInitialized, setAnswersInitialized] = useState(false);
  const [offlinePending, setOfflinePending] = useState(false);
  // Reteste 23/12: selo de estado do salvamento local (sempre visível)
  const [saveBadge, setSaveBadge] = useState<'idle' | 'saved-local' | 'synced'>('idle');
  const saveBadgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSaveBadge = useCallback((badge: 'saved-local' | 'synced', ms = 4000) => {
    setSaveBadge(badge);
    if (saveBadgeTimer.current) clearTimeout(saveBadgeTimer.current);
    saveBadgeTimer.current = setTimeout(() => setSaveBadge('idle'), ms);
  }, []);

  // Init answers from loaded inspection data + restauração do rascunho local
  useEffect(() => {
    if (!insp || answersInitialized) return;
    const map: Record<string, QuestionState> = {};
    const answerMap = (insp as any).answerMap || {};
    const sections = insp.checklist?.sections || [];

    for (const section of sections) {
      for (const question of section.questions || []) {
        const existing = answerMap[question.id];
        // Respostas Sim/Não podem vir como texto ('yes'/'no') ou booleano
        const value = existing?.value ?? (
          typeof existing?.booleanValue === 'boolean'
            ? (existing.booleanValue ? 'yes' : 'no')
            : (question.type === 'RATING' ? 0 : question.type === 'PHOTO' ? [] : '')
        );
        map[question.id] = {
          questionId: question.id,
          sectionId: section.id,
          value,
          answered: !!existing,
          notes: existing?.notes ?? '',
          photos: existing?.photos ?? [],
        };
      }
    }

    // Restaura o rascunho local (reteste 23/12): respostas/observações/fotos
    // salvas neste aparelho e ainda não confirmadas pelo servidor vencem o
    // estado vindo da API — recarregar/fechar nunca zera o que foi marcado.
    // Se o servidor tiver uma edição MAIS RECENTE (outro aparelho), ele vence.
    loadInspectionDraft(id).then((draft) => {
      if (!draft) { setAnswers(map); setAnswersInitialized(true); return; }
      let restored = 0;
      for (const [qid, d] of Object.entries(draft.answers)) {
        if (!map[qid]) continue; // pergunta removida do checklist
        const serverTs = (answerMap[qid]?.updatedAt || answerMap[qid]?.answeredAt)
          ? new Date(answerMap[qid].updatedAt || answerMap[qid].answeredAt).getTime()
          : 0;
        if (answerMap[qid] && serverTs > (d.savedAt ?? 0)) continue; // servidor mais novo
        map[qid] = {
          questionId: d.questionId,
          sectionId: d.sectionId,
          value: d.value,
          answered: d.answered,
          notes: d.notes ?? '',
          photos: d.photos ?? [],
        };
        restored++;
      }
      if (restored > 0) {
        toast.info(`Respostas restauradas deste aparelho (${restored} item(ns)).`, { id: 'draft-restored' });
        showSaveBadge('saved-local', 5000);
      }
      setAnswers(map);
      setAnswersInitialized(true);
    }).catch(() => {
      setAnswers(map);
      setAnswersInitialized(true);
    });
  }, [insp, answersInitialized, id, showSaveBadge]);

  const sections = insp?.checklist?.sections || [];
  const section = sections[currentSection];
  const totalQuestions = sections.reduce((sum: number, s: any) => sum + (s.questions?.length || 0), 0);
  const answeredCount = Object.values(answers).filter((a) => a.answered).length;

  const setNotes = (questionId: string, notes: string) => {
    setAnswers((prev) => {
      const current = prev[questionId];
      if (!current) return prev;
      return { ...prev, [questionId]: { ...current, notes } };
    });
  };

  // ── Reteste 23/12: autosave NA HORA em IndexedDB (debounce 700ms) ────────
  // Toda resposta/observação/foto é persistida neste aparelho segundos após
  // a mudança — recarregar a página ou fechar o app nunca zera o progresso,
  // com ou sem internet.
  useEffect(() => {
    if (!answersInitialized) return;
    const timer = setTimeout(() => {
      const draftAnswers: Record<string, DraftAnswer> = {};
      for (const a of Object.values(answers)) {
        if (!a.answered && !(a.notes ?? '').trim() && !(a.photos?.length)) continue;
        draftAnswers[a.questionId] = {
          questionId: a.questionId,
          sectionId: a.sectionId,
          value: a.value,
          answered: a.answered,
          notes: a.notes ?? '',
          photos: a.photos ?? [],
          savedAt: Date.now(),
        };
      }
      void saveInspectionDraft(id, draftAnswers).then(() => {
        if (Object.keys(draftAnswers).length > 0) showSaveBadge('saved-local');
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [answers, answersInitialized, id, showSaveBadge]);

  // ── Sincronização automática ao voltar o sinal ──────────────────────────
  // (1) Evento online: envia a seção atual ao servidor assim que a conexão
  //     volta — sem esperar o usuário clicar em "Próxima";
  // (2) Fila do aparelho esvaziada (ng:offline-synced): tudo confirmado no
  //     servidor, o rascunho local pode ser limpo.
  const submitRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    submitRef.current = submitAnswers;
  });
  useEffect(() => {
    if (!answersInitialized) return;
    const onOnline = () => {
      if (navigator.onLine) void submitRef.current();
    };
    const onSynced = () => {
      void clearInspectionDraft(id);
      showSaveBadge('synced', 3000);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('ng:offline-synced', onSynced);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('ng:offline-synced', onSynced);
    };
  }, [answersInitialized, id, showSaveBadge]);

  /** Anexa uma foto a QUALQUER item (Sim/Não, múltipla, texto etc.). */
  const addPhoto = (questionId: string, sectionId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 800;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        setAnswers((prev) => {
          const current = prev[questionId];
          if (!current) return prev;
          return {
            ...prev,
            [questionId]: {
              ...current,
              photos: [...(current.photos ?? []), dataUrl],
            },
          };
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const answerQuestion = (sectionId: string, question: any, value: any) => {
    setAnswers((prev) => ({
      ...prev,
      [question.id]: {
        questionId: question.id,
        sectionId,
        value: question.type === 'PHOTO'
          ? [...((prev[question.id]?.value) || []), value]
          : value,
        // Múltipla escolha sem nenhuma alternativa marcada ([]) volta a
        // contar como NÃO respondida — obrigatórias bloqueiam o envio.
        answered: isAnsweredValue(question, value),
        notes: prev[question.id]?.notes ?? '',
      },
    }));
  };

  // Submit answers for current section
  const submitAnswers = async () => {
    if (!section) return;
    const sectionAnswers = section.questions
      .map((q: any) => answers[q.id])
      .filter(Boolean)
      .filter((a: QuestionState) => a.answered)
      .map((a: QuestionState) => {
        const question = section.questions.find((q: any) => q.id === a.questionId);
        return {
          questionId: a.questionId,
          sectionId: a.sectionId,
          value: a.value,
          notes: a.notes || undefined,
          // Fotos anexadas ao item (reteste 23/12) — vão junto da resposta
          photos: a.photos?.length ? a.photos : undefined,
          // Sim/Não também grava o booleano — score e relatório dependem dele
          ...(question?.type === 'YES_NO' ? { booleanValue: a.value === 'yes' } : {}),
          // Numérica grava numericValue — o score pondera (numericValue / maxValue)
          ...(question?.type === 'NUMERIC' && a.value !== '' && a.value != null
            ? { numericValue: Number(a.value) }
            : {}),
        };
      });

    if (sectionAnswers.length === 0) return;
    try {
      await inspectionsApi.submitAnswers(id, { answers: sectionAnswers });
      setOfflinePending(false);
      showSaveBadge('synced', 3000);
      // Confirmado pelo servidor: remove essas perguntas do rascunho local
      await removeInspectionDraftQuestions(id, sectionAnswers.map((a: { questionId: string }) => a.questionId));
    } catch (err: any) {
      // Item 2 dos diferenciais: sem conexão → salva na fila do aparelho.
      // O OfflineSync reenvia automaticamente quando o sinal voltar.
      const isNetworkError = !err?.response || err?.code === "ERR_NETWORK" || err?.message?.includes("Network");
      if (isNetworkError) {
        await enqueueOffline("POST", `/api/v1/inspections/${id}/answers`, { answers: sectionAnswers });
        setOfflinePending(true);
        toast.info("Sem conexão — respostas salvas neste aparelho e serão sincronizadas automaticamente.", { id: "offline-answers" });
        showSaveBadge('saved-local', 5000);
      }
      // outros erros: silencioso (retry na próxima seção)
    }
  };

  const goToSection = async (idx: number) => {
    await submitAnswers();
    setCurrentSection(idx);
  };

  const handleFinish = async () => {
    // Check required questions (múltipla escolha vazia = não respondida)
    const missing: string[] = [];
    for (const sec of sections) {
      for (const q of sec.questions || []) {
        if (q.required && !isAnsweredValue(q, answers[q.id]?.value)) {
          missing.push(`"${q.text}"`);
        }
      }
    }
    if (missing.length > 0) {
      toast.error(`${missing.length} pergunta(s) obrigatória(s) não respondida(s)`);
      return;
    }

    setSubmitting(true);
    try {
      // Submit all remaining answers
      const questionById = new Map<string, any>();
      for (const sec of sections) {
        for (const q of sec.questions || []) questionById.set(q.id, q);
      }
      const allAnswers = Object.values(answers)
        .filter((a) => a.answered)
        .map((a) => {
          const question = questionById.get(a.questionId);
          return {
            questionId: a.questionId,
            sectionId: a.sectionId,
            value: a.value,
            notes: a.notes || undefined,
            photos: a.photos?.length ? a.photos : undefined,
            ...(question?.type === 'YES_NO' ? { booleanValue: a.value === 'yes' } : {}),
          };
        });
      if (allAnswers.length > 0) {
        try {
          await inspectionsApi.submitAnswers(id, { answers: allAnswers });
        } catch (err: any) {
          const isNetworkError = !err?.response || err?.code === "ERR_NETWORK" || err?.message?.includes("Network");
          if (isNetworkError) {
            // Item 2: respostas finais entram na fila do aparelho
            await enqueueOffline("POST", `/api/v1/inspections/${id}/answers`, { answers: allAnswers });
          } else {
            throw err;
          }
        }
      }
      try {
        await completeInspection.mutateAsync(id);
        toast.success('Inspeção concluída!');
        // Tudo confirmado no servidor: o rascunho local pode ir embora
        await clearInspectionDraft(id);
        router.push(`/inspections/${id}/report`);
      } catch (err: any) {
        const isNetworkError = !err?.response || err?.code === "ERR_NETWORK" || err?.message?.includes("Network");
        if (isNetworkError) {
          // Item 2: finalização offline — o relatório fica pendente de
          // sincronização e é gerado quando o sinal voltar. O rascunho
          // local é mantido até a sincronização concluir.
          await enqueueOffline("POST", `/api/v1/inspections/${id}/complete`, {});
          toast.success("Inspeção finalizada offline — o relatório será gerado quando o aparelho sincronizar.");
          router.push(`/inspections/${id}/report`);
        } else {
          toast.error(err?.response?.data?.message || "Erro ao finalizar inspeção");
        }
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao finalizar inspeção');
    } finally {
      setSubmitting(false);
    }
  };

  const renderQuestionInput = (question: any) => {
    const state = answers[question.id];
    const value = state?.value;
    // Alternativas: formato canônico é lista de strings; aceita legado {label, value}
    const options: string[] = (Array.isArray(question.options) ? question.options : [])
      .map((o: any) => (typeof o === 'string' ? o : o?.label ?? o?.value ?? ''))
      .filter((o: string) => o.length > 0);

    switch (question.type) {
      case 'YES_NO':
        return (
          <div className="flex gap-3">
            <button
              onClick={() => answerQuestion(section!.id, question, 'yes')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 font-medium transition-all',
                value === 'yes'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600'
                  : 'border-border hover:border-emerald-500/30',
              )}
            >
              <CheckCircle2 className="h-5 w-5" /> Sim / Conforme
            </button>
            <button
              onClick={() => answerQuestion(section!.id, question, 'no')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 font-medium transition-all',
                value === 'no'
                  ? 'border-destructive bg-destructive/10 text-destructive'
                  : 'border-border hover:border-destructive/30',
              )}
            >
              <XCircle className="h-5 w-5" /> Não / Não Conforme
            </button>
            {/* Item 2 (reteste): resposta "Não se aplica" — fica fora do score */}
            <button
              onClick={() => answerQuestion(section!.id, question, 'na')}
              title="Não se aplica — este item não conta no score"
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 font-medium transition-all',
                value === 'na'
                  ? 'border-blue-500 bg-blue-500/10 text-blue-600'
                  : 'border-border hover:border-blue-500/30',
              )}
            >
              <Ban className="h-5 w-5" /> N/A
            </button>
          </div>
        );

      // Múltipla escolha — marcar várias alternativas (valor = JSON array)
      case 'MULTIPLE_CHOICE': {
        let selected: string[] = [];
        try {
          const parsed = typeof value === 'string' ? JSON.parse(value) : value;
          if (Array.isArray(parsed)) selected = parsed;
        } catch { selected = []; }
        return (
          <div className="space-y-2">
            {options.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-2">
                Nenhuma alternativa cadastrada para esta pergunta.
              </p>
            )}
            {options.map((opt) => {
              const checked = selected.includes(opt);
              return (
                <label
                  key={opt}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    checked
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:border-primary/30',
                  )}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded accent-primary"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...selected, opt]
                        : selected.filter((s) => s !== opt);
                      answerQuestion(section!.id, question, JSON.stringify(next));
                    }}
                  />
                  <span className="text-sm text-foreground">{opt}</span>
                </label>
              );
            })}
          </div>
        );
      }

      // Escolha única — marcar uma alternativa (valor = string)
      case 'SINGLE_CHOICE':
        return (
          <div className="space-y-2">
            {options.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-2">
                Nenhuma alternativa cadastrada para esta pergunta.
              </p>
            )}
            {options.map((opt) => {
              const checked = value === opt;
              return (
                <label
                  key={opt}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    checked
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:border-primary/30',
                  )}
                >
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    className="h-4 w-4 accent-primary"
                    checked={checked}
                    onChange={() => answerQuestion(section!.id, question, opt)}
                  />
                  <span className="text-sm text-foreground">{opt}</span>
                </label>
              );
            })}
          </div>
        );

      case 'NUMERIC':
        return (
          <input
            type="number"
            step="0.1"
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            placeholder="Digite o valor..."
            className="w-full text-center text-2xl font-bold py-6 rounded-xl border-2 border-border bg-background focus:border-primary focus:outline-none transition-all"
          />
        );

      case 'RATING':
        return (
          <div className="flex justify-center gap-3">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => answerQuestion(section!.id, question, star)}
                className={cn(
                  'p-4 rounded-xl border-2 transition-all',
                  (value || 0) >= star
                    ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                    : 'border-border hover:border-amber-500/30',
                )}
              >
                <Star className={cn('h-8 w-8', (value || 0) >= star ? 'fill-amber-500' : '')} />
              </button>
            ))}
          </div>
        );

      case 'TEXT':
        return (
          <textarea
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            placeholder="Digite sua observação..."
            rows={4}
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all resize-none"
          />
        );

      case 'DATE':
        return (
          <input
            type="date"
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all"
          />
        );

      case 'TIME':
        return (
          <input
            type="time"
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all"
          />
        );

      case 'GPS':
        return (
          <input
            type="text"
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            placeholder="Latitude, Longitude (ex.: -23.5505, -46.6333)"
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all"
          />
        );

      case 'SIGNATURE':
        return (
          <input
            type="text"
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            placeholder="Nome do responsável (assinatura)"
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all"
          />
        );

      case 'FILE':
        return (
          <input
            type="text"
            value={value || ''}
            onChange={(e) => answerQuestion(section!.id, question, e.target.value)}
            placeholder="Nome ou URL do arquivo anexado"
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all"
          />
        );

      case 'PHOTO': {
        // Captura real com câmera (mobile) ou galeria — a imagem é
        // redimensionada para no máx. 800px e guardada como data URL no
        // próprio aparelho; funciona OFFLINE e sincroniza depois.
        const photos = Array.isArray(value) ? value : [];
        const onPhotoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const max = 800;
              const scale = Math.min(1, max / Math.max(img.width, img.height));
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(img.width * scale);
              canvas.height = Math.round(img.height * scale);
              const ctx = canvas.getContext('2d');
              if (!ctx) return;
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
              answerQuestion(section!.id, question, dataUrl);
            };
            img.src = String(reader.result);
          };
          reader.readAsDataURL(file);
        };
        return (
          <div className="grid grid-cols-2 gap-3">
            {photos.map((photo: string, i: number) => (
              <div key={i} className="aspect-square rounded-xl bg-muted overflow-hidden relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
              </div>
            ))}
            <label className="aspect-square rounded-xl border-2 border-dashed border-border hover:border-primary flex flex-col items-center justify-center gap-2 transition-all cursor-pointer">
              <Camera className="h-8 w-8 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Tirar Foto</span>
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhotoPicked} />
            </label>
          </div>
        );
      }

      default:
        return <p className="text-sm text-muted-foreground text-center py-4">Tipo: {question.type}</p>;
    }
  };

  // ── Loading / Error ──────────────────────────────────────────────────
  if (isLoading) return <ConductSkeleton />;
  if (error) return <ErrorState title="Erro ao carregar inspeção" message={(error as any)?.message} onRetry={() => refetch()} />;
  if (!insp) return <ErrorState title="Inspeção não encontrada" />;
  if (!insp.checklist) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto" />
        <h3 className="text-lg font-bold text-foreground">Sem checklist vinculado</h3>
        <p className="text-sm text-muted-foreground">
          Esta inspeção não possui um checklist. Vincule um checklist para conduzir a inspeção.
        </p>
        <Button variant="gradient" onClick={() => router.push(`/inspections/${id}`)}>
          Voltar para inspeção
        </Button>
      </div>
    );
  }

  if (sections.length === 0) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto" />
        <h3 className="text-lg font-bold text-foreground">Checklist vazio</h3>
        <p className="text-sm text-muted-foreground">
          O checklist &quot;{insp.checklist.name}&quot; não possui seções ou perguntas.
        </p>
        <Button variant="gradient" onClick={() => router.push(`/inspections/${id}`)}>
          Voltar para inspeção
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between sticky top-0 bg-background/80 backdrop-blur z-10 py-3">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/inspections/${id}`)}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">
            {insp.checklist?.name || 'Inspeção em Andamento'}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <div className="h-1.5 w-32 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-300"
                style={{ width: `${totalQuestions > 0 ? (answeredCount / totalQuestions) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs text-muted-foreground">{answeredCount}/{totalQuestions}</span>
          </div>
        </div>
        <div className="w-10" />
      </div>

      {/* Section title */}
      {section && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="text-lg font-bold text-foreground min-w-0 break-words">{section.title}</h2>
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Reteste 23/12: selo de salvamento SEMPRE visível durante a inspeção */}
            {saveBadge === 'saved-local' && (
              <span className="flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                <HardDrive className="h-3 w-3" /> Salvo neste aparelho
              </span>
            )}
            {saveBadge === 'synced' && (
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                <CloudUpload className="h-3 w-3" /> Sincronizado
              </span>
            )}
            {offlinePending && (
              <span className="flex items-center gap-1.5 rounded-full bg-blue-100 dark:bg-blue-950/70 border border-blue-300 dark:border-blue-800 px-2.5 py-1 text-xs font-medium text-blue-800 dark:text-blue-300">
                <CloudUpload className="h-3 w-3 animate-pulse" /> Sincroniza quando houver conexão
              </span>
            )}
            <span className="text-sm text-muted-foreground">
              Seção {currentSection + 1} de {sections.length}
            </span>
          </div>
        </div>
      )}

      {/* Questions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentSection}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          className="space-y-6"
        >
          {section?.questions?.map((question: any, qIdx: number) => {
            const state = answers[question.id];
            const isAnswered = state?.answered;
            return (
              <Card key={question.id} className={cn(isAnswered && 'border-l-4 border-l-emerald-500')}>
                <CardContent className="p-4 space-y-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1 min-w-0">
                        <span className="text-xs font-bold text-muted-foreground mt-1">{qIdx + 1}.</span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{question.text}</p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {question.required && (
                              <span className="text-xs text-amber-500 flex items-center gap-0.5">
                                <AlertTriangle className="h-3 w-3" /> Obrigatório
                              </span>
                            )}
                            {question.critical && (
                              <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-600 font-medium flex items-center gap-0.5">
                                <AlertTriangle className="h-3 w-3" /> Item crítico
                              </span>
                            )}
                            <span className="text-xs text-muted-foreground">Peso: {question.weight}</span>
                            {question.reference && (
                              <span className="text-xs text-muted-foreground truncate">Ref: {question.reference}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      {isAnswered && <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />}
                    </div>
                  </div>

                  {/* Question input */}
                  {renderQuestionInput(question)}

                  {/* Observação por item (campo livre — vai para o relatório) */}
                  <textarea
                    value={state?.notes ?? ''}
                    onChange={(e) => setNotes(question.id, e.target.value)}
                    rows={2}
                    placeholder="Observação deste item (opcional) — aparece no relatório"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y"
                  />

                  {/* Reteste 23/12: foto por item — qualquer pergunta aceita
                      anexo; redimensionada para 800px e salva neste aparelho
                      (funciona offline, sincroniza junto da resposta) */}
                  {(state?.photos?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {state!.photos!.map((photo: string, i: number) => (
                        <div key={i} className="relative h-16 w-16 rounded-lg overflow-hidden border border-border">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={photo} alt={`Foto ${i + 1} do item`} className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setAnswers((prev) => ({
                              ...prev,
                              [question.id]: {
                                ...prev[question.id],
                                photos: prev[question.id]?.photos?.filter((_, idx) => idx !== i) ?? [],
                              },
                            }))}
                            aria-label={`Remover foto ${i + 1}`}
                            className="absolute top-0 right-0 bg-black/60 text-white rounded-bl p-0.5"
                          >
                            <XCircle className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border hover:border-primary px-3 py-1.5 text-xs text-muted-foreground cursor-pointer transition-colors">
                    <Camera className="h-3.5 w-3.5" />
                    Anexar foto deste item
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) addPhoto(question.id, section!.id, file);
                      }}
                    />
                  </label>

                  {/* Help text */}
                  {question.helpText && (
                    <p className="text-xs text-muted-foreground italic">{question.helpText}</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      {/* Reteste 23/12: z-50 + folga para o BottomNav do mobile — antes a
          barra ficava ATRÁS da navegação inferior e "Próxima"/"Finalizar"
          não recebiam toque no celular */}
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-t border-border p-4 pb-[max(1rem,calc(env(safe-area-inset-bottom)+4.5rem))] lg:pb-4">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Button
            variant="outline"
            className="flex-1"
            disabled={currentSection === 0}
            onClick={() => goToSection(currentSection - 1)}
          >
            <ChevronLeft className="h-4 w-4 mr-1" /> Anterior
          </Button>

          {currentSection < sections.length - 1 ? (
            <Button variant="gradient" className="flex-1" onClick={() => goToSection(currentSection + 1)}>
              Próxima <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button
              variant="gradient"
              className="flex-1"
              onClick={handleFinish}
              loading={submitting || completeInspection.isPending}
            >
              <CheckCircle2 className="h-4 w-4 mr-1" /> Finalizar Inspeção
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function ConductSkeleton() {
  return (
    <div className="max-w-lg mx-auto space-y-6 pt-4">
      <div className="flex items-center justify-between">
        <Skeleton variant="circular" className="w-10 h-10" />
        <div className="space-y-2">
          <Skeleton variant="text" className="w-40 h-5 mx-auto" />
          <Skeleton variant="text" className="w-24 h-3 mx-auto" />
        </div>
        <div className="w-10" />
      </div>
      <Skeleton variant="text" className="w-48 h-6" />
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i}><CardContent className="p-6 space-y-3">
          <Skeleton variant="text" className="w-3/4 h-4" />
          <Skeleton variant="text" className="w-full h-16" />
        </CardContent></Card>
      ))}
    </div>
  );
}
