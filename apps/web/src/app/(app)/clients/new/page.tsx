'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import {
  ArrowLeft, User, Building2, Phone, Mail, MapPin,
  Hash, Tag, FileText, Save, Search, Plus, Trash2, Star, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { useCreateClient } from '@/hooks/use-clients';
import { validateCnpj, validateCpf, formatCnpjInput, formatCpfInput } from '@/lib/utils';
import { api } from '@/lib/api';
import { enqueueOfflineClient, type ContactPayload } from '@/lib/offline-queue';

interface ContactEntry {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  isPrimary: boolean;
}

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
}).refine(
  (data) => {
    if (data.type === 'PJ' && data.cnpj && data.cnpj.replace(/\D/g, '').length > 0) {
      return validateCnpj(data.cnpj);
    }
    return true;
  },
  { message: 'CNPJ inválido', path: ['cnpj'] },
).refine(
  (data) => {
    if (data.type === 'PF' && data.cpf && data.cpf.replace(/\D/g, '').length > 0) {
      return validateCpf(data.cpf);
    }
    return true;
  },
  { message: 'CPF inválido', path: ['cpf'] },
);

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
  const [loadingCep, setLoadingCep] = useState(false);
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [newContact, setNewContact] = useState<Omit<ContactEntry, 'id'>>({
    name: '', role: '', email: '', phone: '', isPrimary: false,
  });
  const router = useRouter();
  const createClient = useCreateClient({ suppressErrorToast: true });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ClientForm>({
    resolver: zodResolver(clientSchema),
    defaultValues: { type: 'PJ' },
  });

  const clientType = watch('type');
  const zipCodeValue = watch('zipCode');
  const zipCodeRegister = register('zipCode');
  const cnpjRegister = register('cnpj');
  const cpfRegister = register('cpf');
  const lastFetchedCep = useRef('');

  // CEP mask: formats as user types (00000-000)
  const formatCep = (value: string) => {
    const raw = value.replace(/\D/g, '').slice(0, 8);
    if (raw.length > 5) return raw.slice(0, 5) + '-' + raw.slice(5);
    return raw;
  };

  // CEP autocomplete via ViaCEP
  const fetchCep = useCallback(async (cep: string) => {
    const cleaned = cep.replace(/\D/g, '');
    if (cleaned.length !== 8) return;
    if (cleaned === lastFetchedCep.current) return;
    lastFetchedCep.current = cleaned;

    setLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cleaned}/json/`);
      const data = await res.json();

      if (data.erro) {
        toast.error('CEP não encontrado');
        return;
      }

      setValue('street', data.logradouro || '', { shouldValidate: false });
      setValue('neighborhood', data.bairro || '', { shouldValidate: false });
      setValue('city', data.localidade || '', { shouldValidate: false });
      setValue('state', data.uf || '', { shouldValidate: false });
      setValue('complement', data.complemento || '', { shouldValidate: false });

      toast.success('Endereço preenchido automaticamente');
    } catch {
      toast.error('Erro ao buscar CEP');
    } finally {
      setLoadingCep(false);
    }
  }, [setValue]);

  // Auto-fetch CEP when 8 digits are reached
  useEffect(() => {
    const cleaned = (zipCodeValue || '').replace(/\D/g, '');
    if (cleaned.length === 8) {
      fetchCep(cleaned);
    }
  }, [zipCodeValue, fetchCep]);

  // ── Contact management ──────────────────────────────────────────────
  const addContact = () => {
    if (!newContact.name.trim()) { toast.error('Nome do contato é obrigatório'); return; }
    setContacts((prev) => [
      ...prev,
      { ...newContact, id: crypto.randomUUID(), name: newContact.name.trim(), phone: newContact.phone.replace(/\D/g, '') },
    ]);
    setNewContact({ name: '', role: '', email: '', phone: '', isPrimary: false });
  };

  const removeContact = (id: string) => setContacts((prev) => prev.filter((c) => c.id !== id));

  const handleContactKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); addContact(); }
  };

  const onSubmit = async (data: ClientForm) => {
    setIsLoading(true);
    try {
      const payload = {
        ...data,
        email: data.email || undefined,
        zipCode: data.zipCode?.replace(/\D/g, ''),
        cnpj: data.cnpj?.replace(/\D/g, ''),
        cpf: data.cpf?.replace(/\D/g, ''),
        phone: data.phone?.replace(/\D/g, ''),
        whatsapp: data.whatsapp?.replace(/\D/g, ''),
      };

      const client = await createClient.mutateAsync(payload);

      // Create contacts for the new client
      if (contacts.length > 0) {
        await Promise.all(
          contacts.map((c) =>
            api.post(`/clients/${client.id}/contacts`, {
              name: c.name,
              role: c.role || undefined,
              email: c.email || undefined,
              phone: c.phone || undefined,
              isPrimary: c.isPrimary,
            }).catch(() => null), // Silently skip failed contacts
          ),
        );
      }

      router.push('/clients');
    } catch (err: any) {
      const isNetworkError = !err?.response || err?.code === 'ERR_NETWORK' || err?.message?.includes('Network');
      if (isNetworkError) {
        // Item 2 dos diferenciais: sem conexão → cliente entra na fila do
        // aparelho (com os contatos) e o OfflineSync reenvia quando o sinal
        // voltar. O cliente só aparece na lista depois da sincronização.
        const payload = {
          ...data,
          email: data.email || undefined,
          zipCode: data.zipCode?.replace(/\D/g, ''),
          cnpj: data.cnpj?.replace(/\D/g, ''),
          cpf: data.cpf?.replace(/\D/g, ''),
          phone: data.phone?.replace(/\D/g, ''),
          whatsapp: data.whatsapp?.replace(/\D/g, ''),
        };
        const contactPayloads: ContactPayload[] = contacts
          .filter((c) => c.name.trim())
          .map((c) => ({
            name: c.name,
            role: c.role || undefined,
            email: c.email || undefined,
            phone: c.phone || undefined,
            isPrimary: c.isPrimary,
          }));
        await enqueueOfflineClient(payload, contactPayloads);
        toast.info('Sem conexão — cliente salvo neste aparelho e será sincronizado automaticamente.', { id: 'offline-client' });
        router.push('/clients');
      } else {
        toast.error(err?.response?.data?.message || 'Erro ao criar cliente');
      }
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
                  name={cnpjRegister.name}
                  ref={cnpjRegister.ref}
                  onChange={(e) => {
                    e.target.value = formatCnpjInput(e.target.value);
                    cnpjRegister.onChange(e);
                  }}
                  onBlur={cnpjRegister.onBlur}
                  icon={<Hash className="h-4 w-4" />}
                  error={errors.cnpj?.message}
                />
              ) : (
                <Input
                  label="CPF"
                  placeholder="000.000.000-00"
                  name={cpfRegister.name}
                  ref={cpfRegister.ref}
                  onChange={(e) => {
                    e.target.value = formatCpfInput(e.target.value);
                    cpfRegister.onChange(e);
                  }}
                  onBlur={cpfRegister.onBlur}
                  icon={<Hash className="h-4 w-4" />}
                  error={errors.cpf?.message}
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
              <Input
                label="CEP"
                placeholder="00000-000"
                name={zipCodeRegister.name}
                ref={zipCodeRegister.ref}
                onChange={(e) => {
                  e.target.value = formatCep(e.target.value);
                  zipCodeRegister.onChange(e);
                }}
                onBlur={(e) => {
                  zipCodeRegister.onBlur(e);
                  fetchCep(e.target.value);
                }}
                icon={loadingCep ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /> : <Search className="h-4 w-4" />}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Cidade" {...register('city')} />
              <Input label="Estado" {...register('state')} />
            </div>
          </CardContent>
        </Card>

        {/* Contacts */}
        <Card>
          <CardHeader>
            <CardTitle>Contatos</CardTitle>
            <CardDescription>Adicione contatos para facilitar a comunicação</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Inline contact form */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
              <div className="md:col-span-2">
                <Input
                  placeholder="Nome do contato *"
                  icon={<User className="h-4 w-4" />}
                  value={newContact.name}
                  onChange={(e) => setNewContact((p) => ({ ...p, name: e.target.value }))}
                  onKeyDown={handleContactKeyDown}
                />
              </div>
              <Input
                placeholder="Cargo"
                icon={<Tag className="h-4 w-4" />}
                value={newContact.role}
                onChange={(e) => setNewContact((p) => ({ ...p, role: e.target.value }))}
                onKeyDown={handleContactKeyDown}
              />
              <Input
                placeholder="Telefone"
                icon={<Phone className="h-4 w-4" />}
                value={newContact.phone}
                onChange={(e) => setNewContact((p) => ({ ...p, phone: e.target.value }))}
                onKeyDown={handleContactKeyDown}
              />
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="flex-shrink-0"
                  onClick={addContact}
                  title="Adicionar contato"
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={`flex-shrink-0 ${newContact.isPrimary ? 'text-yellow-500' : 'text-muted-foreground'}`}
                  onClick={() => setNewContact((p) => ({ ...p, isPrimary: !p.isPrimary }))}
                  title="Contato principal"
                >
                  <Star className={`h-4 w-4 ${newContact.isPrimary ? 'fill-yellow-500' : ''}`} />
                </Button>
              </div>
            </div>

            {/* Contact list */}
            {contacts.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground font-medium">
                  {contacts.length} contato{contacts.length > 1 ? 's' : ''} adicionado{contacts.length > 1 ? 's' : ''}
                </p>
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border border-border"
                  >
                    {c.isPrimary && <Star className="h-4 w-4 text-yellow-500 fill-yellow-500 flex-shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {c.name}{c.role ? ` — ${c.role}` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[c.email, c.phone].filter(Boolean).join(' • ') || 'Sem dados de contato'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive flex-shrink-0"
                      onClick={() => removeContact(c.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {contacts.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-2">
                Nenhum contato adicionado. Preencha os campos acima e clique no <Plus className="h-3 w-3 inline" /> para adicionar.
              </p>
            )}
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
