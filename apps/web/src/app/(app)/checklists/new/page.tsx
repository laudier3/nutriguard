'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Save, ClipboardCheck, Plus, Trash2, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useCreateChecklist } from '@/hooks/use-checklists';
import { QuestionOptionsEditor } from '@/components/features/question-options-editor';
import { toast } from 'sonner';

const CATEGORIES = [
  'ANVISA', 'BPF', 'HACCP', 'ISO 22000', 'RDC 275',
  'RDC 216', 'RDC 429', 'Boas Práticas', 'Higiene',
  'Estrutura', 'Documentação', 'Fornecedores', 'Geral',
];

const QUESTION_TYPES = [
  { value: 'YES_NO', label: 'Sim/Não' },
  { value: 'MULTIPLE_CHOICE', label: 'Múltipla Escolha' },
  { value: 'SINGLE_CHOICE', label: 'Escolha Única' },
  { value: 'TEXT', label: 'Texto' },
  { value: 'NUMERIC', label: 'Numérico' },
  { value: 'RATING', label: 'Nota (Rating)' },
  { value: 'PHOTO', label: 'Foto' },
  { value: 'FILE', label: 'Arquivo' },
  { value: 'DATE', label: 'Data' },
  { value: 'TIME', label: 'Hora' },
  { value: 'GPS', label: 'Localização (GPS)' },
  { value: 'SIGNATURE', label: 'Assinatura' },
];

/** Tipos que usam alternativas (options) de resposta. */
const OPTION_TYPES = ['MULTIPLE_CHOICE', 'SINGLE_CHOICE'];

interface Section {
  tempId: string;
  name: string;
  order: number;
  questions: Question[];
}

interface Question {
  tempId: string;
  text: string;
  type: string;
  required: boolean;
  weight: number;
  order: number;
  /** Alternativas de MULTIPLE_CHOICE / SINGLE_CHOICE (lista de strings). */
  options: string[];
}

let tempIdCounter = 0;
function nextTempId() {
  return `temp_${++tempIdCounter}`;
}

