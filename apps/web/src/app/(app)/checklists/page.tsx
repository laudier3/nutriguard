'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, Search, ClipboardCheck, MoreVertical, Copy, Eye,
  Edit, Trash2, Send, Archive, FileText, Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const mockChecklists = [
  {
    id: '1', name: 'Checklist BPF - Restaurantes', description: 'Boas Práticas de Fabricação para restaurantes',
    category: 'BPF', status: 'PUBLISHED', version: 3,
    sectionsCount: 8, questionsCount: 52, inspectionsCount: 124,
    updatedAt: '2026-07-25',
  },
  {
    id: '2', name: 'Inspeção Sanitária - Padarias', description: 'Checklist completo para avaliação sanitária de padarias',
    category: 'Sanitária', status: 'PUBLISHED', version: 2,
    sectionsCount: 6, questionsCount: 38, inspectionsCount: 89,
    updatedAt: '2026-07-20',
  },
  {
    id: '3', name: 'Auditoria HACCP - Indústria', description: 'Auditoria baseada nos princípios HACCP',
    category: 'HACCP', status: 'PUBLISHED', version: 5,
    sectionsCount: 12, questionsCount: 84, inspectionsCount: 56,
    updatedAt: '2026-07-18',
  },
  {
    id: '4', name: 'Checklist Recebimento', description: 'Verificação de matérias-primas no recebimento',
    category: 'Recebimento', status: 'DRAFT', version: 1,
    sectionsCount: 4, questionsCount: 22, inspectionsCount: 0,
    updatedAt: '2026-07-15',
  },
  {
    id: '5', name: 'Inspeção - Food Trucks', description: 'Checklist adaptado para food trucks e eventos',
    category: 'Sanitária', status: 'ARCHIVED', version: 1,
    sectionsCount: 5, questionsCount: 30, inspectionsCount: 12,
    updatedAt: '2026-06-10',
  },
];

const statusStyles: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Rascunho', color: 'bg-amber-500/10 text-amber-500' },
  PUBLISHED: { label: 'Publicado', color: 'bg-success/10 text-success' },
  ARCHIVED: { label: 'Arquivado', color: 'bg-muted text-muted-foreground' },
};

export default function ChecklistsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const router = useRouter();

  const filtered = mockChecklists.filter((c) => {
    if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter && c.status !== statusFilter) return false;
    return true;
  });

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Checklists</h1>
          <p className="text-muted-foreground mt-1">Crie e gerencie seus modelos de checklist</p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/checklists/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Checklist
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-[200px] max-w-md">
              <Input
                placeholder="Buscar checklists..."
                icon={<Search className="h-4 w-4" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {['', 'PUBLISHED', 'DRAFT', 'ARCHIVED'].map((s) => (
              <Button
                key={s}
                variant={statusFilter === s ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter(s)}
              >
                {s === '' ? 'Todos' : statusStyles[s]?.label || s}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((checklist, i) => (
          <motion.div
            key={checklist.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <Card className="hover:shadow-lg transition-all duration-200 group cursor-pointer"
              onClick={() => router.push(`/checklists/${checklist.id}`)}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                      <ClipboardCheck className="h-5 w-5 text-primary" />
                    </div>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', statusStyles[checklist.status]?.color)}>
                      {statusStyles[checklist.status]?.label}
                    </span>
                  </div>
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <CardTitle className="text-base mt-2">{checklist.name}</CardTitle>
                <CardDescription className="line-clamp-2">{checklist.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <FileText className="h-3 w-3" /> {checklist.sectionsCount} seções
                  </span>
                  <span>{checklist.questionsCount} perguntas</span>
                  <span>v{checklist.version}</span>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(checklist.updatedAt).toLocaleDateString('pt-BR')}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {checklist.inspectionsCount} inspeções
                  </span>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
