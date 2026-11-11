'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, ChefHat, DollarSign, PieChart, Clock, Users, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { recipesApi } from '@/lib/api-services';
import { cn, formatCurrency } from '@/lib/utils';

export default function RecipesPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [recipes, setRecipes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRecipes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await recipesApi.getAll({ search: search || undefined });
      setRecipes(data.data || data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar receitas');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { fetchRecipes(); }, [fetchRecipes]);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-3xl font-bold text-foreground">Receitas</h1><p className="text-muted-foreground mt-1">Gerencie receitas, custos e tabela nutricional</p></div>
        <Button variant="gradient" onClick={() => router.push('/recipes/new')}><Plus className="h-4 w-4 mr-2" /> Nova Receita</Button>
      </div>

      <Card><CardContent className="p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar receitas..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </CardContent></Card>

      {loading && <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}

      {error && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div><p className="text-sm font-medium text-destructive">Erro ao carregar</p><p className="text-sm text-muted-foreground">{error}</p></div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchRecipes}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && recipes.length === 0 && (
        <Card><CardContent className="p-12 flex flex-col items-center text-center">
          <ChefHat className="h-10 w-10 text-muted-foreground mb-3" />
          <p className="text-sm font-medium">Nenhuma receita encontrada</p>
          <p className="text-sm text-muted-foreground mt-1">{search ? 'Tente alterar a busca.' : 'Crie sua primeira receita.'}</p>
        </CardContent></Card>
      )}

      {!loading && !error && recipes.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {recipes.map((r, i) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className="hover:shadow-lg transition-all cursor-pointer" onClick={() => router.push(`/recipes/${r.id}`)}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/10"><ChefHat className="h-5 w-5 text-amber-500" /></div>
                      {r.category && <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{r.category}</span>}
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-foreground mb-3">{r.name}</h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {r.portions && <div className="flex items-center gap-1 text-muted-foreground"><Users className="h-3 w-3" /> {r.portions} porções</div>}
                    {r.costPerPortion != null && <div className="flex items-center gap-1 text-muted-foreground"><DollarSign className="h-3 w-3" /> Custo: {formatCurrency(r.costPerPortion)}/un</div>}
                    {r.salePrice != null && <div className="flex items-center gap-1 text-muted-foreground"><PieChart className="h-3 w-3" /> Venda: {formatCurrency(r.salePrice)}</div>}
                    {r.profitMargin != null && (
                      <div className="flex items-center gap-1"><span className={cn('font-bold', r.profitMargin >= 70 ? 'text-success' : 'text-warning')}>{Math.round(r.profitMargin)}% margem</span></div>
                    )}
                  </div>
                  {r.updatedAt && <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1"><Clock className="h-3 w-3" /> {new Date(r.updatedAt).toLocaleDateString('pt-BR')}</p>}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
