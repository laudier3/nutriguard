'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, ClipboardCheck, MoreVertical, Copy, Eye,
  Edit, Trash2, Send, Archive, FileText, Clock, SearchCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useChecklists,
  useDeleteChecklist,
  useDuplicateChecklist,
  usePublishChecklist,
  useArchiveChecklist,
} from '@/hooks/use-checklists';
import { cn } from '@/lib/utils';

const statusConfig: Record<string, { label: string; variant: 'warning' | 'success' | 'secondary' }> = {
  DRAFT:    { label: 'Rascunho',  variant: 'warning' },
  PUBLISHED:{ label: 'Publicado', variant: 'success' },
  ARCHIVED: { label: 'Arquivado', variant: 'secondary' },
};

const statusOptions = [
  { value: '', label: 'Todos' },
  { value: 'PUBLISHED', label: 'Publicados' },
  { value: 'DRAFT', label: 'Rascunhos' },
  { value: 'ARCHIVED', label: 'Arquivados' },
];

export default function ChecklistsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const router = useRouter();

  const {
    data: checklistsData,
    isLoading,
    error,
    refetch,
  } = useChecklists({
    search: search || undefined,
    status: statusFilter || undefined,
  });

  const deleteChecklist = useDeleteChecklist();
  const duplicateChecklist = useDuplicateChecklist();
  const publishChecklist = usePublishChecklist();
  const archiveChecklist = useArchiveChecklist();

  const checklists = checklistsData?.data || [];

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar checklists"
        message={(error as any)?.message || 'Não foi possível carregar os checklists.'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Checklists"
        description="Crie e gerencie seus modelos de checklist"
      >
        <Button variant="gradient" onClick={() => router.push('/checklists/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Checklist
        </Button>
      </PageHeader>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <FilterBar
            searchPlaceholder="Buscar checklists..."
            searchValue={search}
            onSearchChange={setSearch}
            filters={[
              {
                key: 'status',
                label: 'Status',
                options: statusOptions,
              },
            ]}
            filterValues={{ status: statusFilter }}
            onFilterChange={(key, value) => { if (key === 'status') setStatusFilter(value); }}
          />
        </CardContent>
      </Card>

      {/* Loading */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <Skeleton variant="circular" className="w-10 h-10" />
                  <Skeleton variant="text" className="w-16 h-5" />
                </div>
                <Skeleton variant="text" className="w-3/4 mt-2" />
                <Skeleton variant="text" className="w-full" />
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4">
                  <Skeleton variant="text" className="w-20" />
                  <Skeleton variant="text" className="w-16" />
                  <Skeleton variant="text" className="w-12" />
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                  <Skeleton variant="text" className="w-24" />
                  <Skeleton variant="text" className="w-16" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty */}
      {!isLoading && checklists.length === 0 && (
        <EmptyState
          icon={ClipboardCheck}
          title="Nenhum checklist encontrado"
          description={search || statusFilter ? 'Tente alterar os filtros.' : 'Crie seu primeiro checklist.'}
          action={!search && !statusFilter ? { label: 'Novo Checklist', onClick: () => router.push('/checklists/new') } : undefined}
        />
      )}

      {/* Grid */}
      {!isLoading && checklists.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {checklists.map((checklist: any, i: number) => {
            const status = statusConfig[checklist.status] || statusConfig.DRAFT;
            return (
              <motion.div
                key={checklist.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Card
                  className="hover:shadow-lg transition-all duration-200 group cursor-pointer"
                  onClick={() => router.push(`/checklists/${checklist.id}`)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                          <ClipboardCheck className="h-5 w-5 text-primary" />
                        </div>
                        <Badge variant={status.variant}>{status.label}</Badge>
                        {checklist.isTemplate && (
                          <Badge variant="default" className="bg-indigo-500/10 text-indigo-600">
                            Modelo RDC
                          </Badge>
                        )}
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 touch-always-visible transition-opacity">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); router.push(`/checklists/${checklist.id}`); }}>
                              <Eye className="h-4 w-4 mr-2" /> Ver
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); router.push(`/checklists/${checklist.id}/edit`); }}>
                              <Edit className="h-4 w-4 mr-2" /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); duplicateChecklist.mutate(checklist.id); }}>
                              <Copy className="h-4 w-4 mr-2" /> Duplicar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {checklist.status === 'DRAFT' && (
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); publishChecklist.mutate(checklist.id); }}>
                                <Send className="h-4 w-4 mr-2" /> Publicar
                              </DropdownMenuItem>
                            )}
                            {checklist.status === 'PUBLISHED' && (
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); archiveChecklist.mutate(checklist.id); }}>
                                <Archive className="h-4 w-4 mr-2" /> Arquivar
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={(e) => { e.stopPropagation(); setDeleteId(checklist.id); }}
                            >
                              <Trash2 className="h-4 w-4 mr-2" /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    <CardTitle className="text-base mt-2">{checklist.name}</CardTitle>
                    <CardDescription className="line-clamp-2">{checklist.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        {checklist._count?.sections ?? checklist.sectionsCount ?? 0} seções
                      </span>
                      <span>{checklist.totalQuestions ?? checklist.questionsCount ?? 0} perguntas</span>
                      <span>v{checklist.version ?? 1}</span>
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {checklist.updatedAt
                          ? new Date(checklist.updatedAt).toLocaleDateString('pt-BR')
                          : '—'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {checklist._count?.inspections ?? checklist.inspectionsCount ?? 0} inspeções
                      </span>
                    </div>

                    {/* Item 1.5: atalhos para os modelos RDC */}
                    {checklist.isTemplate && checklist.status === 'PUBLISHED' && (
                      <div className="flex gap-2 mt-3">
                        <Button
                          variant="gradient"
                          size="sm"
                          className="h-8 flex-1 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/inspections/new?checklistId=${checklist.id}`);
                          }}
                        >
                          <SearchCheck className="h-3.5 w-3.5 mr-1" /> Usar em inspeção
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 flex-1 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateChecklist.mutate(checklist.id, {
                              onSuccess: (copy: any) => router.push(`/checklists/${copy.id}/edit`),
                            });
                          }}
                        >
                          <Copy className="h-3.5 w-3.5 mr-1" /> Duplicar e editar
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => { if (!open) setDeleteId(null); }}
        title="Excluir Checklist"
        description="Tem certeza que deseja excluir este checklist? Esta ação não pode ser desfeita."
        variant="destructive"
        confirmLabel="Excluir"
        onConfirm={() => {
          if (deleteId) {
            deleteChecklist.mutate(deleteId);
            setDeleteId(null);
          }
        }}
        loading={deleteChecklist.isPending}
      />
    </motion.div>
  );
}
