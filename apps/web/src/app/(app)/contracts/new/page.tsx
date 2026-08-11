'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import {
  ArrowLeft, CalendarDays, DollarSign, Hash, Loader2, Repeat, Save, Tag,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { contractsApi, clientsApi } from '@/lib/api-services';
import { toast } from 'sonner';

const contractSchema = z
  .object({
    clientId: z.string().min(1, 'Selecione um cliente'),
    title: z.string().min(3, 'Título é obrigatório'),
    number: z.string().optional(),
    value: z.number().optional(),
    startDate: z.string().min(1, 'Data de início é obrigatória'),
    endDate: z.string().optional(),
    autoRenew: z.boolean().optional(),
    content: z.string().optional(),
    notes: z.string().optional(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: 'A data de término deve ser posterior à data de início',
    path: ['endDate'],
  });

type ContractForm = z.infer<typeof contractSchema>;

interface ClientOption {
  id: string;
  name: string;
  fantasyName?: string | null;
}

export default function NewContractPage() {
  const router = useRouter();
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [isLoadingClients, setIsLoadingClients] = useState(true);
  const [clientsError, setClientsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ContractForm>({
    resolver: zodResolver(contractSchema),
    defaultValues: { autoRenew: false },
  });

  const fetchClients = async () => {
    setIsLoadingClients(true);
    setClientsError(false);
    try {
      const res = await clientsApi.getAll({ limit: 100 });
      setClients(res.data?.data || []);
    } catch {
      setClientsError(true);
    } finally {
      setIsLoadingClients(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const onSubmit = async (data: ContractForm) => {
    setIsSubmitting(true);
    try {
      await contractsApi.create({
        clientId: data.clientId,
        title: data.title,
        number: data.number || undefined,
        value: data.value ?? undefined,
        startDate: data.startDate,
        endDate: data.endDate || undefined,
        autoRenew: Boolean(data.autoRenew),
        content: data.content ? { body: data.content } : {},
        notes: data.notes || undefined,
      });
      toast.success('Contrato criado com sucesso!');
      router.push('/contracts');
    } catch {
      toast.error('Erro ao criar contrato');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Novo Contrato</h1>
          <p className="text-muted-foreground">Crie um contrato de prestação de serviços</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Client */}
        <Card>
          <CardHeader>
            <CardTitle>Cliente</CardTitle>
            <CardDescription>Selecione o cliente do contrato</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Cliente *</label>
              {isLoadingClients ? (
                <div className="flex items-center gap-2 h-10 rounded-lg border border-input bg-background px-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Carregando clientes...
                </div>
              ) : clientsError ? (
                <div className="flex items-center justify-between h-10 rounded-lg border border-destructive/30 bg-destructive/5 px-3 text-sm text-destructive">
                  <span>Não foi possível carregar os clientes</span>
                  <Button variant="ghost" size="sm" onClick={fetchClients}>Tentar novamente</Button>
                </div>
              ) : (
                <>
                  <select
                    {...register('clientId')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Selecione um cliente</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.fantasyName || client.name}
                      </option>
                    ))}
                  </select>
                  {errors.clientId && (
                    <p className="mt-1 text-xs text-destructive">{errors.clientId.message}</p>
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Details */}
        <Card>
          <CardHeader>
            <CardTitle>Detalhes do Contrato</CardTitle>
            <CardDescription>Informações principais do contrato</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Input
                  label="Título *"
                  placeholder="Ex.: Consultoria Mensal 2026"
                  icon={<Tag className="h-4 w-4" />}
                  error={errors.title?.message}
                  {...register('title')}
                />
              </div>
              <Input
                label="Número"
                placeholder="Ex.: CT-2026-0001"
                icon={<Hash className="h-4 w-4" />}
                {...register('number')}
              />
              <Input
                label="Valor (R$)"
                type="number"
                step="0.01"
                min="0"
                placeholder="Ex.: 2500.00"
                icon={<DollarSign className="h-4 w-4" />}
                error={errors.value?.message}
                {...register('value', {
                  setValueAs: (value: string) => (value === '' ? undefined : Number(value)),
                })}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Data de Início *"
                type="date"
                icon={<CalendarDays className="h-4 w-4" />}
                error={errors.startDate?.message}
                {...register('startDate')}
              />
              <Input
                label="Data de Término"
                type="date"
                icon={<CalendarDays className="h-4 w-4" />}
                error={errors.endDate?.message}
                {...register('endDate')}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input accent-primary"
                {...register('autoRenew')}
              />
              <Repeat className="h-4 w-4 text-muted-foreground" />
              Renovação automática ao final do período
            </label>
          </CardContent>
        </Card>

        {/* Content */}
        <Card>
          <CardHeader>
            <CardTitle>Conteúdo do Contrato</CardTitle>
            <CardDescription>Cláusulas e condições do contrato</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Conteúdo</label>
              <textarea
                {...register('content')}
                rows={8}
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
                placeholder={'1. Objeto do contrato...\n2. Vigência...\n3. Valor e forma de pagamento...'}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Observações</label>
              <textarea
                {...register('notes')}
                rows={2}
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                placeholder="Anotações internas sobre o contrato..."
              />
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" type="button" onClick={() => router.back()}>
            Cancelar
          </Button>
          <Button variant="gradient" type="submit" loading={isSubmitting}>
            <Save className="h-4 w-4 mr-2" />
            Salvar Contrato
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
