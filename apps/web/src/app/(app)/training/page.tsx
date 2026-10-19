'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  GraduationCap, Clock, Users, BookOpen, Award,
  Plus, Play, Star, BarChart3, ArrowRight, Video,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { StatCard } from '@/components/ui/stat-card';
import { useCourses, useEnrollments, useCertificates } from '@/hooks/use-training';
import { cn } from '@/lib/utils';

export default function TrainingPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');

  const { data: coursesData, isLoading: coursesLoading, error: coursesError, refetch: refetchCourses } = useCourses();
  const { data: enrollmentsData, isLoading: enrollmentsLoading } = useEnrollments();
  const { data: certificatesData, isLoading: certsLoading } = useCertificates();

  const courses = coursesData?.data || coursesData || [];
  const enrollments = Array.isArray(enrollmentsData) ? enrollmentsData : (enrollmentsData?.data || []);
  const certificates = Array.isArray(certificatesData) ? certificatesData : (certificatesData?.data || []);

  const filteredCourses = search
    ? courses.filter((c: any) =>
        c.title?.toLowerCase().includes(search.toLowerCase()) ||
        c.description?.toLowerCase().includes(search.toLowerCase()) ||
        c.category?.toLowerCase().includes(search.toLowerCase())
      )
    : courses;

  const publishedCourses = courses.filter((c: any) => c.status === 'PUBLISHED');
  const inProgressEnrollments = enrollments.filter((e: any) => (e.progress || 0) > 0 && (e.progress || 0) < 100);

  if (coursesError && !coursesLoading) {
    return (
      <ErrorState
        title="Erro ao carregar treinamentos"
        message={(coursesError as any)?.message}
        onRetry={() => refetchCourses()}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Treinamentos"
        description="Cursos, vídeos e certificações em segurança alimentar"
      >
        <Button variant="gradient" onClick={() => router.push('/training/courses/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Curso
        </Button>
      </PageHeader>

      {/* Stats */}
      <div className="grid grid-cols-4 sm:grid-cols-3 gap-2 sm:gap-4">
        {coursesLoading ? (
          Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard
              label="Cursos Disponíveis"
              value={publishedCourses.length}
              icon={GraduationCap}
              variant="default"
            />
            <StatCard
              label="Cursos em Andamento"
              value={inProgressEnrollments.length}
              icon={Play}
              variant="info"
            />
            <StatCard
              label="Certificados"
              value={certificates.length}
              icon={Award}
              variant="success"
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Course Catalog */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Catálogo de Cursos</CardTitle>
                <CardDescription>Cursos disponíveis para sua equipe</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <FilterBar
                searchPlaceholder="Buscar cursos..."
                searchValue={search}
                onSearchChange={setSearch}
              />
            </CardContent>
          </Card>

          {coursesLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}><CardContent className="p-5"><Skeleton variant="text" className="h-4 w-3/4 mb-2" /><Skeleton variant="text" className="h-3 w-full" /><Skeleton variant="text" className="h-3 w-1/2 mt-1" /></CardContent></Card>
              ))}
            </div>
          ) : filteredCourses.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="Nenhum curso encontrado"
              description={search ? 'Tente alterar a busca.' : 'Crie seu primeiro curso para começar.'}
              action={!search ? { label: 'Criar Curso', onClick: () => router.push('/training/courses/new') } : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCourses.map((course: any, i: number) => (
                <motion.div
                  key={course.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <Card
                    className="hover:shadow-md transition-all cursor-pointer group overflow-hidden h-full"
                    onClick={() => router.push(`/training/courses/${course.id}`)}
                  >
                    {/* Thumbnail */}
                    <div className="h-32 bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center relative group-hover:from-violet-500/30 group-hover:to-purple-500/30 transition-colors">
                      <GraduationCap className="h-12 w-12 text-violet-500/40" />
                      <div className="absolute top-2 right-2 flex gap-1.5">
                        {course.status === 'DRAFT' && (
                          <Badge variant="warning">Rascunho</Badge>
                        )}
                        {course.status === 'PUBLISHED' && (
                          <Badge variant="success">Publicado</Badge>
                        )}
                      </div>
                    </div>
                    <CardContent className="p-4">
                      <p className="text-xs text-violet-500 font-medium mb-1">
                        {course.category || 'Geral'}
                      </p>
                      <h3 className="text-sm font-semibold text-foreground mb-2 line-clamp-2">
                        {course.title}
                      </h3>
                      {course.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                          {course.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        {course.duration && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {Math.floor(course.duration / 60)}h{course.duration % 60 > 0 ? `${course.duration % 60}min` : ''}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <BookOpen className="h-3 w-3" />
                          {course._count?.modules || 0} módulos
                        </span>
                        {course._count?.enrollments !== undefined && (
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {course._count.enrollments}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* My Courses */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Meus Cursos</CardTitle>
              <Link href="/training/enrollments">
                <Button variant="ghost" size="sm"><ArrowRight className="h-4 w-4" /></Button>
              </Link>
            </CardHeader>
            <CardContent>
              {enrollmentsLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <Skeleton key={i} variant="text" className="h-10 w-full" />
                  ))}
                </div>
              ) : enrollments.length === 0 ? (
                <div className="py-6 text-center">
                  <Play className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">Nenhum curso iniciado</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    Inscreva-se em um curso do catálogo
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {enrollments.slice(0, 4).map((e: any) => (
                    <div
                      key={e.id}
                      className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => router.push(`/training/courses/${e.courseId || e.course?.id}`)}
                    >
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
                        <Play className="h-4 w-4 text-emerald-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {e.course?.title || 'Curso'}
                        </p>
                        <div className="w-full h-1.5 bg-muted rounded-full mt-1">
                          <div
                            className="h-1.5 bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${e.progress || 0}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground flex-shrink-0">
                        {e.progress || 0}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Certificates */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Certificados</CardTitle>
              <Link href="/training/certificates">
                <Button variant="ghost" size="sm"><ArrowRight className="h-4 w-4" /></Button>
              </Link>
            </CardHeader>
            <CardContent>
              {certsLoading ? (
                <div className="space-y-2">
                  <Skeleton variant="text" className="h-10 w-full" />
                </div>
              ) : certificates.length === 0 ? (
                <div className="py-6 text-center">
                  <Award className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">Nenhum certificado</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    Complete os cursos para obter certificados
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {certificates.slice(0, 3).map((c: any) => (
                    <div
                      key={c.id}
                      className="flex items-center gap-3 p-2 rounded-lg bg-amber-500/5 hover:bg-amber-500/10 transition-colors"
                    >
                      <Award className="h-8 w-8 text-amber-500 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {c.course?.title || 'Certificado'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {c.completedAt
                            ? `Concluído em ${new Date(c.completedAt).toLocaleDateString('pt-BR')}`
                            : 'Em andamento'}
                          {c.certificateNumber && ` • #${c.certificateNumber}`}
                        </p>
                      </div>
                      {c.quizScore != null && (
                        <span className={cn(
                          'text-xs font-medium flex-shrink-0',
                          c.quizPassed ? 'text-emerald-500' : 'text-destructive',
                        )}>
                          {Math.round(c.quizScore)}%
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ações Rápidas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start"
                size="sm"
                onClick={() => router.push('/training/courses/new')}
              >
                <Plus className="h-4 w-4 mr-2" /> Novo Curso
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                size="sm"
                onClick={() => router.push('/training/enrollments')}
              >
                <Play className="h-4 w-4 mr-2" /> Meus Cursos
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                size="sm"
                onClick={() => router.push('/training/certificates')}
              >
                <Award className="h-4 w-4 mr-2" /> Certificados
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
