'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Save, Building2, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useClient, useUpdateClient, useDeleteClient } from '@/hooks/use-clients';
import { validateCnpj, validateCpf, formatCnpjInput, formatCpfInput } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

const SEGMENTS = [
  'RESTAURANT', 'BAKERY', 'BUTCHERY', 'SUPERMARKET', 'SNACK_BAR',
  'FOOD_INDUSTRY', 'CATERING', 'HOTEL', 'HOSPITAL', 'SCHOOL',
  'FOOD_TRUCK', 'OTHER',
];

const segmentLabels: Record<string, string> = {
  RESTAURANT: 'Restaurante', BAKERY: 'Padaria', BUTCHERY: 'Açougue',
  SUPERMARKET: 'Supermercado', SNACK_BAR: 'Lanchonete',
  FOOD_INDUSTRY: 'Indústria', CATERING: 'Buffet', HOTEL: 'Hotel',
  HOSPITAL: 'Hospital', SCHOOL: 'Escola', FOOD_TRUCK: 'Food Truck', OTHER: 'Outro',
};

export default function EditClientPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const { data: client, isLoading, error, refetch } = useClient(id);
  const updateClient = useUpdateClient();
  const deleteClient = useDeleteClient();

  const [form, setForm] = useState<any>({});
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Populate form when client data loads
  useEffect(() => {
    if (client) {
      const c = client.data || client;
      setForm({
        type: c.type || 'PJ',
        name: c.name || '',
        fantasyName: c.fantasyName || '',
        responsibleName: c.responsibleName || '',
        cnpj: c.cnpj || '',
        cpf: c.cpf || '',
        phone: c.phone || '',
        whatsapp: c.whatsapp || '',
        email: c.email || '',
        street: c.street || '',
        number: c.number || '',
        complement: c.complement || '',
        neighborhood: c.neighborhood || '',
        city: c.city || '',
        state: c.state || '',
        zipCode: c.zipCode || '',
        segment: c.segment || '',
        tags: Array.isArray(c.tags) ? c.tags.join(', ') : '',
        notes: c.notes || '',
        status: c.status || 'ACTIVE',
      });
    }
  }, [client]);

  const updateField = (field: string, value: any) => {
    setForm((prev: any) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.name?.trim()) {
      toast.error('O nome do cliente é obrigatório');
      return;
    }

    // Validate CNPJ/CPF
    if (form.type === 'PJ' && form.cnpj?.replace(/\D/g, '')) {
      if (!validateCnpj(form.cnpj)) {
        toast.error('CNPJ inválido');
        return;
      }
    }
    if (form.type === 'PF' && form.cpf?.replace(/\D/g, '')) {
      if (!validateCpf(form.cpf)) {
        toast.error('CPF inválido');
        return;
      }
    }

    updateClient.mutate(
      {
        id,
        type: form.type,
        name: form.name.trim(),
        fantasyName: form.fantasyName?.trim() || undefined,
        responsibleName: form.responsibleName?.trim() || undefined,
        cnpj: form.type === 'PJ' ? form.cnpj?.replace(/\D/g, '') || undefined : undefined,
        cpf: form.type === 'PF' ? form.cpf?.replace(/\D/g, '') || undefined : undefined,
        phone: form.phone?.trim() || undefined,
        whatsapp: form.whatsapp?.trim() || undefined,
        email: form.email?.trim() || undefined,
        street: form.street?.trim() || undefined,
        number: form.number?.trim() || undefined,
        complement: form.complement?.trim() || undefined,
        neighborhood: form.neighborhood?.trim() || undefined,
        city: form.city?.trim() || undefined,
        state: form.state?.trim() || undefined,
        zipCode: form.zipCode?.trim() || undefined,
        segment: form.segment || undefined,
        tags: form.tags ? form.tags.split(',').map((t: string) => t.trim()).filter(Boolean) : undefined,
        notes: form.notes?.trim() || undefined,
        status: form.status,
      },
      {
        onSuccess: () => {
          toast.success('Cliente atualizado!');
          router.push(`/clients/${id}`);
        },
      },
    );
  };

  const handleDelete = () => {
    deleteClient.mutate(id, {
      onSuccess: () => {
        toast.success('Cliente excluído!');
        router.push('/clients');
      },
    });
    setDeleteOpen(false);
  };

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar cliente"
        message={(error as any)?.message}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-2xl space-y-6">
        <Skeleton variant="text" className="h-6 w-32" />
        <Skeleton variant="text" className="h-8 w-64" />
        <Card><CardContent className="p-6 space-y-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} variant="text" className="h-10 w-full" />)}
        </CardContent></Card>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
      <Button variant="ghost" size="sm" onClick={() => router.push(`/clients/${id}`)}>
        <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground">Editar Cliente</h1>
          <p className="text-muted-foreground mt-1">{form.name || 'Carregando...'}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Informações do Cliente</CardTitle>
            <CardDescription>Atualize os dados cadastrais do cliente</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Type toggle */}
            <div className="space-y-2">
              <Label>Tipo de Pessoa</Label>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-all ${
                    form.type === 'PJ' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'
                  }`}
                  onClick={() => updateField('type', 'PJ')}
                >
                  <Building2 className="h-5 w-5" />
                  <span className="text-sm font-medium">Pessoa Jurídica</span>
                </button>
                <button
                  type="button"
                  className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-all ${
                    form.type === 'PF' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'
                  }`}
                  onClick={() => updateField('type', 'PF')}
                >
                  <User className="h-5 w-5" />
                  <span className="text-sm font-medium">Pessoa Física</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" required>Nome / Razão Social</Label>
                <Input id="name" value={form.name} onChange={(e) => updateField('name', e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fantasyName">Nome Fantasia</Label>
                <Input id="fantasyName" value={form.fantasyName} onChange={(e) => updateField('fantasyName', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {form.type === 'PJ' ? (
                <div className="space-y-2">
                  <Label htmlFor="cnpj">CNPJ</Label>
                  <Input id="cnpj" placeholder="00.000.000/0000-00" value={form.cnpj} onChange={(e) => updateField('cnpj', formatCnpjInput(e.target.value))} />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="cpf">CPF</Label>
                  <Input id="cpf" placeholder="000.000.000-00" value={form.cpf} onChange={(e) => updateField('cpf', formatCpfInput(e.target.value))} />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="responsibleName">Responsável</Label>
                <Input id="responsibleName" value={form.responsibleName} onChange={(e) => updateField('responsibleName', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="phone">Telefone</Label>
                <Input id="phone" placeholder="(00) 00000-0000" value={form.phone} onChange={(e) => updateField('phone', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="whatsapp">WhatsApp</Label>
                <Input id="whatsapp" placeholder="(00) 00000-0000" value={form.whatsapp} onChange={(e) => updateField('whatsapp', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" value={form.email} onChange={(e) => updateField('email', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="segment">Segmento</Label>
                <select
                  id="segment"
                  className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={form.segment}
                  onChange={(e) => updateField('segment', e.target.value)}
                >
                  <option value="">Selecionar segmento</option>
                  {SEGMENTS.map((s) => (
                    <option key={s} value={s}>{segmentLabels[s] || s}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <select
                  id="status"
                  className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={form.status}
                  onChange={(e) => updateField('status', e.target.value)}
                >
                  <option value="ACTIVE">Ativo</option>
                  <option value="INACTIVE">Inativo</option>
                  <option value="LEAD">Lead</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tags">Tags (separadas por vírgula)</Label>
              <Input id="tags" placeholder="Ex: VIP, contrato anual, matriz" value={form.tags} onChange={(e) => updateField('tags', e.target.value)} />
            </div>
          </CardContent>
        </Card>

        {/* Address */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Endereço</CardTitle>
            <CardDescription>Localização do estabelecimento</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2 space-y-2">
                <Label htmlFor="street">Logradouro</Label>
                <Input id="street" placeholder="Rua, Avenida..." value={form.street} onChange={(e) => updateField('street', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="number">Número</Label>
                <Input id="number" value={form.number} onChange={(e) => updateField('number', e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="complement">Complemento</Label>
                <Input id="complement" value={form.complement} onChange={(e) => updateField('complement', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="neighborhood">Bairro</Label>
                <Input id="neighborhood" value={form.neighborhood} onChange={(e) => updateField('neighborhood', e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="city">Cidade</Label>
                <Input id="city" value={form.city} onChange={(e) => updateField('city', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">Estado</Label>
                <Input id="state" placeholder="SP" maxLength={2} value={form.state} onChange={(e) => updateField('state', e.target.value.toUpperCase())} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="zipCode">CEP</Label>
                <Input id="zipCode" placeholder="00000-000" value={form.zipCode} onChange={(e) => updateField('zipCode', e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Observações</CardTitle>
          </CardHeader>
          <CardContent>
            <textarea
              className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 min-h-[100px] resize-y"
              placeholder="Anotações sobre o cliente..."
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
            />
          </CardContent>
        </Card>

        <div className="flex justify-between mt-6">
          <Button
            type="button"
            variant="outline"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => setDeleteOpen(true)}
          >
            Excluir Cliente
          </Button>
          <div className="flex gap-3">
            <Button type="button" variant="ghost" onClick={() => router.push(`/clients/${id}`)}>
              Cancelar
            </Button>
            <Button type="submit" variant="gradient" disabled={updateClient.isPending}>
              {updateClient.isPending ? (
                <>Salvando...</>
              ) : (
                <><Save className="h-4 w-4 mr-2" /> Salvar Alterações</>
              )}
            </Button>
          </div>
        </div>
      </form>

      {/* Delete Confirmation */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir cliente</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir permanentemente este cliente? Esta ação não pode ser desfeita.
              Todos os dados, contatos, inspeções e contratos vinculados serão perdidos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancelar</Button>
            <Button variant="destructive" disabled={deleteClient.isPending} onClick={handleDelete}>
              {deleteClient.isPending ? 'Excluindo...' : 'Excluir Permanentemente'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
