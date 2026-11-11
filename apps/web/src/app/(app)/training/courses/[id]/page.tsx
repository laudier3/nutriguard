'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Clock, BookOpen, GraduationCap, Play, Plus,
  Edit, Trash2, GripVertical, Users, CheckCircle, FileText, Video,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useCourse, useDeleteCourse, useDeleteModule } from '@/hooks/use-training';
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

export default function CourseDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const { data: course, isLoading, error, refetch } = useCourse(id);
  const deleteCourse = useDeleteCourse();
  const deleteModule = useDeleteModule();

  const [deleteModuleId, setDeleteModuleId] = useState<string | null>(null);
  const [deleteCourseOpen, setDeleteCourseOpen] = useState(false);

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar curso"
        message={(error as any)?.message}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton variant="text" className="h-8 w-64" />
        <Skeleton variant="text" className="h-4 w-96" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i}><CardContent className="p-6"><Skeleton variant="text" className="h-6 w-1/3 mb-2" /><Skeleton variant="text" className="h-4 w-full" /></CardContent></Card>
            ))}
          </div>
          <div><Card><CardContent className="p-6"><Skeleton variant="text" className="h-20 w-full" /></CardContent></Card></div>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <ErrorState
        title="Curso não encontrado"
        message="O curso solicitado não existe ou foi removido."
        onRetry={() => router.push('/training')}
      />
    );
  }

  const courseData = course.data || course;
  const modules = courseData.modules || courseData._modules || [];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div>
        <Button variant="ghost" size="sm" className="mb-4" onClick={() => router.push('/training')}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
        </Button>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-foreground min-w-0 break-words">{courseData.title}</h1>
              <Badge variant={courseData.status === 'PUBLISHED' ? 'success' : courseData.status === 'DRAFT' ? 'warning' : 'secondary'}>
                {courseData.status === 'PUBLISHED' ? 'Publicado' : courseData.status === 'DRAFT' ? 'Rascunho' : 'Arquivado'}
              </Badge>
            </div>
            <p className="text-muted-foreground">{courseData.description}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push(`/training/courses/${id}/edit`)}>
              <Edit className="h-4 w-4 mr-2" /> Editar
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setDeleteCourseOpen(true)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Modules List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-foreground">Módulos</h2>
            <Button variant="outline" size="sm" onClick={() => router.push(`/training/courses/${id}/modules/new`)}>
              <Plus className="h-4 w-4 mr-2" /> Adicionar Módulo
            </Button>
          </div>

          {modules.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <BookOpen className="h-10 w-10 mx-auto mb-3 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">Nenhum módulo criado</p>
                <p className="text-xs text-muted-foreground/60 mt-1">
                  Adicione módulos para estruturar seu curso
                </p>
              </CardContent>
            </Card>
          ) : (
            modules.map((mod: any, i: number) => (
              <Card key={mod.id} className="hover:shadow-sm transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-violet-500/10 flex-shrink-0 mt-0.5">
                      {mod.videoUrl ? (
                        <Video className="h-5 w-5 text-violet-500" />
                      ) : mod.quizEnabled ? (
                        <FileText className="h-5 w-5 text-violet-500" />
                      ) : (
                        <BookOpen className="h-5 w-5 text-violet-500" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground font-medium">
                          Módulo {mod.order || i + 1}
                        </span>
                        <Badge variant="secondary" className="text-xs">
                          {mod.videoUrl ? 'Vídeo' : mod.quizEnabled ? 'Quiz' : 'Texto'}
                        </Badge>
                      </div>
                      <h3 className="text-sm font-semibold text-foreground mt-1">{mod.title}</h3>
                      {mod.description && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{mod.description}</p>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                        {mod.duration && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {mod.duration}min
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => router.push(`/training/courses/${id}/modules/${mod.id}/edit`)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteModuleId(mod.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Sidebar Info */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informações</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {courseData.category && (
                <div>
                  <p className="text-xs text-muted-foreground">Categoria</p>
                  <p className="text-sm font-medium text-foreground">{courseData.category}</p>
                </div>
              )}
              {courseData.duration && (
                <div>
                  <p className="text-xs text-muted-foreground">Duração Total</p>
                  <p className="text-sm font-medium text-foreground flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    {Math.floor(courseData.duration / 60)}h{courseData.duration % 60 > 0 ? `${courseData.duration % 60}min` : ''}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground">Módulos</p>
                <p className="text-sm font-medium text-foreground flex items-center gap-1">
                  <BookOpen className="h-4 w-4" /> {modules.length}
                </p>
              </div>
              {courseData._count?.enrollments !== undefined && (
                <div>
                  <p className="text-xs text-muted-foreground">Alunos Inscritos</p>
                  <p className="text-sm font-medium text-foreground flex items-center gap-1">
                    <Users className="h-4 w-4" /> {courseData._count.enrollments}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground">Criado em</p>
                <p className="text-sm font-medium text-foreground">
                  {new Date(courseData.createdAt).toLocaleDateString('pt-BR')}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ações</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full justify-start" size="sm" onClick={() => router.push(`/training/courses/${id}/modules/new`)}>
                <Plus className="h-4 w-4 mr-2" /> Adicionar Módulo
              </Button>
              {courseData.status === 'DRAFT' && (
                <Button variant="outline" className="w-full justify-start" size="sm">
                  <Play className="h-4 w-4 mr-2" /> Publicar Curso
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Delete Module Dialog */}
      <Dialog open={!!deleteModuleId} onOpenChange={(open) => !open && setDeleteModuleId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir módulo</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir este módulo? Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteModuleId(null)}>Cancelar</Button>
            <Button
              variant="destructive"
              disabled={deleteModule.isPending}
              onClick={() => {
                if (deleteModuleId) {
                  deleteModule.mutate(
                    { courseId: id, moduleId: deleteModuleId },
                    { onSuccess: () => setDeleteModuleId(null) },
                  );
                }
              }}
            >
              {deleteModule.isPending ? 'Excluindo...' : 'Excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Course Dialog */}
      <Dialog open={deleteCourseOpen} onOpenChange={setDeleteCourseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir curso</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir este curso? Todos os módulos, inscrições e certificados serão perdidos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteCourseOpen(false)}>Cancelar</Button>
            <Button
              variant="destructive"
              disabled={deleteCourse.isPending}
              onClick={() => {
                deleteCourse.mutate(id, {
                  onSuccess: () => {
                    setDeleteCourseOpen(false);
                    toast.success('Curso excluído!');
                    router.push('/training');
                  },
                });
              }}
            >
              {deleteCourse.isPending ? 'Excluindo...' : 'Excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
