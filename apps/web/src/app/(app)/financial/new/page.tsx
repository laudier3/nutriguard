'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, DollarSign, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { financialApi } from '@/lib/api-services';

export default function NewTransactionPage() {
  const router = useRouter();
  const [description, setDescription] = useState('');
  const [type, setType] = useState('REVENUE');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!description.trim() || !amount) return;
    setSubmitting(true);
    try {
      await financialApi.create({ description, type, category, amount: parseFloat(amount), dueDate: dueDate || undefined });
      router.push('/financial');
    } catch (err: any) {
      alert('Erro: ' + (err?.response?.data?.message || err?.message));
    } finally { setSubmitting(false); }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div><h1 className="text-2xl font-bold">Nova Transação</h1><p className="text-muted-foreground mt-1">Registrar receita ou despesa</p></div>
      </div>
      <Card><CardContent className="p-6 space-y-4">
        <div className="space-y-2"><label className="text-sm font-medium">Tipo</label><div className="flex gap-2"><Button variant={type === 'REVENUE' ? 'default' : 'outline'} size="sm" onClick={() => setType('REVENUE')}>Receita</Button><Button variant={type === 'EXPENSE' ? 'default' : 'outline'} size="sm" onClick={() => setType('EXPENSE')}>Despesa</Button></div></div>
        <div className="space-y-2"><label className="text-sm font-medium">Descrição</label><Input placeholder="Ex: Mensalidade consultoria" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><label className="text-sm font-medium">Categoria</label><Input placeholder="Ex: Consultoria" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
          <div className="space-y-2"><label className="text-sm font-medium">Data</label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
        </div>
        <div className="space-y-2"><label className="text-sm font-medium">Valor (R$)</label><Input type="number" placeholder="0.00" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="flex gap-2 pt-2">
          <Button onClick={handleSubmit} disabled={submitting || !description.trim() || !amount}>{submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}Registrar</Button>
          <Button variant="ghost" onClick={() => router.back()}>Cancelar</Button>
        </div>
      </CardContent></Card>
    </motion.div>
  );
}
