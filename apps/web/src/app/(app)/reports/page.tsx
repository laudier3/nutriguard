'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, Search, FileText, MoreVertical, Download, Eye,
  Share2, QrCode, PenLine, Clock, CheckCircle2, Printer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const mockReports = [
  {
    id: '1', title: 'Relatório de Inspeção - Sabor & Arte', type: 'INSPECTION',
    status: 'SIGNED', client: 'Restaurante Sabor & Arte', score: 92,
    signedBy: 'João Silva', signedAt: '2026-07-28', createdAt: '2026-07-28',
  },
  {
    id: '2', title: 'Relatório Mensal - Julho/2026', type: 'MONTHLY',
    status: 'GENERATED', client: null, score: null,
    signedBy: null, signedAt: null, createdAt: '2026-07-27',
  },
  {
    id: '3', title: 'Auditoria HACCP - Bom Preço', type: 'AUDIT',
    status: 'DRAFT', client: 'Supermercado Bom Preço', score: null,
    signedBy: null, signedAt: null, createdAt: '2026-07-25',
  },
  {
    id: '4', title: 'Relatório - Lanchonete QuickBite', type: 'INSPECTION',
    status: 'SIGNED', client: 'Lanchonete QuickBite', score: 65,
    signedBy: 'Pedro Costa', signedAt: '2026-07-20', createdAt: '2026-07-20',
  },
  {
    id: '5', title: 'Relatório de Vistoria Especial', type: 'CUSTOM',
    status: 'ARCHIVED', client: 'Padaria Central', score: null,
    signedBy: 'Maria Santos', signedAt: '2026-06-30', createdAt: '2026-06-30',
  },
];

const statusStyles: Record<string, { label: string; color: string; bg: string }> = {
  DRAFT: { label: 'Rascunho', color: 'text-muted-foreground', bg: 'bg-muted' },
  GENERATED: { label: 'Gerado', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  SIGNED: { label: 'Assinado', color: 'text-success', bg: 'bg-success/10' },
  ARCHIVED: { label: 'Arquivado', color: 'text-amber-500', bg: 'bg-amber-500/10' },
};

export default function ReportsPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Relatórios</h1>
          <p className="text-muted-foreground mt-1">Relatórios de inspeção, auditoria e mais</p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/reports/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Relatório
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <div className="flex-1 max-w-md">
              <Input placeholder="Buscar relatórios..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {['', 'DRAFT', 'GENERATED', 'SIGNED'].map((s) => (
              <Button key={s} variant="outline" size="sm">{s === '' ? 'Todos' : statusStyles[s]?.label}</Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {mockReports.map((report, i) => (
          <motion.div key={report.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/reports/${report.id}`)}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground truncate">{report.title}</h3>
                      <span className={cn('text-xs px-1.5 py-0.5 rounded-full font-medium', statusStyles[report.status]?.bg, statusStyles[report.status]?.color)}>
                        {statusStyles[report.status]?.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      {report.client && <span>Cliente: {report.client}</span>}
                      {report.signedBy && <span className="flex items-center gap-1"><PenLine className="h-3 w-3" /> {report.signedBy}</span>}
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {new Date(report.createdAt).toLocaleDateString('pt-BR')}</span>
                    </div>
                  </div>
                  {report.score && (
                    <span className={cn('text-lg font-bold', report.score >= 80 ? 'text-success' : 'text-warning')}>{report.score}%</span>
                  )}
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Visualizar"><Eye className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Baixar PDF"><Download className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
