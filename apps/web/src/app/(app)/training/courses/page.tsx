'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, GraduationCap, Clock, Users, BookOpen,
  MoreHorizontal, Edit, Copy, Trash2, Eye, Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useCourses, useDeleteCourse, usePublishCourse } from '@/hooks/use-training';

export default function CoursesPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: coursesData, isLoading, error, refetch } = useCourses({ search: search || undefined });
  const deleteCourse = useDeleteCourse();
  const publishCourse = usePublishCourse();

  const courses = coursesData?.data || coursesData || [];

  const filtered = courses.filter((c: any) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (search && !c.title?.toLowerCase().includes(search.toLowerCase()) &&
        !c.description?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar cursos"
        message={(error as any)?.message}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Cursos"
        description="Gerencie cursos, módulos e certificações"
      >
        <Button variant="gradient" onClick={() => router.push('/training/courses/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Curso
        </Button>
      </PageHeader>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <FilterBar
            searchPlaceholder="Buscar cursos..."
            searchValue={search}
            onSearchChange={setSearch}
            filters={[
              {
                key: 'status',
                label: 'Status',
                options: [
                  { label: 'Todos', value: 'all' },
                  { label: 'Publicados', value: 'PUBLISHED' },
                  { label: 'Rascunhos', value: 'DRAFT' },
                  { label: 'Arquivados', value: 'ARCHIVED' },
                ],
              },
            ]}
            filterValues={{ status: statusFilter }}
            onFilterChange={(key, value) => setStatusFilter(value)}
          />
        </CardContent>
      </Card>

      {/* Course Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <div className="h-32 bg-muted/20" />
              <CardContent className="p-4 space-y-2">
                <Skeleton variant="text" className="h-4 w-1/3" />
                <Skeleton variant="text" className="h-5 w-3/4" />
                <Skeleton variant="text" className="h-3 w-full" />
                <div className="flex gap-3"><Skeleton variant="text" className="h-3 w-16" /><Skeleton variant="text" className="h-3 w-16" /></div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Nenhum curso encontrado"
          description={search || statusFilter !== 'all' ? 'Tente alterar os filtros.' : 'Crie seu primeiro curso.'}
          action={!search && statusFilter === 'all' ? { label: 'Criar Curso', onClick: () => router.push('/training/courses/new') } : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((course: any, i: number) => (
            <motion.div
              key={course.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="hover:shadow-lg transition-all group overflow-hidden h-full flex flex-col">
                {/* Thumbnail */}
                <div
                  className="h-32 bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center relative cursor-pointer"
                  onClick={() => router.push(`/training/courses/${course.id}`)}
                >
                  <GraduationCap className="h-12 w-12 text-violet-500/40 group-hover:scale-110 transition-transform" />
                  <div className="absolute top-2 right-2 flex gap-1.5">
                    <Badge variant={course.status === 'PUBLISHED' ? 'success' : course.status === 'DRAFT' ? 'warning' : 'secondary'}>
                      {course.status === 'PUBLISHED' ? 'Publicado' : course.status === 'DRAFT' ? 'Rascunho' : 'Arquivado'}
                    </Badge>
                  </div>
                </div>

                <CardContent className="p-4 flex-1 flex flex-col">
                  <p className="text-xs text-violet-500 font-medium mb-1">
                    {course.category || 'Sem categoria'}
                  </p>
                  <h3
                    className="text-sm font-semibold text-foreground mb-2 cursor-pointer hover:text-primary transition-colors line-clamp-2"
                    onClick={() => router.push(`/training/courses/${course.id}`)}
                  >
                    {course.title}
                  </h3>
                  {course.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mb-3 flex-1">
                      {course.description}
                    </p>
                  )}

                  <div className="flex items-center justify-between mt-auto pt-3 border-t border-border">
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      {course.duration && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {Math.floor(course.duration / 60)}h{course.duration % 60 > 0 ? `${course.duration % 60}min` : ''}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <BookOpen className="h-3 w-3" />
                        {course._count?.modules || 0}
                      </span>
                      {course._count?.enrollments !== undefined && (
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {course._count.enrollments}
                        </span>
                      )}
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => router.push(`/training/courses/${course.id}`)}>
                          <Eye className="h-4 w-4 mr-2" /> Ver detalhes
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push(`/training/courses/${course.id}/edit`)}>
                          <Edit className="h-4 w-4 mr-2" /> Editar
                        </DropdownMenuItem>
                        {course.status === 'DRAFT' && (
                          <DropdownMenuItem onClick={() => publishCourse.mutate(course.id)}>
                            <Play className="h-4 w-4 mr-2" /> Publicar
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteId(course.id)}
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir curso</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir este curso? Esta ação não pode ser desfeita.
              Todos os módulos e inscrições serão perdidos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteId(null)}>Cancelar</Button>
            <Button
              variant="destructive"
              disabled={deleteCourse.isPending}
              onClick={() => {
                if (deleteId) {
                  deleteCourse.mutate(deleteId, {
                    onSuccess: () => setDeleteId(null),
                  });
                }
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