export default function NewChecklistPage() {
  const router = useRouter();
  const createChecklist = useCreateChecklist();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [sections, setSections] = useState<Section[]>([
    {
      tempId: nextTempId(),
      name: 'Seção 1',
      order: 0,
      questions: [
        { tempId: nextTempId(), text: '', type: 'YES_NO', required: true, weight: 1, order: 0, options: [] },
      ],
    },
  ]);

  // Drag-and-drop state
  const [dragState, setDragState] = useState<{
    sectionTempId: string;
    questionTempId: string;
    sourceIndex: number;
  } | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        tempId: nextTempId(),
        name: `Seção ${prev.length + 1}`,
        order: prev.length,
        questions: [],
      },
    ]);
  };

  const removeSection = (tempId: string) => {
    if (sections.length <= 1) {
      toast.error('O checklist precisa ter pelo menos uma seção');
      return;
    }
    setSections((prev) => prev.filter((s) => s.tempId !== tempId));
  };

  const updateSectionName = (tempId: string, name: string) => {
    setSections((prev) => prev.map((s) => (s.tempId === tempId ? { ...s, name } : s)));
  };

  const addQuestion = (sectionTempId: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.tempId !== sectionTempId) return s;
        return {
          ...s,
          questions: [
            ...s.questions,
            {
              tempId: nextTempId(),
              text: '',
              type: 'YES_NO',
              required: true,
              weight: 1,
              order: s.questions.length,
              options: [],
            },
          ],
        };
      }),
    );
  };

  const removeQuestion = (sectionTempId: string, questionTempId: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.tempId !== sectionTempId) return s;
        return {
          ...s,
          questions: s.questions.filter((q) => q.tempId !== questionTempId),
        };
      }),
    );
  };

  // ===================================================================
  // DRAG & DROP — Reorder questions
  // ===================================================================

  const handleDragStart = (sectionTempId: string, questionTempId: string, index: number) => {
    setDragState({ sectionTempId, questionTempId, sourceIndex: index });
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (sectionTempId: string, targetIndex: number) => {
    if (!dragState || dragState.sectionTempId !== sectionTempId) {
      setDragState(null);
      setDragOverIndex(null);
      return;
    }

    const { questionTempId, sourceIndex } = dragState;
    if (sourceIndex === targetIndex) {
      setDragState(null);
      setDragOverIndex(null);
      return;
    }

    setSections((prev) =>
      prev.map((s) => {
        if (s.tempId !== sectionTempId) return s;
        const updated = [...s.questions];
        const [moved] = updated.splice(sourceIndex, 1);
        updated.splice(targetIndex, 0, moved);
        return { ...s, questions: updated };
      }),
    );

    setDragState(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragState(null);
    setDragOverIndex(null);
  };

  const updateQuestion = (sectionTempId: string, questionTempId: string, field: string, value: any) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.tempId !== sectionTempId) return s;
        return {
          ...s,
          questions: s.questions.map((q) =>
            q.tempId === questionTempId ? { ...q, [field]: value } : q,
          ),
        };
      }),
    );
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      toast.error('O nome do checklist é obrigatório');
      return;
    }

    // Filter out empty questions and remove sections with no valid questions
    const validSections = sections
      .map((s) => ({
        ...s,
        questions: s.questions.filter((q) => q.text.trim()),
      }))
      .filter((s) => s.questions.length > 0);

    if (validSections.length === 0) {
      toast.error('Adicione pelo menos uma pergunta com texto ao checklist.');
      return;
    }

    createChecklist.mutate(
      {
        name: name.trim(),
        description: description.trim() || undefined,
        category: category || undefined,
        sections: validSections.map((s, si) => ({
          title: s.name,
          order: si,
          questions: s.questions.map((q, qi) => {
            const payload: Record<string, any> = {
              text: q.text.trim(),
              type: q.type,
              required: q.required,
              weight: q.weight,
              order: qi,
            };
            // Alternativas só para múltipla escolha / escolha única
            if (OPTION_TYPES.includes(q.type)) {
              const options = (q.options || [])
                .map((o) => (o ?? '').trim())
                .filter((o) => o.length > 0);
              if (options.length > 0) payload.options = options;
            }
            return payload;
          }),
        })),
      },
      {
        onSuccess: (data: any) => {
          const id = data?.id || data?.data?.id;
          if (id) {
            toast.success('Checklist criado!');
            router.push(`/checklists/${id}`);
          }
        },
      },
    );
  };

  const totalQuestions = sections.reduce((sum, s) => sum + s.questions.length, 0);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
      <Button variant="ghost" size="sm" onClick={() => router.push('/checklists')}>
        <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
      </Button>

      <div>
        <h1 className="text-2xl font-bold text-foreground">Novo Checklist</h1>
        <p className="text-muted-foreground mt-1">Crie um modelo de checklist com seções e perguntas</p>
      </div>

      {/* Basic Info */}
      <Card>
        <CardHeader>
          <CardTitle>Informações Básicas</CardTitle>
          <CardDescription>Dados principais do checklist</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name" required>Nome do Checklist</Label>
            <Input
              id="name"
              placeholder="Ex: Checklist de Boas Práticas - RDC 275"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="desc">Descrição</Label>
            <textarea
              id="desc"
              className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring min-h-[80px] resize-y"
              placeholder="Descreva a finalidade deste checklist..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="category">Categoria</Label>
            <select
              id="category"
              className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Selecionar categoria</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Sections & Questions Builder */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Seções e Perguntas</h2>
            <p className="text-sm text-muted-foreground">
              {sections.length} seç{ sections.length !== 1 ? 'ões' : 'ão'} · {totalQuestions} pergunta{totalQuestions !== 1 ? 's' : ''}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={addSection}>
            <Plus className="h-4 w-4 mr-2" /> Adicionar Seção
          </Button>
        </div>

        <div className="space-y-4">
          {sections.map((section, si) => (
            <Card key={section.tempId} className="border-2 border-border/50">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                  <Input
                    className="text-base font-semibold border-0 bg-transparent px-0 h-auto focus-visible:ring-0"
                    placeholder="Nome da seção"
                    value={section.name}
                    onChange={(e) => updateSectionName(section.tempId, e.target.value)}
                  />
                  <Badge variant="secondary">{section.questions.length} perguntas</Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive ml-auto"
                    onClick={() => removeSection(section.tempId)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {section.questions.length === 0 ? (
                  <div className="py-6 text-center border-2 border-dashed border-border rounded-lg">
                    <p className="text-sm text-muted-foreground">Nenhuma pergunta nesta seção</p>
                  </div>
                ) : (
                  section.questions.map((q, qi) => {
                    const isDragging = dragState?.questionTempId === q.tempId;
                    const isDragOver = dragOverIndex === qi && dragState?.sectionTempId === section.tempId;
                    return (
                    <div
                      key={q.tempId}
                      draggable
                      onDragStart={() => handleDragStart(section.tempId, q.tempId, qi)}
                      onDragOver={(e) => handleDragOver(e, qi)}
                      onDragLeave={handleDragLeave}
                      onDrop={() => handleDrop(section.tempId, qi)}
                      onDragEnd={handleDragEnd}
                      className={`flex items-start gap-2 p-2 rounded-lg transition-all ${
                        isDragging ? 'opacity-30 scale-[0.98]' : ''
                      } ${isDragOver ? 'border-t-2 border-primary bg-primary/5' : 'bg-muted/30'}`}
                    >
                      <div
                        className="flex-shrink-0 mt-2 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground transition-colors"
                        title="Arraste para reordenar"
                      >
                        <GripVertical className="h-4 w-4" />
                      </div>
                      <span className="text-xs text-muted-foreground font-medium mt-2.5 w-5 text-right flex-shrink-0">
                        {qi + 1}.
                      </span>
                      <div className="flex-1 space-y-2">
                        <Input
                          className="text-sm h-9"
                          placeholder="Digite o texto da pergunta..."
                          value={q.text}
                          onChange={(e) => updateQuestion(section.tempId, q.tempId, 'text', e.target.value)}
                        />
                        <div className="flex items-center gap-2">
                          <select
                            className="text-xs rounded-md border border-input bg-transparent px-2 py-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            value={q.type}
                            onChange={(e) => updateQuestion(section.tempId, q.tempId, 'type', e.target.value)}
                          >
                            {QUESTION_TYPES.map((t) => (
                              <option key={t.value} value={t.value}>{t.label}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            className="text-xs rounded-md border border-input bg-transparent px-2 py-1 w-16 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            placeholder="Peso"
                            min={0}
                            max={10}
                            value={q.weight}
                            onChange={(e) => updateQuestion(section.tempId, q.tempId, 'weight', Math.max(0, parseInt(e.target.value) || 1))}
                            title="Peso da pergunta (1-10)"
                          />
                          <label className="flex items-center gap-1 text-xs text-muted-foreground cursor-pointer">
                            <input
                              type="checkbox"
                              className="rounded"
                              checked={q.required}
                              onChange={(e) => updateQuestion(section.tempId, q.tempId, 'required', e.target.checked)}
                            />
                            Obrigatória
                          </label>
                        </div>

                        {/* Alternativas — o texto da pergunta acima continua sempre editável,
                            independente do tipo selecionado */}
                        {OPTION_TYPES.includes(q.type) && (
                          <QuestionOptionsEditor
                            options={q.options || []}
                            onChange={(options) => updateQuestion(section.tempId, q.tempId, 'options', options)}
                          />
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive flex-shrink-0 mt-1"
                        onClick={() => removeQuestion(section.tempId, q.tempId)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                }) )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full mt-2 text-muted-foreground hover:text-foreground"
                  onClick={() => addQuestion(section.tempId)}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Pergunta
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3 pb-8">
        <Button variant="ghost" onClick={() => router.push('/checklists')}>
          Cancelar
        </Button>
        <Button variant="gradient" size="lg" onClick={handleSubmit} disabled={createChecklist.isPending}>
          {createChecklist.isPending ? (
            <>Criando...</>
          ) : (
            <><Save className="h-4 w-4 mr-2" /> Criar Checklist</>
          )}
        </Button>
      </div>
    </motion.div>
  );
}
