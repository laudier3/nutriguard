'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import {
  ArrowLeft, User, Building2, Phone, Mail, MapPin,
  Hash, Tag, FileText, Save, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

const clientSchema = z.object({
  type: z.enum(['PF', 'PJ']),
  name: z.string().min(2, 'Nome é obrigatório'),
  fantasyName: z.string().optional(),
  responsibleName: z.string().optional(),
  cnpj: z.string().optional(),
  cpf: z.string().optional(),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  street: z.string().optional(),
  number: z.string().optional(),
  complement: z.string().optional(),
  neighborhood: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zipCode: z.string().optional(),
  segment: z.string().optional(),
  notes: z.string().optional(),
});

type ClientForm = z.infer<typeof clientSchema>;

const segments = [
  { value: 'RESTAURANT', label: 'Restaurante' },
  { value: 'BAKERY', label: 'Padaria' },
  { value: 'BUTCHERY', label: 'Açougue' },
  { value: 'SUPERMARKET', label: 'Supermercado' },
  { value: 'SNACK_BAR', label: 'Lanchonete' },
  { value: 'FOOD_INDUSTRY', label: 'Indústria Alimentícia' },
  { value: 'CATERING', label: 'Buffet' },
  { value: 'HOTEL', label: 'Hotel' },
  { value: 'HOSPITAL', label: 'Hospital' },
  { value: 'SCHOOL', label: 'Escola' },
  { value: 'FOOD_TRUCK', label: 'Food Truck' },
  { value: 'OTHER', label: 'Outro' },
];

export default function NewClientPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ClientForm>({
    resolver: zodResolver(clientSchema),
    defaultValues: { type: 'PJ' },
  });

  const clientType = watch('type');

  const onSubmit = async (data: ClientForm) => {
    setIsLoading(true);
    try {
      // TODO: Connect to real API
      console.log('Creating client:', data);
      toast.success('Cliente criado com sucesso!');
      router.push('/clients');
    } catch (error) {
      toast.error('Erro ao criar cliente');
    } finally {
      setIsLoading(false);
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
          <h1 className="text-2xl font-bold text-foreground">Novo Cliente</h1>
          <p className="text-muted-foreground">Cadastre um novo cliente na sua carteira</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Type selector */}
        <Card>
          <CardContent className="p-4">
            <div className="flex gap-3">
              {[
                { value: 'PJ', icon: Building2, label: 'Pessoa Jurídica' },
                { value: 'PF', icon: User, label: 'Pessoa Física' },
              ].map(({ value, icon: Icon, label }) => (
                <label
                  key={value}
                  className={`flex-1 flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                    clientType === value
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/30'
                  }`}
                >
                  <input
                    type="radio"
                    value={value}
                    {...register('type')}
                    className="sr-only"
                  />
                  <div className={`flex items-center justify-center w-10 h-10 rounded-lg ${
                    clientType === value ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                  }`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-medium text-foreground">{label}</span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Basic info */}
        <Card>
          <CardHeader>
            <CardTitle>Informações Básicas</CardTitle>
            <CardDescription>Dados principais do cliente</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Input
                  label="Nome / Razão Social *"
                  icon={<Building2 className="h-4 w-4" />}
                  error={errors.name?.message}
                  {...register('name')}
                />
              </div>
              <Input
                label="Nome Fantasia"
                icon={<Tag className="h-4 w-4" />}
                {...register('fantasyName')}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {clientType === 'PJ' ? (
                <Input
                  label="CNPJ"
                  placeholder="00.000.000/0000-00"
                  icon={<Hash className="h-4 w-4" />}
                  error={errors.cnpj?.message}
                  {...register('cnpj')}
                />
              ) : (
                <Input
                  label="CPF"
                  placeholder="000.000.000-00"
                  icon={<Hash className="h-4 w-4" />}
                  error={errors.cpf?.message}
                  {...register('cpf')}
                />
              )}
              <Input
                label="Responsável"
                icon={<User className="h-4 w-4" />}
                {...register('responsibleName')}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                label="Telefone"
                placeholder="(00) 00000-0000"
                icon={<Phone className="h-4 w-4" />}
                {...register('phone')}
              />
              <Input
                label="WhatsApp"
                placeholder="(00) 00000-0000"
                icon={<Phone className="h-4 w-4" />}
                {...register('whatsapp')}
              />
              <Input
                label="Email"
                type="email"
                icon={<Mail className="h-4 w-4" />}
                error={errors.email?.message}
                {...register('email')}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Segmento</label>
              <select
                {...register('segment')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Selecione um segmento</option>
                {segments.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Address */}
        <Card>
          <CardHeader>
            <CardTitle>Endereço</CardTitle>
            <CardDescription>Localização do estabelecimento</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-3">
                <Input label="Rua" icon={<MapPin className="h-4 w-4" />} {...register('street')} />
              </div>
              <Input label="Número" {...register('number')} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input label="Complemento" {...register('complement')} />
              <Input label="Bairro" {...register('neighborhood')} />
              <Input label="CEP" {...register('zipCode')} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Cidade" {...register('city')} />
              <Input label="Estado" {...register('state')} />
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card>
          <CardHeader>
            <CardTitle>Observações</CardTitle>
          </CardHeader>
          <CardContent>
            <textarea
              {...register('notes')}
              rows={3}
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              placeholder="Anotações sobre o cliente..."
            />
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" type="button" onClick={() => router.back()}>
            Cancelar
          </Button>
          <Button variant="gradient" type="submit" loading={isLoading}>
            <Save className="h-4 w-4 mr-2" />
            Salvar Cliente
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
