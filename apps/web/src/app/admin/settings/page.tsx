'use client';

import { motion } from 'framer-motion';
import { Settings, Save } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function AdminSettingsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Configurações</h2>
        <p className="text-muted-foreground mt-1">Configurações gerais da plataforma</p>
      </div>

      <Card>
        <CardContent className="p-6 space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Nome da Plataforma</label>
            <Input defaultValue="NutriGuards" />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Email de Suporte</label>
            <Input defaultValue="suporte@nutriguards.com" type="email" />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Trial padrão (dias)</label>
            <Input defaultValue="7" type="number" />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Limite de empresas por plano FREE</label>
            <Input defaultValue="1" type="number" />
          </div>

          <Button><Save className="h-4 w-4 mr-2" />Salvar Configurações</Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
