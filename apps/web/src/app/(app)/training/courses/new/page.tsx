'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateCourse } from '@/hooks/use-training';
import { toast } from 'sonner';

const CATEGORIES = [
  'ANVISA', 'Segurança Alimentar', 'Higiene', 'Legislação',
  'Gestão', 'Qualidade', 'BPF', 'HACCP', 'Outros',
];

export default function NewCoursePage() {
  const router = useRouter();
  const createCourse = useCreateCourse();

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: '',
    duration: 0,
    instructorName: '',
    thumbnail: '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.title.trim()) {
      toast.error('O título do curso é obrigatório');
      return;
    }

    createCourse.mutate(
      {
        title: form.title,
        description: form.description || undefined,
        category: form.category || undefined,
        duration: form.duration || undefined,
        instructorName: form.instructorName || undefined,
        thumbnail: form.thumbnail || undefined,
      },
      {
        onSuccess: (data: any) => {
          const id = data?.id || data?.data?.id;
          if (id) {
            toast.success('Curso criado! Agora adicione os módulos.');
            router.push(`/training/courses/${id}`);
          } else {
            toast.success('Curso criado com sucesso!');
            router.push('/training');
          }
        },
      },
    );
  };

  const updateField = (field: string, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
      <Button variant="ghost" size="sm" onClick={() => router.back()}>
        <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
      </Button>

      <div>
        <h1 className="text-2xl font-bold text-foreground">Novo Curso</h1>
        <p className="text-muted-foreground mt-1">Crie um curso de capacitação em segurança alimentar</p>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Informações do Curso</CardTitle>
            <CardDescription>Preencha os dados principais do curso</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Título *</Label>
              <Input
                id="title"
                placeholder="Ex: Boas Práticas de Fabricação - RDC 275/2002"
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Descrição</Label>
              <textarea
                id="description"
                className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 min-h-[100px] resize-y"
                placeholder="Descreva o conteúdo e objetivos do curso..."
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="category">Categoria</Label>
                <select
                  id="category"
                  className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                >
                  <option value="">Selecionar categoria</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="duration">Duração (minutos)</Label>
                <Input
                  id="duration"
                  type="number"
                  placeholder="Ex: 240"
                  value={form.duration || ''}
                  onChange={(e) => updateField('duration', parseInt(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="instructor">Instrutor</Label>
                <Input
                  id="instructor"
                  placeholder="Nome do instrutor"
                  value={form.instructorName}
                  onChange={(e) => updateField('instructorName', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="thumbnail">Thumbnail (URL)</Label>
                <Input
                  id="thumbnail"
                  placeholder="https://..."
                  value={form.thumbnail}
                  onChange={(e) => updateField('thumbnail', e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3 mt-6">
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Cancelar
          </Button>
          <Button type="submit" variant="gradient" disabled={createCourse.isPending}>
            {createCourse.isPending ? (
              <>Salvando...</>
            ) : (
              <><Save className="h-4 w-4 mr-2" /> Criar Curso</>
            )}
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
