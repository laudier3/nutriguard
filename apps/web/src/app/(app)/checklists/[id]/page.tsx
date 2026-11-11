'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Plus, GripVertical, Trash2, Edit, Eye,
  Save, Send, Copy, CheckCircle2, AlertTriangle,
  FileText, Hash, ListChecks, ToggleLeft, Star,
  ChevronDown, ChevronRight, Camera, MapPin, FileSignature,
  Calendar, Clock, Type, BarChart3, Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useChecklist, useUpdateChecklist, useUpdateSection, useUpdateQuestion, useDeleteSection, useAddSection, useDeleteQuestion, useAddQuestion, usePublishChecklist, useDuplicateChecklist, useReorderQuestions } from '@/hooks/use-checklists';
import { QuestionOptionsEditor } from '@/components/features/question-options-editor';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const questionTypeConfig: Record<string, { label: string; icon: any }> = {
  YES_NO:          { label: 'Sim / Não',       icon: ToggleLeft },
  MULTIPLE_CHOICE:  { label: 'Múltipla Escolha', icon: ListChecks },
  SINGLE_CHOICE:    { label: 'Escolha Única',   icon: CheckCircle2 },
  TEXT:             { label: 'Texto',            icon: Type },
  NUMERIC:          { label: 'Numérico',         icon: Hash },
  PHOTO:            { label: 'Foto',             icon: Camera },
  FILE:             { label: 'Arquivo',          icon: FileText },
  RATING:           { label: 'Avaliação',        icon: Star },
  GPS:              { label: 'Localização',      icon: MapPin },
  SIGNATURE:        { label: 'Assinatura',       icon: FileSignature },
  DATE:             { label: 'Data',             icon: Calendar },
  TIME:             { label: 'Hora',             icon: Clock },
};

/** Todos os tipos disponíveis (para o seletor de tipo na edição). */
const ALL_QUESTION_TYPES = Object.keys(questionTypeConfig);

/** Tipos que usam alternativas (options) de resposta. */
const OPTION_TYPES = ['MULTIPLE_CHOICE', 'SINGLE_CHOICE'];

