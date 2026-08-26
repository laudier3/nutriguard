'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, ChefHat, Plus, Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { recipesApi } from '@/lib/api-services';

type NewIngredient = { name: string; quantity: string; unit: string; unitCost: string };

const UNITS = ['g', 'kg', 'ml', 'L', 'un', 'colher', 'xicara'];

export default function NewRecipePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [portions, setPortions] = useState('');
  const [portionWeight, setPortionWeight] = useState('');
  const [description, setDescription] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [ingredients, setIngredients] = useState<NewIngredient[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const addIngredient = () => {
    setIngredients((prev) => [...prev, { name: '', quantity: '', unit: 'g', unitCost: '' }]);
  };

  const removeIngredient = (index: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== index));
  };

  const updateIngredient = (index: number, field: keyof NewIngredient, value: string) => {
    setIngredients((prev) => prev.map((ing, i) => (i === index ? { ...ing, [field]: value } : ing)));
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await recipesApi.create({
        name, category, description,
        portions: portions ? parseInt(portions) : undefined,
        portionWeight: portionWeight ? parseFloat(portionWeight.replace(',', '.')) : undefined,
        salePrice: salePrice ? parseFloat(salePrice.replace(',', '.')) : undefined,
        ingredients: ingredients
          .filter((ing) => ing.name.trim() && ing.quantity)
          .map((ing) => ({
            name: ing.name.trim(),
            quantity: parseFloat(ing.quantity.replace(',', '.')),
            unit: ing.unit || 'g',
            unitCost: ing.unitCost ? parseFloat(ing.unitCost.replace(',', '.')) : undefined,
          })),
      });
      router.push('/recipes');
    } catch (err: any) {
      alert('Erro ao criar receita: ' + (err?.response?.data?.message || err?.message));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div><h1 className="text-2xl font-bold text-foreground">Nova Receita</h1><p className="text-muted-foreground mt-1">Cadastre uma nova receita</p></div>
      </div>
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2"><label className="text-sm font-medium">Nome da Receita</label><Input placeholder="Ex: Molho à Bolonhesa" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2"><label className="text-sm font-medium">Categoria</label><Input placeholder="Ex: Molhos" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Porções</label><Input placeholder="Ex: 20" type="number" value={portions} onChange={(e) => setPortions(e.target.value)} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Peso da porção (g)</label><Input placeholder="Ex: 60" type="number" step="0.01" min="0" value={portionWeight} onChange={(e) => setPortionWeight(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><label className="text-sm font-medium">Preço de venda (R$)</label><Input placeholder="Ex: 25.90" type="number" step="0.01" min="0" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Descrição</label><Input placeholder="Descrição da receita..." value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        </CardContent>
      </Card>

      {/* Ingredients */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Ingredientes ({ingredients.length})</CardTitle>
          <Button variant="outline" size="sm" onClick={addIngredient}><Plus className="h-4 w-4 mr-1" /> Adicionar</Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {ingredients.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">
              Nenhum ingrediente ainda. Clique em &ldquo;Adicionar&rdquo;.
            </p>
          )}
          {ingredients.map((ing, index) => (
            <div key={index} className="p-4 rounded-lg border border-border bg-muted/30 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Ingrediente {index + 1}</p>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeIngredient(index)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Nome do ingrediente" value={ing.name} onChange={(e) => updateIngredient(index, 'name', e.target.value)} />
                <div className="flex gap-2">
                  <Input placeholder="Qtd" type="number" className="flex-1" value={ing.quantity} onChange={(e) => updateIngredient(index, 'quantity', e.target.value)} />
                  <select
                    className="w-20 rounded-lg border border-input bg-background px-3 text-sm"
                    value={ing.unit}
                    onChange={(e) => updateIngredient(index, 'unit', e.target.value)}
                  >
                    {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <Input placeholder="Custo unitário (R$)" type="number" value={ing.unitCost} onChange={(e) => updateIngredient(index, 'unitCost', e.target.value)} />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex gap-2 pt-2">
        <Button onClick={handleSubmit} disabled={submitting || !name.trim()}>
          {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ChefHat className="h-4 w-4 mr-2" />}Criar Receita
        </Button>
        <Button variant="ghost" onClick={() => router.back()}>Cancelar</Button>
      </div>
    </motion.div>
  );
}
