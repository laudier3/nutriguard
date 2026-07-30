'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, ChefHat, DollarSign, PieChart, Clock, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/utils';

const mockRecipes = [
  { id: '1', name: 'Molho à Bolonhesa', category: 'Molhos', portions: 20, costPerPortion: 3.45, salePrice: 12.90, profitMargin: 73, updatedAt: '2026-07-25' },
  { id: '2', name: 'Pão Francês', category: 'Panificação', portions: 50, costPerPortion: 0.42, salePrice: 1.50, profitMargin: 72, updatedAt: '2026-07-22' },
  { id: '3', name: 'Bolo de Chocolate', category: 'Confeitaria', portions: 12, costPerPortion: 4.80, salePrice: 18.00, profitMargin: 73, updatedAt: '2026-07-20' },
  { id: '4', name: 'Salada Caesar', category: 'Saladas', portions: 8, costPerPortion: 5.20, salePrice: 22.00, profitMargin: 76, updatedAt: '2026-07-18' },
  { id: '5', name: 'Feijoada Completa', category: 'Pratos', portions: 30, costPerPortion: 8.50, salePrice: 35.00, profitMargin: 76, updatedAt: '2026-07-15' },
  { id: '6', name: 'Hambúrguer Artesanal', category: 'Lanches', portions: 15, costPerPortion: 6.20, salePrice: 25.00, profitMargin: 75, updatedAt: '2026-07-10' },
];

export default function RecipesPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold text-foreground">Receitas</h1><p className="text-muted-foreground mt-1">Gerencie receitas, custos e tabela nutricional</p></div>
        <Button variant="gradient" onClick={() => router.push('/recipes/new')}><Plus className="h-4 w-4 mr-2" /> Nova Receita</Button>
      </div>

      <Card><CardContent className="p-4">
        <Input placeholder="Buscar receitas..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
      </CardContent></Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {mockRecipes.map((r, i) => (
          <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="hover:shadow-lg transition-all cursor-pointer" onClick={() => router.push(`/recipes/${r.id}`)}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/10"><ChefHat className="h-5 w-5 text-amber-500" /></div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{r.category}</span>
                  </div>
                </div>
                <h3 className="text-base font-semibold text-foreground mb-3">{r.name}</h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-1 text-muted-foreground"><Users className="h-3 w-3" /> {r.portions} porções</div>
                  <div className="flex items-center gap-1 text-muted-foreground"><DollarSign className="h-3 w-3" /> Custo: {formatCurrency(r.costPerPortion)}/un</div>
                  <div className="flex items-center gap-1 text-muted-foreground"><PieChart className="h-3 w-3" /> Venda: {formatCurrency(r.salePrice)}</div>
                  <div className="flex items-center gap-1"><span className={cn('font-bold', r.profitMargin >= 70 ? 'text-success' : 'text-warning')}>{r.profitMargin}% margem</span></div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