export default function ChecklistDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const { data: checklist, isLoading, error, refetch } = useChecklist(id);
  const updateChecklist = useUpdateChecklist();
  const updateSection = useUpdateSection(id);
  const updateQuestion = useUpdateQuestion(id);
  const addSection = useAddSection(id);
  const deleteSection = useDeleteSection(id);
  const addQuestion = useAddQuestion(id);
  const deleteQuestion = useDeleteQuestion(id);
  const reorderQuestions = useReorderQuestions(id);
  const publishChecklist = usePublishChecklist();
  const duplicateChecklist = useDuplicateChecklist();

  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [nameInitialized, setNameInitialized] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [sectionToDelete, setSectionToDelete] = useState<string | null>(null);
  const [questionToDelete, setQuestionToDelete] = useState<{ sectionId: string; questionId: string } | null>(null);

  // Init edit fields once data loads
  if (checklist && !nameInitialized) {
    setEditName(checklist.name || '');
    setEditDescription(checklist.description || '');
    setNameInitialized(true);
  }

  // Drag-and-drop state
  const [dragState, setDragState] = useState<{
    sectionId: string;
    questionId: string;
    sourceIndex: number;
  } | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const toggleSection = (sectionId: string) => {
    const next = new Set(expandedSections);
    next.has(sectionId) ? next.delete(sectionId) : next.add(sectionId);
    setExpandedSections(next);
  };

  // Expand all on first load
  if (checklist && expandedSections.size === 0 && checklist.sections?.length > 0) {
    setExpandedSections(new Set(checklist.sections.map((s: any) => s.id)));
  }

  const handleNameChange = (name: string) => {
    if (name !== checklist?.name) {
      updateChecklist.mutate({ id, name });
    }
  };

  const handleDescriptionChange = (description: string) => {
    if (description !== checklist?.description) {
      updateChecklist.mutate({ id, description });
    }
  };

  const handleAddSection = () => {
    addSection.mutate({ title: 'Nova Seção', weight: 0 });
  };

  const handleAddQuestion = (sectionId: string) => {
    addQuestion.mutate({
      sectionId,
      text: 'Nova pergunta',
      type: 'YES_NO',
      weight: 1,
      required: true,
    });
  };

  // ===================================================================
  // DRAG & DROP — Reorder questions
  // ===================================================================

  const handleDragStart = (sectionId: string, questionId: string, index: number) => {
    setDragState({ sectionId, questionId, sourceIndex: index });
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (sectionId: string, targetIndex: number, questions: any[]) => {
    if (!dragState || dragState.sectionId !== sectionId) {
      setDragState(null);
      setDragOverIndex(null);
      return;
    }

    const { sourceIndex } = dragState;
    if (sourceIndex === targetIndex) {
      setDragState(null);
      setDragOverIndex(null);
      return;
    }

    // Build new order of question IDs
    const updated = [...questions];
    const [moved] = updated.splice(sourceIndex, 1);
    updated.splice(targetIndex, 0, moved);
    const questionIds = updated.map((q: any) => q.id);

    // Persist reorder via API
    reorderQuestions.mutate({ sectionId, questionIds });

    setDragState(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragState(null);
    setDragOverIndex(null);
  };

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar checklist"
        message={(error as any)?.message || 'Checklist não encontrado.'}
        onRetry={() => refetch()}
      />
    );
  }

  const sections = checklist?.sections || [];
  const totalQuestions = sections.reduce((sum: number, s: any) => sum + (s.questions?.length || 0), 0);
  const totalWeight = sections.reduce((sum: number, s: any) =>
    sum + (s.questions || []).reduce((ws: number, q: any) => ws + q.weight, 0), 0,
  );
  const isDraft = checklist?.status === 'DRAFT';

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton variant="text" className="w-60 h-8" />
              <Skeleton variant="text" className="w-40 h-4" />
            </div>
          ) : (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onBlur={(e) => handleNameChange(e.target.value)}
                  className="text-2xl font-bold border-none bg-transparent px-0 focus:ring-0 focus-visible:ring-0 h-auto py-0"
                />
                {checklist?.status && (
                  <Badge variant={
                    checklist.status === 'PUBLISHED' ? 'success'
                      : checklist.status === 'ARCHIVED' ? 'secondary'
                      : 'warning'
                  }>
                    {checklist.status === 'PUBLISHED' ? 'Publicado'
                      : checklist.status === 'ARCHIVED' ? 'Arquivado'
                      : 'Rascunho'}
                  </Badge>
                )}
              </div>
              <Input
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                onBlur={(e) => handleDescriptionChange(e.target.value)}
                className="text-sm text-muted-foreground border-none bg-transparent px-0 h-8 focus:ring-0 focus-visible:ring-0"
                placeholder="Adicionar descrição..."
              />
            </div>
          )}
        </div>
        {!isLoading && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => duplicateChecklist.mutate(id)}>
              <Copy className="h-4 w-4 mr-1" /> Duplicar
            </Button>
            {isDraft && (
              <Button variant="gradient" size="sm" onClick={() => { publishChecklist.mutate(id); }}>
                <Send className="h-4 w-4 mr-1" /> Publicar
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4"><Skeleton variant="text" className="w-full h-12" /></CardContent></Card>
          ))
        ) : (
          [
            { label: 'Seções', value: sections.length, icon: FileText },
            { label: 'Perguntas', value: totalQuestions, icon: ListChecks },
            { label: 'Peso Total', value: totalWeight, icon: BarChart3 },
            { label: 'Inspeções', value: checklist?._count?.inspections ?? 0, icon: CheckCircle2 },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="p-4 flex items-center gap-3">
                <Icon className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-lg font-bold text-foreground">{value}</p>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Sections */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6 space-y-3">
                <Skeleton variant="text" className="w-1/2 h-6" />
                <Skeleton variant="text" className="w-full" />
                <Skeleton variant="text" className="w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section: any, sIdx: number) => (
            <Card key={section.id} className="border-2 border-transparent hover:border-primary/20 transition-all">
              {/* Section header */}
              <div
                className="flex items-center gap-3 p-4 cursor-pointer"
                onClick={() => toggleSection(section.id)}
              >
                <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                {expandedSections.has(section.id) ? (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                )}
                <div className="flex-1" onClick={(e) => e.stopPropagation()}>
                  {isDraft ? (
                    <Input
                      defaultValue={section.title}
                      onBlur={(e) => {
                        if (e.target.value.trim() && e.target.value !== section.title) {
                          updateSection.mutate({ sectionId: section.id, title: e.target.value.trim() });
                        }
                      }}
                      className="text-base font-semibold border-none bg-transparent px-0 h-auto py-0 focus:ring-1 focus:ring-primary/30 rounded"
                    />
                  ) : (
                    <span className="text-base font-semibold">{section.title}</span>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {section.questions?.length || 0} perguntas · Peso: {section.weight}
                </span>
                {isDraft && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={(e) => { e.stopPropagation(); setSectionToDelete(section.id); }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {/* Questions */}
              {expandedSections.has(section.id) && (
                <div className="px-4 pb-4 space-y-2">
                  {(section.questions || []).map((question: any, qIdx: number) => {
                    const qType = questionTypeConfig[question.type] || questionTypeConfig.YES_NO;
                    const TypeIcon = qType.icon;
                    const isDragging = dragState?.questionId === question.id;
                    const isDragOver = dragOverIndex === qIdx && dragState?.sectionId === section.id;
                    return (
                      <div
                        key={question.id}
                        draggable={isDraft}
                        onDragStart={() => isDraft && handleDragStart(section.id, question.id, qIdx)}
                        onDragOver={(e) => isDraft && handleDragOver(e, qIdx)}
                        onDragLeave={() => isDraft && handleDragLeave()}
                        onDrop={() => isDraft && handleDrop(section.id, qIdx, section.questions || [])}
                        onDragEnd={handleDragEnd}
                        className={`flex items-center gap-3 p-3 rounded-lg transition-all group ${
                          isDragging ? 'opacity-30 scale-[0.98]' : ''
                        } ${isDragOver ? 'border-t-2 border-primary bg-primary/5' : 'bg-muted/30 hover:bg-muted/50'}`}
                      >
                        <div
                          className={`flex-shrink-0 text-muted-foreground transition-all ${isDraft ? 'cursor-grab active:cursor-grabbing hover:text-foreground' : ''}`}
                          title={isDraft ? 'Arraste para reordenar' : undefined}
                        >
                          <GripVertical className={`h-4 w-4 ${isDraft ? 'opacity-0 group-hover:opacity-100' : 'opacity-0'}`} />
                        </div>
                        <span className="text-xs font-bold text-muted-foreground w-6">{qIdx + 1}</span>
                        <div className="flex-1 min-w-0">
                          {isDraft ? (
                            <Input
                              defaultValue={question.text}
                              onBlur={(e) => {
                                if (e.target.value.trim() && e.target.value !== question.text) {
                                  updateQuestion.mutate({
                                    sectionId: section.id,
                                    questionId: question.id,
                                    text: e.target.value.trim(),
                                  });
                                }
                              }}
                              className="text-sm font-medium border-none bg-transparent px-0 h-auto py-0 focus:ring-1 focus:ring-primary/30 rounded"
                            />
                          ) : (
                            <p className="text-sm font-medium text-foreground">{question.text}</p>
                          )}
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                              <TypeIcon className="h-3 w-3" />
                              {qType.label}
                            </span>
                            <span className="text-xs text-muted-foreground">Peso: {question.weight}</span>
                            {question.required && (
                              <span className="text-xs text-amber-500 flex items-center gap-0.5">
                                <AlertTriangle className="h-2.5 w-2.5" /> Obrigatório
                              </span>
                            )}
                            {question.reference && (
                              <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                                Ref: {question.reference}
                              </span>
                            )}
                          </div>

                          {/* Tipo da pergunta + alternativas — editável apenas em rascunho.
                              O texto da pergunta acima continua sempre editável em rascunho,
                              independente do tipo. */}
                          {isDraft && (
                            <div className="mt-2 space-y-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">Tipo:</span>
                                <select
                                  className="text-xs rounded-md border border-input bg-transparent px-2 py-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                  value={question.type || 'YES_NO'}
                                  onChange={(e) =>
                                    updateQuestion.mutate({
                                      sectionId: section.id,
                                      questionId: question.id,
                                      type: e.target.value,
                                    })
                                  }
                                >
                                  {ALL_QUESTION_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                      {questionTypeConfig[t]?.label ?? t}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {OPTION_TYPES.includes(question.type) && (
                                <QuestionOptionsEditor
                                  options={question.options}
                                  onChange={(options) =>
                                    updateQuestion.mutate({
                                      sectionId: section.id,
                                      questionId: question.id,
                                      options,
                                    })
                                  }
                                />
                              )}
                            </div>
                          )}

                          {/* Alternativas somente leitura em checklists publicados */}
                          {!isDraft && OPTION_TYPES.includes(question.type) &&
                            Array.isArray(question.options) && question.options.length > 0 && (
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              {question.options.map((opt: any, oi: number) => (
                                <span
                                  key={oi}
                                  className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground"
                                >
                                  {typeof opt === 'string' ? opt : (opt?.label ?? opt?.value ?? String(opt))}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        {isDraft && (
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 touch-always-visible transition-opacity">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive"
                              onClick={() => setQuestionToDelete({ sectionId: section.id, questionId: question.id })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Add question button */}
                  {isDraft && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start text-muted-foreground hover:text-foreground"
                      onClick={() => handleAddQuestion(section.id)}
                      disabled={addQuestion.isPending}
                    >
                      <Plus className="h-4 w-4 mr-2" /> Adicionar Pergunta
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Add section */}
      {!isLoading && isDraft && (
        <Button
          variant="outline"
          className="w-full py-8 border-dashed"
          onClick={handleAddSection}
          disabled={addSection.isPending}
        >
          {addSection.isPending ? (
            <Loader2 className="h-5 w-5 mr-2 animate-spin" />
          ) : (
            <Plus className="h-5 w-5 mr-2" />
          )}
          Adicionar Seção
        </Button>
      )}

      {/* Delete Section confirmation */}
      <ConfirmDialog
        open={!!sectionToDelete}
        onOpenChange={(open) => { if (!open) setSectionToDelete(null); }}
        title="Remover Seção"
        description="Tem certeza que deseja remover esta seção e todas as suas perguntas?"
        variant="destructive"
        confirmLabel="Remover"
        onConfirm={() => {
          if (sectionToDelete) {
            deleteSection.mutate(sectionToDelete);
            setSectionToDelete(null);
          }
        }}
        loading={deleteSection.isPending}
      />

      {/* Delete Question confirmation */}
      <ConfirmDialog
        open={!!questionToDelete}
        onOpenChange={(open) => { if (!open) setQuestionToDelete(null); }}
        title="Remover Pergunta"
        description="Tem certeza que deseja remover esta pergunta?"
        variant="destructive"
        confirmLabel="Remover"
        onConfirm={() => {
          if (questionToDelete) {
            deleteQuestion.mutate({
              sectionId: questionToDelete.sectionId,
              questionId: questionToDelete.questionId,
            });
            setQuestionToDelete(null);
          }
        }}
        loading={deleteQuestion.isPending}
      />
    </motion.div>
  );
}
