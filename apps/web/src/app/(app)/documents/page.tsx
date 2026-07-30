'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, Search, FileCheck, MoreVertical, Download, Clock,
  FileText, BookOpen, ClipboardList, GraduationCap, File,
  Shield, AlertTriangle, History,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const docTypeStyles: Record<string, { icon: any; label: string; color: string; bg: string }> = {
  POP: { icon: ClipboardList, label: 'POP', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  MANUAL: { icon: BookOpen, label: 'Manual', color: 'text-violet-500', bg: 'bg-violet-500/10' },
  RECORD: { icon: FileText, label: 'Registro', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  TECHNICAL_SHEET: { icon: File, label: 'Ficha Técnica', color: 'text-amber-500', bg: 'bg-amber-500/10' },
  TRAINING: { icon: GraduationCap, label: 'Treinamento', color: 'text-rose-500', bg: 'bg-rose-500/10' },
  OTHER: { icon: FileCheck, label: 'Outro', color: 'text-muted-foreground', bg: 'bg-muted' },
};

const mockDocuments = [
  {
    id: '1', title: 'POP - Higienização de Superfícies', type: 'POP', version: 3,
    status: 'active', category: 'Higienização', validUntil: '2027-01-15',
    versionsCount: 3, updatedAt: '2026-07-25',
  },
  {
    id: '2', title: 'Manual de Boas Práticas - Cozinha', type: 'MANUAL', version: 5,
    status: 'active', category: 'BPF', validUntil: '2027-06-30',
    versionsCount: 5, updatedAt: '2026-07-20',
  },
  {
    id: '3', title: 'Registro de Controle de Temperatura', type: 'RECORD', version: 2,
    status: 'active', category: 'Monitoramento', validUntil: null,
    versionsCount: 2, updatedAt: '2026-07-18',
  },
  {
    id: '4', title: 'Ficha Técnica - Molho Especial', type: 'TECHNICAL_SHEET', version: 1,
    status: 'draft', category: 'Produtos', validUntil: null,
    versionsCount: 1, updatedAt: '2026-07-15',
  },
  {
    id: '5', title: 'Treinamento BPF - Equipe Cozinha', type: 'TRAINING', version: 2,
    status: 'active', category: 'Capacitação', validUntil: '2026-12-31',
    versionsCount: 2, updatedAt: '2026-06-10',
  },
  {
    id: '6', title: 'POP - Recebimento de Matérias-Primas', type: 'POP', version: 4,
    status: 'expiring', category: 'Recebimento', validUntil: '2026-08-15',
    versionsCount: 4, updatedAt: '2026-05-20',
  },
];

export default function DocumentsPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Documentos</h1>
          <p className="text-muted-foreground mt-1">POPs, Manuais, Registros e Fichas Técnicas</p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/documents/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Documento
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <div className="flex-1 max-w-md">
              <Input placeholder="Buscar documentos..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {Object.entries(docTypeStyles).map(([type, style]) => (
              <Button key={type} variant="outline" size="sm" className="text-xs">
                <style.icon className="h-3.5 w-3.5 mr-1" /> {style.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {mockDocuments.map((doc, i) => {
          const style = docTypeStyles[doc.type] || docTypeStyles.OTHER;
          const Icon = style.icon;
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
                        <span className={cn('text-xs px-1.5 py-0.5 rounded-full', doc.status === 'active' ? 'bg-success/10 text-success' : doc.status === 'draft' ? 'bg-amber-500/10 text-amber-500' : 'bg-destructive/10 text-destructive')}>
                          {doc.status === 'active' ? 'Ativo' : doc.status === 'draft' ? 'Rascunho' : 'Vencendo'}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                        <span>{style.label} · {doc.category}</span>
                        <span className="flex items-center gap-1"><History className="h-3 w-3" /> {doc.versionsCount} versões</span>
                        {doc.validUntil && (
                          <span className={cn('flex items-center gap-1', isExpiringSoon && 'text-destructive font-medium')}>
                            <Clock className="h-3 w-3" />
                            {isExpiringSoon ? 'Vence em breve' : `Vence ${new Date(doc.validUntil).toLocaleDateString('pt-BR')}`}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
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
    </motion.div>
  );
}
