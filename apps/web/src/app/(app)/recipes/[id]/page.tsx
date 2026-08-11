'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, ChefHat, DollarSign, Users, PieChart, Plus, Trash2, Loader2, AlertCircle, RefreshCw, X, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { recipesApi } from '@/lib/api-services';
import { formatCurrency } from '@/lib/utils';

export default function RecipeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [recipe, setRecipe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add ingredient form
  const [showAddIngredient, setShowAddIngredient] = useState(false);
  const [newIngredient, setNewIngredient] = useState({ name: '', quantity: '', unit: 'g', unitCost: '' });

  const fetchRecipe = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await recipesApi.getById(id);
      setRecipe(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar receita');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchRecipe(); }, [fetchRecipe]);

  const handleAddIngredient = async () => {
    if (!newIngredient.name.trim() || !newIngredient.quantity) return;
    setSubmitting(true);
    try {
      await recipesApi.addIngredient(id, {
        name: newIngredient.name,
        quantity: parseFloat(newIngredient.quantity),
        unit: newIngredient.unit || 'g',
        unitCost: newIngredient.unitCost ? parseFloat(newIngredient.unitCost) : undefined,
      });
      setNewIngredient({ name: '', quantity: '', unit: 'g', unitCost: '' });
      setShowAddIngredient(false);
      await fetchRecipe();
    } catch (err: any) {
      alert('Erro ao adicionar: ' + (err?.response?.data?.message || err?.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIngredient = async (ingredientId: string) => {
    if (!confirm('Remover este ingrediente?')) return;
    try {
      await recipesApi.deleteIngredient(id, ingredientId);
      await fetchRecipe();
    } catch (err: any) {
      alert('Erro ao remover: ' + (err?.response?.data?.message || err?.message));
    }
  };

  const handleCalculateCost = async () => {
    try {
      await recipesApi.calculateCost(id);
      await fetchRecipe();
    } catch (err: any) {
      alert('Erro ao calcular custo: ' + (err?.response?.data?.message || err?.message));
    }
  };

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (error) return (
    <div className="max-w-2xl mx-auto py-10">
      <Card className="border-destructive/50 bg-destructive/5"><CardContent className="p-6 flex flex-col items-center text-center gap-4">
        <AlertCircle className="h-10 w-10 text-destructive" />
        <p className="text-sm font-medium text-destructive">Erro ao carregar receita</p><p className="text-sm text-muted-foreground">{error}</p>
        <div className="flex gap-2"><Button variant="outline" size="sm" onClick={fetchRecipe}><RefreshCw className="h-4 w-4 mr-2" />Tentar novamente</Button><Button variant="ghost" size="sm" onClick={() => router.back()}><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Button></div>
      </CardContent></Card>
    </div>
  );
  if (!recipe) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/10"><ChefHat className="h-5 w-5 text-amber-500" /></div>
          <div><h1 className="text-2xl font-bold text-foreground">{recipe.name}</h1>{recipe.category && <p className="text-sm text-muted-foreground">{recipe.category}</p>}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="p-4 text-center"><Users className="h-5 w-5 text-muted-foreground mx-auto mb-1" /><p className="text-2xl font-bold">{recipe.portions || '—'}</p><p className="text-xs text-muted-foreground">Porções</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><DollarSign className="h-5 w-5 text-muted-foreground mx-auto mb-1" /><p className="text-2xl font-bold">{recipe.costPerPortion ? formatCurrency(recipe.costPerPortion) : '—'}</p><p className="text-xs text-muted-foreground">Custo/Un</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><PieChart className="h-5 w-5 text-muted-foreground mx-auto mb-1" /><p className="text-2xl font-bold">{recipe.salePrice ? formatCurrency(recipe.salePrice) : '—'}</p><p className="text-xs text-muted-foreground">Venda</p></CardContent></Card>
      </div>

      {recipe.totalCost != null && (
        <div className="grid grid-cols-2 gap-4">
          <Card className="bg-emerald-500/5 border-emerald-500/20"><CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-emerald-500">{formatCurrency(recipe.totalCost)}</p><p className="text-xs text-muted-foreground">Custo Total</p>
          </CardContent></Card>
          {recipe.profitMargin != null && (
            <Card className={recipe.profitMargin >= 50 ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-amber-500/5 border-amber-500/20'}><CardContent className="p-4 text-center">
              <p className={`text-2xl font-bold ${recipe.profitMargin >= 50 ? 'text-emerald-500' : 'text-amber-500'}`}>{Math.round(recipe.profitMargin)}%</p><p className="text-xs text-muted-foreground">Margem de Lucro</p>
            </CardContent></Card>
          )}
        </div>
      )}

      {recipe.description && <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">{recipe.description}</p></CardContent></Card>}

      {/* Ingredients */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Ingredientes ({recipe.ingredients?.length || 0})</CardTitle>
          {!showAddIngredient && (
            <Button variant="outline" size="sm" onClick={() => setShowAddIngredient(true)}><Plus className="h-4 w-4 mr-1" /> Adicionar</Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {showAddIngredient && (
            <div className="p-4 rounded-lg border border-border bg-muted/30 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Novo Ingrediente</p>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowAddIngredient(false)}><X className="h-4 w-4" /></Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Nome do ingrediente" value={newIngredient.name} onChange={(e) => setNewIngredient((p) => ({ ...p, name: e.target.value }))} />
                <div className="flex gap-2">
                  <Input placeholder="Qtd" type="number" className="flex-1" value={newIngredient.quantity} onChange={(e) => setNewIngredient((p) => ({ ...p, quantity: e.target.value }))} />
                  <select className="w-20 rounded-lg border border-input bg-background px-3 text-sm" value={newIngredient.unit} onChange={(e) => setNewIngredient((p) => ({ ...p, unit: e.target.value }))}>
                    <option value="g">g</option><option value="kg">kg</option><option value="ml">ml</option><option value="L">L</option><option value="un">un</option><option value="colher">colher</option><option value="xicara">xícara</option>
                  </select>
                </div>
              </div>
              <Input placeholder="Custo unitário (R$)" type="number" value={newIngredient.unitCost} onChange={(e) => setNewIngredient((p) => ({ ...p, unitCost: e.target.value }))} />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleAddIngredient} disabled={submitting || !newIngredient.name.trim() || !newIngredient.quantity}>
                  {submitting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}Salvar
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowAddIngredient(false)}>Cancelar</Button>
              </div>
            </div>
          )}

          {recipe.ingredients?.length > 0 ? (
            <div className="space-y-1">
              {recipe.ingredients.map((ing: any) => (
                <div key={ing.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50">
                  <div>
                    <p className="text-sm font-medium">{ing.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {ing.quantity} {ing.unit}
                      {ing.unitCost ? ` · R$ ${ing.unitCost}/un` : ''}
                      {ing.totalCost ? ` · Total: ${formatCurrency(ing.totalCost)}` : ''}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDeleteIngredient(ing.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          ) : !showAddIngredient ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhum ingrediente cadastrado. Clique em &ldquo;Adicionar&rdquo;.</p>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button variant="gradient" className="flex-1" onClick={handleCalculateCost}>Calcular Custo e Nutricional</Button>
      </div>
    </motion.div>
  );
}
