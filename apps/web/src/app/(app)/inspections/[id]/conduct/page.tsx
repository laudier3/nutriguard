'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Camera, MapPin, CheckCircle2, XCircle,
  AlertTriangle, ChevronRight, ChevronLeft, Clock,
  PenLine, Star, Image, Navigation,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// Mock checklist sections for conducting the inspection
const mockSections = [
  {
    id: 's1', title: 'Higiene Pessoal', order: 0,
    questions: [
      { id: 'q1', text: 'Funcionários usam uniformes limpos?', type: 'YES_NO', weight: 3, required: true, answered: null },
      { id: 'q2', text: 'Lavatório possui sabonete e papel toalha?', type: 'YES_NO', weight: 3, required: true, answered: null },
      { id: 'q3', text: 'Registro fotográfico da área de lavagem', type: 'PHOTO', weight: 2, required: false, answered: null, photos: [] as string[] },
    ],
  },
  {
    id: 's2', title: 'Controle de Temperatura', order: 1,
    questions: [
      { id: 'q4', text: 'Temperatura do freezer (°C)', type: 'NUMERIC', weight: 5, required: true, answered: null, value: '' },
      { id: 'q5', text: 'Temperatura da geladeira (°C)', type: 'NUMERIC', weight: 5, required: true, answered: null, value: '' },
    ],
  },
  {
    id: 's3', title: 'Estrutura Física', order: 2,
    questions: [
      { id: 'q6', text: 'Pisos e paredes em bom estado de conservação?', type: 'YES_NO', weight: 2, required: true, answered: null },
      { id: 'q7', text: 'Avalie a iluminação do ambiente (0-5)', type: 'RATING', weight: 3, required: true, answered: null, rating: 0 },
      { id: 'q8', text: 'Observações sobre a estrutura', type: 'TEXT', weight: 1, required: false, answered: null, value: '' },
    ],
  },
];

interface Question {
  id: string;
  text: string;
  type: string;
  weight: number;
  required: boolean;
  answered: boolean | null;
  photos?: string[];
  value?: string;
  rating?: number;
}

