'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Truck, Phone, Mail, MapPin, Building2,
  Star, Edit, Trash2, Save, Shield, Calendar,
  FileText, Award, User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { cn, formatDate, formatCnpj } from '@/lib/utils';
import { useSupplier, useUpdateSupplier, useDeleteSupplier } from '@/hooks/use-suppliers';
import { toast } from 'sonner';

export default function SupplierDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { data: supplier, isLoading, error, refetch } = useSupplier(id);
  const updateSupplier = useUpdateSupplier();
  const deleteSupplier = useDeleteSupplier();

  const [editing, setEditing] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [form, setForm] = useState({
    name: '', cnpj: '', contactName: '', email: '', phone: '',
    category: '', street: '', number: '', complement: '',
    neighborhood: '', city: '', state: '', zipCode: '',
  });

  const enterEdit = () => {
    if (!supplier) return;
    setForm({
      name: supplier.name || '',
      cnpj: supplier.cnpj || '',
      contactName: supplier.contactName || '',
      email: supplier.email || '',
      phone: supplier.phone || '',
      category: supplier.category || '',
      street: supplier.street || '',
      number: supplier.number || '',
      complement: supplier.complement || '',
      neighborhood: supplier.neighborhood || '',
      city: supplier.city || '',
      state: supplier.state || '',
      zipCode: supplier.zipCode || '',
    });
    setEditing(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Nome é obrigatório'); return; }
    await updateSupplier.mutateAsync({
      id,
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
    setEditing(false);
  };

  const handleDelete = async () => {
    await deleteSupplier.mutateAsync(id);
    router.push('/suppliers');
  };

  // ── Loading / Error ──────────────────────────────────────────────────
  if (isLoading) return <DetailSkeleton />;
  if (error && !isLoading) return <ErrorState title="Erro ao carregar fornecedor" message={(error as any)?.message} onRetry={() => refetch()} />;
  if (!supplier) return <ErrorState title="Fornecedor não encontrado" />;

  const certs = supplier.certificates || [];
  const evals = supplier.evaluations || [];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground min-w-0 break-words">{supplier.name}</h1>
              <Badge variant={supplier.status === 'ACTIVE' ? 'success' : 'secondary'}>
                {supplier.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-sm text-muted-foreground">
              {supplier.cnpj && <span>{formatCnpj(supplier.cnpj)}</span>}
              {supplier.category && <span className="flex items-center gap-1"><Truck className="h-3.5 w-3.5" /> {supplier.category}</span>}
              {supplier.rating > 0 && <span className="flex items-center gap-1 text-amber-500"><Star className="h-3.5 w-3.5 fill-current" /> {supplier.rating}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {editing ? (
            <>
              <Button variant="gradient" size="sm" onClick={handleSave} loading={updateSupplier.isPending}>
                <Save className="h-4 w-4 mr-1.5" /> Salvar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancelar</Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={enterEdit}>
              <Edit className="h-4 w-4 mr-1.5" /> Editar
            </Button>
          )}
          <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => setShowDelete(true)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Content */}
      {editing ? (
        <Card>
          <CardHeader><CardTitle>Editar Fornecedor</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-2">
                <label className="text-sm font-medium text-foreground">Nome da Empresa *</label>
                <Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">CNPJ</label>
                <Input value={form.cnpj} onChange={(e) => setForm(p => ({ ...p, cnpj: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Categoria</label>
                <Input value={form.category} onChange={(e) => setForm(p => ({ ...p, category: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Contato</label>
                <Input value={form.contactName} onChange={(e) => setForm(p => ({ ...p, contactName: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Email</label>
                <Input type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Telefone</label>
                <Input value={form.phone} onChange={(e) => setForm(p => ({ ...p, phone: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Logradouro</label>
                <Input value={form.street} onChange={(e) => setForm(p => ({ ...p, street: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Número</label>
                <Input value={form.number} onChange={(e) => setForm(p => ({ ...p, number: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Complemento</label>
                <Input value={form.complement} onChange={(e) => setForm(p => ({ ...p, complement: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Bairro</label>
                <Input value={form.neighborhood} onChange={(e) => setForm(p => ({ ...p, neighborhood: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Cidade</label>
                <Input value={form.city} onChange={(e) => setForm(p => ({ ...p, city: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Estado</label>
                <Input value={form.state} onChange={(e) => setForm(p => ({ ...p, state: e.target.value.toUpperCase() }))} maxLength={2} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">CEP</label>
                <Input value={form.zipCode} onChange={(e) => setForm(p => ({ ...p, zipCode: e.target.value }))} />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Contact & Address */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Contato</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {[
                  { label: 'Contato', value: supplier.contactName, icon: User },
                  { label: 'Email', value: supplier.email, icon: Mail },
                  { label: 'Telefone', value: supplier.phone, icon: Phone },
                ].map(({ label, value, icon: Icon }) => (
                  <div key={label} className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="text-sm font-medium text-foreground">{value || '—'}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Endereço</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {[
                  { label: 'Logradouro', value: [supplier.street, supplier.number].filter(Boolean).join(', ') },
                  { label: 'Bairro', value: supplier.neighborhood },
                  { label: 'Cidade/Estado', value: [supplier.city, supplier.state].filter(Boolean).join(' / ') },
                  { label: 'CEP', value: supplier.zipCode },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center gap-3">
                    <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="text-sm font-medium text-foreground">{value || '—'}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Certificates */}
          {certs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Certificados</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {certs.map((cert: any) => (
                  <div key={cert.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                    <div className="flex items-center gap-3">
                      <Award className="h-4 w-4 text-primary" />
                      <div>
                        <p className="text-sm font-medium text-foreground">{cert.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Emissor: {cert.issuer || '—'}
                          {cert.expiresAt && ` · Válido até ${formatDate(cert.expiresAt)}`}
                        </p>
                      </div>
                    </div>
                    <Badge variant={cert.status === 'VALID' ? 'success' : 'warning'}>
                      {cert.status === 'VALID' ? 'Válido' : 'Vencido'}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Evaluations */}
          {evals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Star className="h-5 w-5" /> Avaliações Recentes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {evals.map((ev: any) => (
                  <div key={ev.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className={cn('h-4 w-4', i < ev.score ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/30')} />
                        ))}
                      </div>
                      <span className="text-sm text-foreground">{ev.notes || 'Sem observações'}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(ev.createdAt)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Delete confirmation */}
      <ConfirmDialog
        open={showDelete}
        onOpenChange={setShowDelete}
        title="Excluir Fornecedor"
        description={`Tem certeza que deseja excluir "${supplier.name}"? Esta ação não pode ser desfeita.`}
        variant="destructive"
        confirmLabel="Excluir"
        onConfirm={handleDelete}
        loading={deleteSupplier.isPending}
      />
    </motion.div>
  );
}

function DetailSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Skeleton variant="text" className="w-10 h-10 rounded-lg" />
        <div className="space-y-2">
          <Skeleton variant="text" className="w-64 h-7" />
          <Skeleton variant="text" className="w-48 h-4" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card><CardContent className="p-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} variant="text" className="h-10" />
          ))}
        </CardContent></Card>
        <Card><CardContent className="p-6 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} variant="text" className="h-10" />
          ))}
        </CardContent></Card>
      </div>
    </div>
  );
}
