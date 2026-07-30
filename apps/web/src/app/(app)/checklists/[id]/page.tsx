'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion, Reorder } from 'framer-motion';
import {
  ArrowLeft, Plus, GripVertical, Trash2, Edit, Eye,
  Save, Send, Copy, CheckCircle2, AlertTriangle,
  FileText, Hash, ListChecks, ToggleLeft, Star,
  ChevronDown, ChevronRight, Camera, MapPin, FileSignature,
  Calendar, Clock, Type, BarChart3,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const questionTypes = [
  { value: 'YES_NO', label: 'Sim / Não', icon: ToggleLeft },
  { value: 'MULTIPLE_CHOICE', label: 'Múltipla Escolha', icon: ListChecks },
  { value: 'SINGLE_CHOICE', label: 'Escolha Única', icon: CheckCircle2 },
  { value: 'TEXT', label: 'Texto', icon: Type },
  { value: 'NUMERIC', label: 'Numérico', icon: Hash },
  { value: 'PHOTO', label: 'Foto', icon: Camera },
  { value: 'RATING', label: 'Avaliação', icon: Star },
  { value: 'GPS', label: 'Localização', icon: MapPin },
  { value: 'SIGNATURE', label: 'Assinatura', icon: FileSignature },
  { value: 'DATE', label: 'Data', icon: Calendar },
  { value: 'TIME', label: 'Hora', icon: Clock },
];

// Mock data for the builder
const initialSections = [
  {
    id: 's1', title: 'Higiene Pessoal', order: 0, weight: 20,
    questions: [
      { id: 'q1', text: 'Funcionários usam uniformes limpos?', type: 'YES_NO', weight: 3, required: true, order: 0 },
      { id: 'q2', text: 'Lavatório possui sabonete e papel toalha?', type: 'YES_NO', weight: 3, required: true, order: 1 },
      { id: 'q3', text: 'Registro fotográfico da área de lavagem', type: 'PHOTO', weight: 2, required: false, order: 2 },
    ],
  },
  {
    id: 's2', title: 'Controle de Temperatura', order: 1, weight: 25,
    questions: [
      { id: 'q4', text: 'Temperatura do freezer (°C)', type: 'NUMERIC', weight: 5, required: true, minValue: -25, maxValue: -12, order: 0 },
      { id: 'q5', text: 'Temperatura da geladeira (°C)', type: 'NUMERIC', weight: 5, required: true, minValue: 0, maxValue: 8, order: 1 },
    ],
  },
  {
    id: 's3', title: 'Estrutura Física', order: 2, weight: 20,
    questions: [
      { id: 'q6', text: 'Pisos e paredes em bom estado?', type: 'YES_NO', weight: 2, required: true, order: 0 },
      { id: 'q7', text: 'Avalie a iluminação do ambiente', type: 'RATING', weight: 3, required: true, minValue: 0, maxValue: 5, order: 1 },
    ],
  },
];

export default function ChecklistDetailPage() {
  const router = useRouter();
  const params = useParams();
  const [name, setName] = useState('Checklist BPF - Restaurantes');
  const [description, setDescription] = useState('Boas Práticas de Fabricação para restaurantes');
  const [sections, setSections] = useState(initialSections);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['s1', 's2', 's3']));
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);

  const toggleSection = (id: string) => {
    const next = new Set(expandedSections);
    next.has(id) ? next.delete(id) : next.add(id);
    setExpandedSections(next);
  };

  const addSection = () => {
    const newSection = {
      id: `s${Date.now()}`,
      title: 'Nova Seção',
      order: sections.length,
      weight: 0,
      questions: [],
    };
    setSections([...sections, newSection]);
    setExpandedSections(new Set([...expandedSections, newSection.id]));
    toast.success('Seção adicionada');
  };

  const addQuestion = (sectionId: string) => {
    setSections(sections.map((s) => {
      if (s.id !== sectionId) return s;
      return {
        ...s,
        questions: [...s.questions, {
          id: `q${Date.now()}`,
          text: 'Nova pergunta',
          type: 'YES_NO',
          weight: 1,
          required: true,
          order: s.questions.length,
        }],
      };
    }));
    toast.success('Pergunta adicionada');
  };

  const deleteQuestion = (sectionId: string, questionId: string) => {
    setSections(sections.map((s) => {
      if (s.id !== sectionId) return s;
      return { ...s, questions: s.questions.filter((q) => q.id !== questionId) };
    }));
    toast.success('Pergunta removida');
  };

  const totalQuestions = sections.reduce((sum, s) => sum + s.questions.length, 0);
  const totalWeight = sections.reduce((sum, s) => sum + s.questions.reduce((ws, q) => ws + q.weight, 0), 0);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="text-2xl font-bold border-none bg-transparent px-0 focus:ring-0 focus-visible:ring-0 -ml-2"
            />
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="text-sm text-muted-foreground border-none bg-transparent px-0 h-8 focus:ring-0 focus-visible:ring-0 -ml-2"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm"><Eye className="h-4 w-4 mr-1" /> Preview</Button>
          <Button variant="outline" size="sm"><Copy className="h-4 w-4 mr-1" /> Duplicar</Button>
          <Button variant="gradient" size="sm"><Save className="h-4 w-4 mr-1" /> Salvar</Button>
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Seções', value: sections.length, icon: FileText },
          { label: 'Perguntas', value: totalQuestions, icon: ListChecks },
          { label: 'Peso Total', value: totalWeight, icon: BarChart3 },
          { label: 'Status', value: 'Rascunho', icon: Edit },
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
        ))}
      </div>

      {/* Sections */}
      <div className="space-y-4">
        {sections.map((section, sIdx) => (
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
              <div className="flex-1">
                <input
                  value={section.title}
                  onChange={(e) => {
                    setSections(sections.map((s) => s.id === section.id ? { ...s, title: e.target.value } : s));
                  }}
                  className="text-base font-semibold bg-transparent border-none focus:outline-none focus:ring-0 w-full"
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
              <span className="text-xs text-muted-foreground">
                {section.questions.length} perguntas · Peso: {section.weight}
              </span>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            {/* Questions */}
            {expandedSections.has(section.id) && (
              <div className="px-4 pb-4 space-y-2">
                {section.questions.map((question, qIdx) => (
                  <div
                    key={question.id}
                    className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors group"
                  >
                    <GripVertical className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 cursor-grab" />
                    <span className="text-xs font-bold text-muted-foreground w-6">{qIdx + 1}</span>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">{question.text}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                          {questionTypes.find((t) => t.value === question.type)?.label || question.type}
                        </span>
                        <span className="text-xs text-muted-foreground">Peso: {question.weight}</span>
                        {question.required && (
                          <span className="text-xs text-amber-500 flex items-center gap-0.5">
                            <AlertTriangle className="h-2.5 w-2.5" /> Obrigatório
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon" className="h-7 w-7">
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost" size="icon" className="h-7 w-7 text-destructive"
                        onClick={() => deleteQuestion(section.id, question.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}

                {/* Add question button */}
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-muted-foreground hover:text-foreground"
                  onClick={() => addQuestion(section.id)}
                >
                  <Plus className="h-4 w-4 mr-2" /> Adicionar Pergunta
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Add section */}
      <Button variant="outline" className="w-full py-8 border-dashed" onClick={addSection}>
        <Plus className="h-5 w-5 mr-2" /> Adicionar Seção
      </Button>
    </motion.div>
  );
}