export default function InspectionConductPage() {
  const [currentSection, setCurrentSection] = useState(0);
  const [sections, setSections] = useState(mockSections);
  const [showNonConformityModal, setShowNonConformityModal] = useState(false);
  const [currentQuestionNC, setCurrentQuestionNC] = useState<string | null>(null);

  const section = sections[currentSection];
  const progress = sections.reduce((sum, s) => {
    const answered = s.questions.filter((q) => q.answered !== null).length;
    return sum + answered;
  }, 0);
  const totalQuestions = sections.reduce((sum, s) => sum + s.questions.length, 0);

  const answerQuestion = (sectionId: string, questionId: string, value: any) => {
    setSections(sections.map((s) => {
      if (s.id !== sectionId) return s;
      return {
        ...s,
        questions: s.questions.map((q) => {
          if (q.id !== questionId) return q;
          if (q.type === 'PHOTO') {
            return { ...q, photos: [...(q.photos || []), value], answered: true };
          }
          if (q.type === 'RATING') {
            return { ...q, rating: value, answered: true };
          }
          return { ...q, value, answered: value !== null && value !== '' };
        }),
      };
    }));
  };

  const addNonConformity = (questionId: string) => {
    setCurrentQuestionNC(questionId);
    setShowNonConformityModal(true);
  };

  const renderQuestionInput = (question: Question) => {
    switch (question.type) {
      case 'YES_NO':
        return (
          <div className="flex gap-3">
            <button
              onClick={() => answerQuestion(section!.id, question.id, 'yes')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 font-medium transition-all',
                question.value === 'yes' ? 'border-success bg-success/10 text-success' : 'border-border hover:border-success/30',
              )}
            >
              <CheckCircle2 className="h-5 w-5" /> Sim / Conforme
            </button>
            <button
              onClick={() => answerQuestion(section!.id, question.id, 'no')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 font-medium transition-all',
                question.value === 'no' ? 'border-destructive bg-destructive/10 text-destructive' : 'border-border hover:border-destructive/30',
              )}
            >
              <XCircle className="h-5 w-5" /> Não / Não Conforme
            </button>
          </div>
        );

      case 'NUMERIC':
        return (
          <div>
            <input
              type="number"
              step="0.1"
              value={question.value || ''}
              onChange={(e) => answerQuestion(section!.id, question.id, e.target.value)}
              placeholder="Digite o valor..."
              className="w-full text-center text-2xl font-bold py-6 rounded-xl border-2 border-border bg-background focus:border-primary focus:outline-none transition-all"
            />
          </div>
        );

      case 'RATING':
        return (
          <div className="flex justify-center gap-3">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => answerQuestion(section!.id, question.id, star)}
                className={cn(
                  'p-4 rounded-xl border-2 transition-all',
                  (question.rating || 0) >= star
                    ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                    : 'border-border hover:border-amber-500/30',
                )}
              >
                <Star className={cn('h-8 w-8', (question.rating || 0) >= star ? 'fill-amber-500' : '')} />
              </button>
            ))}
          </div>
        );

      case 'PHOTO':
        return (
          <div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              {(question.photos || []).map((photo, i) => (
                <div key={i} className="aspect-square rounded-xl bg-muted flex items-center justify-center">
                  <Image className="h-10 w-10 text-muted-foreground" />
                </div>
              ))}
              <button
                onClick={() => answerQuestion(section!.id, question.id, `photo_${Date.now()}`)}
                className="aspect-square rounded-xl border-2 border-dashed border-border hover:border-primary flex flex-col items-center justify-center gap-2 transition-all"
              >
                <Camera className="h-8 w-8 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Tirar Foto</span>
              </button>
            </div>
          </div>
        );

      case 'TEXT':
        return (
          <textarea
            value={question.value || ''}
            onChange={(e) => answerQuestion(section!.id, question.id, e.target.value)}
            placeholder="Digite sua observação..."
            rows={4}
            className="w-full rounded-xl border-2 border-border bg-background p-4 focus:border-primary focus:outline-none transition-all resize-none"
          />
        );

      default:
        return <p className="text-muted-foreground">Tipo de pergunta não suportado</p>;
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6 pb-24">
      {/* Mobile header */}
      <div className="flex items-center justify-between sticky top-0 bg-background/80 backdrop-blur z-10 py-3">
        <Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">Inspeção em Andamento</p>
          <div className="flex items-center gap-2 mt-1">
            <div className="h-1.5 w-32 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{ width: `${totalQuestions > 0 ? (progress / totalQuestions) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs text-muted-foreground">{progress}/{totalQuestions}</span>
          </div>
        </div>
        <Button variant="ghost" size="icon"><Navigation className="h-5 w-5" /></Button>
      </div>

      {/* Section title */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-foreground">{section?.title}</h2>
        <span className="text-sm text-muted-foreground">
          Seção {currentSection + 1} de {sections.length}
        </span>
      </div>

      {/* Questions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentSection}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          className="space-y-6"
        >
          {section?.questions.map((question, qIdx) => (
            <Card key={question.id} className={cn(question.answered && 'border-l-4 border-l-success')}>
              <CardContent className="p-4 space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 flex-1">
                      <span className="text-xs font-bold text-muted-foreground mt-1">{qIdx + 1}.</span>
                      <div>
                        <p className="text-sm font-medium text-foreground">{question.text}</p>
                        <div className="flex items-center gap-2 mt-1">
                          {question.required && (
                            <span className="text-xs text-amber-500 flex items-center gap-0.5">
                              <AlertTriangle className="h-3 w-3" /> Obrigatório
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground">Peso: {question.weight}</span>
                        </div>
                      </div>
                    </div>
                    {question.answered && (
                      <CheckCircle2 className="h-5 w-5 text-success flex-shrink-0" />
                    )}
                  </div>
                </div>

                {/* Question input */}
                {renderQuestionInput(question)}

                {/* Non-conformity button */}
                {(question.type === 'YES_NO' && question.value === 'no') && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/20 hover:bg-destructive/10"
                    onClick={() => addNonConformity(question.id)}
                  >
                    <AlertTriangle className="h-4 w-4 mr-1" /> Registrar Não Conformidade
                  </Button>
                )}

                {/* GPS */}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> Localização registrada: -23.5505, -46.6333
                </div>
              </CardContent>
            </Card>
          ))}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-background/80 backdrop-blur-xl border-t border-border p-4">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Button
            variant="outline"
            className="flex-1"
            disabled={currentSection === 0}
            onClick={() => setCurrentSection(currentSection - 1)}
          >
            <ChevronLeft className="h-4 w-4 mr-1" /> Anterior
          </Button>

          {currentSection < sections.length - 1 ? (
            <Button variant="gradient" className="flex-1" onClick={() => setCurrentSection(currentSection + 1)}>
              Próxima <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button variant="gradient" className="flex-1" onClick={() => toast.success('Inspeção concluída!')}>
              <CheckCircle2 className="h-4 w-4 mr-1" /> Finalizar Inspeção
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
