'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Save, Video, FileText, BookOpen, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAddModule } from '@/hooks/use-training';
import { toast } from 'sonner';

const MODULE_TYPES = [
  { value: 'TEXT', label: 'Texto', icon: FileText, description: 'Conteúdo em texto formatado' },
  { value: 'VIDEO', label: 'Vídeo', icon: Video, description: 'Aula em vídeo' },
  { value: 'QUIZ', label: 'Quiz', icon: HelpCircle, description: 'Questionário de avaliação' },
  { value: 'DOCUMENT', label: 'Documento', icon: BookOpen, description: 'Material em PDF/DOC' },
];

export default function NewModulePage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.id as string;

  const addModule = useAddModule();

  const [form, setForm] = useState({
    title: '',
    description: '',
    type: 'TEXT',
    content: '',
    videoUrl: '',
    duration: 0,
    quizEnabled: false,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.title.trim()) {
      toast.error('O título do módulo é obrigatório');
      return;
    }

    addModule.mutate(
      {
        courseId,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        content: (form.type === 'TEXT' || form.type === 'DOCUMENT') ? form.content || undefined : undefined,
        videoUrl: form.type === 'VIDEO' ? form.videoUrl || undefined : undefined,
        duration: form.duration || undefined,
        quizEnabled: form.type === 'QUIZ' ? true : false,
      },
      {
        onSuccess: () => {
          toast.success('Módulo adicionado!');
          router.push(`/training/courses/${courseId}`);
        },
      },
    );
  };

  const updateField = (field: string, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
      <Button variant="ghost" size="sm" onClick={() => router.push(`/training/courses/${courseId}`)}>
        <ArrowLeft className="h-4 w-4 mr-2" /> Voltar ao curso
      </Button>

      <div>
        <h1 className="text-2xl font-bold text-foreground">Novo Módulo</h1>
        <p className="text-muted-foreground mt-1">Adicione um módulo ao curso</p>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Informações do Módulo</CardTitle>
            <CardDescription>Defina o conteúdo e formato do módulo</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Module Type Selection */}
            <div className="space-y-2">
              <Label>Tipo de Módulo</Label>
              <div className="grid grid-cols-2 gap-2">
                {MODULE_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`flex items-center gap-3 p-3 rounded-lg border-2 text-left transition-all ${
                      form.type === t.value
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/30'
                    }`}
                    onClick={() => updateField('type', t.value)}
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      form.type === t.value ? 'bg-primary/10' : 'bg-muted'
                    }`}>
                      <t.icon className={`h-5 w-5 ${
                        form.type === t.value ? 'text-primary' : 'text-muted-foreground'
                      }`} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{t.label}</p>
                      <p className="text-xs text-muted-foreground">{t.description}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title" required>Título</Label>
              <Input
                id="title"
                placeholder="Ex: Introdução à Higiene de Alimentos"
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                required
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="desc">Descrição</Label>
              <textarea
                id="desc"
                className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 min-h-[80px] resize-y"
                placeholder="Breve descrição do conteúdo deste módulo..."
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
              />
            </div>

            {/* Type-specific fields */}
            {form.type === 'VIDEO' && (
              <div className="space-y-2">
                <Label htmlFor="videoUrl">URL do Vídeo</Label>
                <Input
                  id="videoUrl"
                  placeholder="https://www.youtube.com/embed/... ou https://vimeo.com/..."
                  value={form.videoUrl}
                  onChange={(e) => updateField('videoUrl', e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Cole o link do YouTube, Vimeo ou outro player de vídeo</p>
              </div>
            )}

            {form.type === 'TEXT' && (
              <div className="space-y-2">
                <Label htmlFor="content">Conteúdo</Label>
                <textarea
                  id="content"
                  className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 min-h-[200px] resize-y font-mono text-xs"
                  placeholder="Conteúdo do módulo em texto..."
                  value={form.content}
                  onChange={(e) => updateField('content', e.target.value)}
                />
              </div>
            )}

            {form.type === 'DOCUMENT' && (
              <div className="space-y-2">
                <Label htmlFor="content">Conteúdo / Instruções</Label>
                <textarea
                  id="content"
                  className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 min-h-[120px] resize-y"
                  placeholder="Instruções ou link para o documento..."
                  value={form.content}
                  onChange={(e) => updateField('content', e.target.value)}
                />
              </div>
            )}

            {form.type === 'QUIZ' && (
              <div className="p-4 rounded-lg bg-amber-500/5 border border-amber-500/20">
                <p className="text-sm text-foreground font-medium flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-amber-500" />
                  Questionário
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  O módulo será criado como questionário. Após criá-lo, você poderá adicionar as perguntas na página de edição do módulo.
                </p>
              </div>
            )}

            {/* Duration */}
            <div className="space-y-2">
              <Label htmlFor="duration">Duração (minutos)</Label>
              <Input
                id="duration"
                type="number"
                placeholder="Ex: 30"
                value={form.duration || ''}
                onChange={(e) => updateField('duration', parseInt(e.target.value) || 0)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3 mt-6">
          <Button type="button" variant="ghost" onClick={() => router.push(`/training/courses/${courseId}`)}>
            Cancelar
          </Button>
          <Button type="submit" variant="gradient" disabled={addModule.isPending}>
            {addModule.isPending ? (
              <>Salvando...</>
            ) : (
              <><Save className="h-4 w-4 mr-2" /> Adicionar Módulo</>
            )}
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
