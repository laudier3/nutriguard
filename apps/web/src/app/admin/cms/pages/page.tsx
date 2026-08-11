'use client';

import { motion } from 'framer-motion';
import { FileText, Plus, Pencil, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const mockPages = [
  { id: '1', title: 'Termos de Uso', slug: 'termos-de-uso', status: 'PUBLISHED', updatedAt: '2026-07-20' },
  { id: '2', title: 'Política de Privacidade', slug: 'privacidade', status: 'PUBLISHED', updatedAt: '2026-07-18' },
  { id: '3', title: 'Sobre Nós', slug: 'sobre', status: 'DRAFT', updatedAt: '2026-07-15' },
];

export default function AdminCmsPagesPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Páginas</h2>
          <p className="text-muted-foreground mt-1">Gerenciar páginas de conteúdo</p>
        </div>
        <Button size="sm"><Plus className="h-4 w-4 mr-2" />Nova Página</Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              <th className="text-left p-4 font-medium text-muted-foreground">Título</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Slug</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Atualizada</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
            </tr></thead>
            <tbody>
              {mockPages.map((page) => (
                <tr key={page.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="p-4 font-medium">{page.title}</td>
                  <td className="p-4"><code className="text-xs bg-muted px-1.5 py-0.5 rounded">{page.slug}</code></td>
                  <td className="p-4">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${page.status === 'PUBLISHED' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                      {page.status === 'PUBLISHED' ? 'Publicado' : 'Rascunho'}
                    </span>
                  </td>
                  <td className="p-4 text-muted-foreground">{new Date(page.updatedAt).toLocaleDateString('pt-BR')}</td>
                  <td className="p-4">
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm"><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="outline" size="sm" className="text-destructive hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
