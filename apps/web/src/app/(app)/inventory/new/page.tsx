'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Package, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { useCreateInventoryItem } from '@/hooks/use-inventory';

export default function NewInventoryPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('kg');
  const [currentStock, setCurrentStock] = useState('');
  const [minStock, setMinStock] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [expirationDate, setExpirationDate] = useState('');

  const createItem = useCreateInventoryItem();

  const handleSubmit = async () => {
    if (!name.trim()) return;
    try {
      await createItem.mutateAsync({
        name: name.trim(),
        sku: sku || undefined,
        category: category || undefined,
        unit,
        currentStock: currentStock ? parseFloat(currentStock) : 0,
        minStock: minStock ? parseFloat(minStock) : undefined,
        costPrice: costPrice ? parseFloat(costPrice) : undefined,
        expirationDate: expirationDate || undefined,
      });
      router.push('/inventory');
    } catch {
      // toast handled by hook's onError
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div><h1 className="text-2xl font-bold">Novo Item</h1><p className="text-muted-foreground mt-1">Cadastrar produto no estoque</p></div>
      </div>
      <Card><CardContent className="p-4 md:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2 sm:col-span-2"><label className="text-sm font-medium">Nome *</label><Input placeholder="Nome do produto" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">SKU</label><Input placeholder="Código" value={sku} onChange={(e) => setSku(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Categoria</label><Input placeholder="Ex: Insumos" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Unidade</label><select className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" value={unit} onChange={(e) => setUnit(e.target.value)}><option value="kg">kg</option><option value="g">g</option><option value="l">L</option><option value="ml">ml</option><option value="un">un</option><option value="cx">Caixa</option><option value="pct">Pacote</option></select></div>
          <div className="space-y-2"><label className="text-sm font-medium">Estoque Atual</label><Input type="number" placeholder="0" value={currentStock} onChange={(e) => setCurrentStock(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Estoque Mínimo</label><Input type="number" placeholder="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Preço de Custo (R$)</label><Input type="number" placeholder="0.00" step="0.01" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Data de Validade</label><Input type="date" value={expirationDate} onChange={(e) => setExpirationDate(e.target.value)} /></div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button onClick={handleSubmit} disabled={createItem.isPending || !name.trim()} loading={createItem.isPending}>
            <Plus className="h-4 w-4 mr-2" />Cadastrar
          </Button>
          <Button variant="ghost" onClick={() => router.back()}>Cancelar</Button>
        </div>
      </CardContent></Card>
    </motion.div>
  );
}
