'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, Search, MoreVertical, Download, Clock, History, Files, FileCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import { useDocuments } from '@/hooks/use-documents';
import { DocumentModal } from '@/components/shared/document-modal';
import {
  docTypeStyles, documentStatusBadge, DOCUMENT_TYPES, type DocumentType,
} from '@/lib/document-types';

/** Debounce manual (não há lib de debounce no projeto) — evita request por tecla. */
function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

type TabValue = 'ALL' | DocumentType;

export default function DocumentsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabValue>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const search = useDebouncedValue(searchInput);

  // Reset paginação ao trocar aba ou busca
  useEffect(() => { setPage(1); }, [search, activeTab]);

  const { data, isLoading, error, refetch } = useDocuments({
    search: search || undefined,
    type: activeTab === 'ALL' ? undefined : activeTab,
    page,
    limit: 10,
  });

  const documents = data?.data ?? [];
  const meta = data?.meta;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-foreground break-words">Documentos</h1>
          <p className="text-muted-foreground mt-1">POPs, Manuais, Registros e Fichas Técnicas</p>
        </div>
        <Button variant="gradient" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" /> Novo Documento
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex-1 max-w-md">
              <Input
                placeholder="Buscar documentos..."
                icon={<Search className="h-4 w-4" />}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)}>
            <TabsList className="w-full overflow-x-auto justify-start">
              <TabsTrigger value="ALL" className="whitespace-nowrap">
                <Files className="h-3.5 w-3.5 mr-1" /> Todos
              </TabsTrigger>
              {DOCUMENT_TYPES.map((type) => {
                const style = docTypeStyles[type];
                const Icon = style.icon;
                return (
                  <TabsTrigger key={type} value={type} className="whitespace-nowrap">
                    <Icon className="h-3.5 w-3.5 mr-1" /> {style.label}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        </CardContent>
      </Card>

      {error ? (
        <ErrorState
          title="Erro ao carregar documentos"
          message={(error as any)?.response?.data?.message || 'Ocorreu um erro inesperado. Tente novamente.'}
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} variant="rectangular" className="h-20" />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileCheck}
          title="Nenhum documento encontrado"
          description={search || activeTab !== 'ALL'
            ? 'Tente ajustar a busca ou trocar de aba.'
            : 'Crie o primeiro documento para começar a organizar o acervo da sua empresa.'}
          action={{ label: 'Novo documento', onClick: () => setCreateOpen(true) }}
        />
      ) : (
        <>
          <div className="space-y-3">
            {documents.map((doc, i) => {
              const style = docTypeStyles[doc.type] || docTypeStyles.OTHER;
              const Icon = style.icon;
              const statusBadge = documentStatusBadge(doc.status);
              const isExpiringSoon = doc.validUntil && new Date(doc.validUntil).getTime() - Date.now() < 30 * 86400000;

              return (
                <motion.div
                  key={doc.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                >
                  <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/documents/${doc.id}`)}>
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl', style.bg)}>
                          <Icon className={cn('h-5 w-5', style.color)} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground truncate">{doc.title}</h3>
                            <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-primary/10 text-primary">v{doc.version}</span>
                            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-muted-foreground">
                            <span>{style.label}{doc.category ? ` · ${doc.category}` : ''}</span>
                            <span className="flex items-center gap-1"><History className="h-3 w-3" /> {doc._count.versions} {doc._count.versions === 1 ? 'versão' : 'versões'}</span>
                            {doc.validUntil && (
                              <span className={cn('flex items-center gap-1', isExpiringSoon && 'text-destructive font-medium')}>
                                <Clock className="h-3 w-3" />
                                {isExpiringSoon ? 'Vence em breve' : `Vence ${new Date(doc.validUntil).toLocaleDateString('pt-BR')}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Button variant="ghost" size="icon" className="h-8 w-8"><Download className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Mostrando {((meta.page - 1) * meta.limit) + 1} a {Math.min(meta.page * meta.limit, meta.total)} de {meta.total}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Próximo</Button>
              </div>
            </div>
          )}
        </>
      )}

      <DocumentModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultType={activeTab === 'ALL' ? undefined : activeTab}
      />
    </motion.div>
  );
}
