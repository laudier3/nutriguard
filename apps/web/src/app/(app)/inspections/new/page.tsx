'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, SearchCheck, Building2, ClipboardCheck,
  CalendarDays, MapPin, User, FileText, Save, Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

export default function NewInspectionPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      toast.success('Inspeção criada com sucesso!');
      router.push('/inspections');
    } catch {
      toast.error('Erro ao criar inspeção');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Nova Inspeção</h1>
          <p className="text-muted-foreground">Agende uma nova inspeção sanitária</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Informações da Inspeção</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input label="Título da inspeção" placeholder="Ex: Inspeção Sanitária - Restaurante X" icon={<SearchCheck className="h-4 w-4" />} />
            <div>
              <label className="mb-1.5 block text-sm font-medium">Cliente</label>
              <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Selecione um cliente</option>
                <option value="1">Restaurante Sabor & Arte</option>
                <option value="2">Padaria Pão Dourado</option>
                <option value="3">Supermercado Bom Preço</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Checklist</label>
              <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Selecione um checklist</option>
                <option value="1">Checklist BPF - Restaurantes (v3)</option>
                <option value="2">Inspeção Sanitária - Padarias (v2)</option>
                <option value="3">Auditoria HACCP - Indústria (v5)</option>
              </select>
            </div>
            <Input label="Data e Hora" type="datetime-local" icon={<CalendarDays className="h-4 w-4" />} />
            <Input label="Endereço da Inspeção" placeholder="Endereço completo" icon={<MapPin className="h-4 w-4" />} />
            <div>
              <label className="mb-1.5 block text-sm font-medium">Inspetor Responsável</label>
              <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="me">Eu mesmo</option>
                <option value="2">Maria Santos</option>
                <option value="3">Pedro Costa</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Descrição / Observações</label>
              <textarea rows={3} className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" placeholder="Detalhes adicionais sobre a inspeção..." />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" type="button" onClick={() => router.back()}>Cancelar</Button>
          <Button variant="outline" type="submit" loading={isLoading}>
            <Save className="h-4 w-4 mr-2" /> Agendar
          </Button>
          <Button variant="gradient" onClick={() => { toast.success('Inspeção iniciada!'); router.push('/inspections/2/conduct'); }}>
            <Play className="h-4 w-4 mr-2" /> Iniciar Agora
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
