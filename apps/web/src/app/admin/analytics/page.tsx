'use client';

import { motion } from 'framer-motion';
import { BarChart3, TrendingUp, Users, DollarSign } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminAnalyticsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Analytics</h2>
        <p className="text-muted-foreground mt-1">Métricas e insights da plataforma</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Users className="h-4 w-4" /> Aquisição de Usuários</CardTitle></CardHeader>
          <CardContent>
            <div className="h-48 flex items-center justify-center rounded-lg bg-muted/30">
              <BarChart3 className="h-12 w-12 text-muted-foreground/50" />
            </div>
            <p className="text-xs text-muted-foreground text-center mt-3">Gráfico de aquisição será carregado com dados reais do backend.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><DollarSign className="h-4 w-4" /> Receita Mensal</CardTitle></CardHeader>
          <CardContent>
            <div className="h-48 flex items-center justify-center rounded-lg bg-muted/30">
              <TrendingUp className="h-12 w-12 text-muted-foreground/50" />
            </div>
            <p className="text-xs text-muted-foreground text-center mt-3">Gráfico de receita será carregado com dados reais do backend.</p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader><CardTitle className="text-base">Distribuição de Usuários por Perfil</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64 flex items-center justify-center rounded-lg bg-muted/30">
              <BarChart3 className="h-16 w-16 text-muted-foreground/50" />
            </div>
            <p className="text-xs text-muted-foreground text-center mt-3">Distribuição de perfis será exibida com dados da API.</p>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
