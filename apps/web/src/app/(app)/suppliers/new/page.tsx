'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Truck, Plus, Loader2, Search,
  Building2, MapPin, Mail, Phone, User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { useCreateSupplier } from '@/hooks/use-suppliers';
import { suppliersApi } from '@/lib/api-services';
import { formatCnpjInput } from '@/lib/utils';

export default function NewSupplierPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    cnpj: '',
    contactName: '',
    email: '',
    phone: '',
    category: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
    zipCode: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const lastLookupRef = useRef<string>('');
  const createSupplier = useCreateSupplier();

  const update = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  // ── CNPJ mask ────────────────────────────────────────────────────────
  const handleCnpjChange = (rawValue: string) => {
    const masked = formatCnpjInput(rawValue);
    update('cnpj', masked);
  };

  // ── Auto-lookup CNPJ when 14 digits ──────────────────────────────────
  useEffect(() => {
    const raw = form.cnpj.replace(/\D/g, '');
    if (raw.length !== 14) return;
    if (raw === lastLookupRef.current) return; // already looked up

    lastLookupRef.current = raw;
    setLookingUp(true);

    suppliersApi
      .cnpjLookup(raw)
      .then(({ data }) => {
        toast.success(`CNPJ encontrado: ${data.name}`);
        setForm((prev) => ({
          ...prev,
          name: data.name || prev.name,
          contactName: prev.contactName, // mantém entrada manual
          email: data.email || prev.email,
          phone: data.phone || prev.phone,
          street: data.street || prev.street,
          number: data.number || prev.number,
          complement: data.complement || prev.complement,
          neighborhood: data.neighborhood || prev.neighborhood,
          city: data.city || prev.city,
          state: data.state || prev.state,
          zipCode: data.zipCode || prev.zipCode,
          category: prev.category || (data.cnae ? data.cnae.split(',')[0] : ''),
        }));
      })
      .catch((err) => {
        const msg = err?.response?.data?.message || 'CNPJ não encontrado';
        toast.error(msg);
        lastLookupRef.current = ''; // allow retry
      })
      .finally(() => setLookingUp(false));
  }, [form.cnpj]);

  // ── Submit ───────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Nome da empresa é obrigatório'); return; }
    setSubmitting(true);
    try {
      await createSupplier.mutateAsync({
        name: form.name.trim(),
        cnpj: form.cnpj.replace(/\D/g, '') || undefined,
        contactName: form.contactName.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        category: form.category.trim() || undefined,
        street: form.street.trim() || undefined,
        number: form.number.trim() || undefined,
        complement: form.complement.trim() || undefined,
        neighborhood: form.neighborhood.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        zipCode: form.zipCode.trim() || undefined,
      });
      router.push('/suppliers');
    } catch {
      // Toast handled by useCreateSupplier
    } finally { setSubmitting(false); }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">Novo Fornecedor</h1>
          <p className="text-muted-foreground mt-1">Cadastrar fornecedor</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardContent className="p-4 md:p-6 space-y-6">
            {/* ── CNPJ + busca automática ────────────────────────────── */}
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                CNPJ
                <span className="text-xs text-muted-foreground font-normal">
                  (digite para buscar automaticamente)
                </span>
              </label>
              <div className="relative">
                <Input
                  placeholder="00.000.000/0000-00"
                  value={form.cnpj}
                  onChange={(e) => handleCnpjChange(e.target.value)}
                  maxLength={18}
                  className="pr-10"
                />
                {lookingUp && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
            </div>

            {/* ── Dados da empresa ───────────────────────────────────── */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Building2 className="h-4 w-4" /> Dados da Empresa
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-2">
                  <label className="text-sm font-medium">Nome da Empresa *</label>
                  <Input
                    placeholder="Razão social"
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Categoria</label>
                  <Input
                    placeholder="Ex: Carnes, Laticínios"
                    value={form.category}
                    onChange={(e) => update('category', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Contato</label>
                  <Input
                    placeholder="Nome do contato"
                    value={form.contactName}
                    onChange={(e) => update('contactName', e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* ── Contato ────────────────────────────────────────────── */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Phone className="h-4 w-4" /> Contato
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Email</label>
                  <Input
                    type="email"
                    placeholder="email@fornecedor.com"
                    value={form.email}
                    onChange={(e) => update('email', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Telefone</label>
                  <Input
                    placeholder="(00) 0000-0000"
                    value={form.phone}
                    onChange={(e) => update('phone', e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* ── Endereço ───────────────────────────────────────────── */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> Endereço
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">CEP</label>
                  <Input
                    placeholder="00000-000"
                    value={form.zipCode}
                    onChange={(e) => update('zipCode', e.target.value)}
                    maxLength={9}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Estado</label>
                  <Input
                    placeholder="SP"
                    value={form.state}
                    onChange={(e) => update('state', e.target.value.toUpperCase())}
                    maxLength={2}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Cidade</label>
                  <Input
                    placeholder="São Paulo"
                    value={form.city}
                    onChange={(e) => update('city', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Bairro</label>
                  <Input
                    placeholder="Centro"
                    value={form.neighborhood}
                    onChange={(e) => update('neighborhood', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <label className="text-sm font-medium">Logradouro</label>
                  <Input
                    placeholder="Rua / Avenida"
                    value={form.street}
                    onChange={(e) => update('street', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Número</label>
                  <Input
                    placeholder="123"
                    value={form.number}
                    onChange={(e) => update('number', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Complemento</label>
                  <Input
                    placeholder="Sala / Andar"
                    value={form.complement}
                    onChange={(e) => update('complement', e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* ── Actions ────────────────────────────────────────────── */}
            <div className="flex items-center gap-2 pt-2 border-t border-border">
              <Button
                variant="gradient"
                type="submit"
                disabled={submitting || !form.name.trim()}
                loading={submitting}
              >
                <Plus className="h-4 w-4 mr-2" />
                Cadastrar Fornecedor
              </Button>
              <Button variant="ghost" type="button" onClick={() => router.back()}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </motion.div>
  );
}
