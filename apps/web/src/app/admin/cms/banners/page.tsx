'use client';

import { motion } from 'framer-motion';
import { Megaphone, Plus, Pencil, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const mockBanners = [
  { id: '1', title: 'Promoção de Verão', location: 'home_top', status: 'ACTIVE', impressions: 1240 },
  { id: '2', title: 'Planos com Desconto', location: 'sidebar', status: 'ACTIVE', impressions: 890 },
];

export default function AdminCmsBannersPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Banners</h2>
          <p className="text-muted-foreground mt-1">Gerenciar banners do site</p>
        </div>
        <Button size="sm"><Plus className="h-4 w-4 mr-2" />Novo Banner</Button>
      </div>

      {mockBanners.length === 0 ? (
        <Card><CardContent className="p-12 flex flex-col items-center text-center">
          <Megaphone className="h-10 w-10 text-muted-foreground mb-3" />
          <p className="text-sm font-medium">Nenhum banner criado</p>
          <p className="text-sm text-muted-foreground mt-1">Crie banners promocionais para o site.</p>
        </CardContent></Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border">
                <th className="text-left p-4 font-medium text-muted-foreground">Título</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Localização</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Impressões</th>
                <th className="text-left p-4 font-medium text-muted-foreground">Ações</th>
              </tr></thead>
              <tbody>
                {mockBanners.map((banner) => (
                  <tr key={banner.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    <td className="p-4 font-medium">{banner.title}</td>
                    <td className="p-4"><code className="text-xs bg-muted px-1.5 py-0.5 rounded">{banner.location}</code></td>
                    <td className="p-4"><span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-emerald-500/10 text-emerald-500">Ativo</span></td>
                    <td className="p-4 text-muted-foreground">{banner.impressions.toLocaleString('pt-BR')}</td>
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
      )}
    </motion.div>
  );
}
