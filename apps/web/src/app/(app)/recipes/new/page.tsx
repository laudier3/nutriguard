'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, ChefHat, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { recipesApi } from '@/lib/api-services';

export default function NewRecipePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [portions, setPortions] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await recipesApi.create({
        name, category, description,
        portions: portions ? parseInt(portions) : undefined,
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
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><label className="text-sm font-medium">Categoria</label><Input placeholder="Ex: Molhos" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Porções</label><Input placeholder="Ex: 20" type="number" value={portions} onChange={(e) => setPortions(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><label className="text-sm font-medium">Descrição</label><Input placeholder="Descrição da receita..." value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="flex gap-2 pt-2">
            <Button onClick={handleSubmit} disabled={submitting || !name.trim()}>
              {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}Criar Receita
            </Button>
            <Button variant="ghost" onClick={() => router.back()}>Cancelar</Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
