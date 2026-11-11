'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Package, Save, Trash2, Plus, Minus, Loader2, Pencil,
  AlertTriangle, Clock, MapPin, Hash, DollarSign, Calendar, Box,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from 'sonner';
import {
  useInventoryItem,
  useUpdateInventoryItem,
  useDeleteInventoryItem,
} from '@/hooks/use-inventory';
import { inventoryApi } from '@/lib/api-services';
import { formatCurrency, formatDate, cn } from '@/lib/utils';

const UNITS = ['kg', 'g', 'L', 'ml', 'un', 'cx', 'pct'];

export default function InventoryDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { data: item, isLoading, error, refetch } = useInventoryItem(id);
  const updateItem = useUpdateInventoryItem();
  const deleteItem = useDeleteInventoryItem();

  const [editing, setEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMovement, setShowMovement] = useState(false);

  // Form state
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: '',
    unit: 'un',
    currentStock: '',
    minStock: '',
    maxStock: '',
    costPrice: '',
    salePrice: '',
    lotNumber: '',
    expirationDate: '',
    manufacturingDate: '',
    location: '',
  });

  // Movement form
  const [mov, setMov] = useState({ type: 'in' as 'in' | 'out', quantity: '', reason: '' });
  const [movSaving, setMovSaving] = useState(false);

  // ── Enter edit mode ───────────────────────────────────────────────────
  const enterEdit = () => {
    if (!item) return;
    setForm({
      name: item.name || '',
      sku: item.sku || '',
      category: item.category || '',
      unit: item.unit || 'un',
      currentStock: item.currentStock?.toString() ?? '',
      minStock: item.minStock?.toString() ?? '',
      maxStock: item.maxStock?.toString() ?? '',
      costPrice: item.costPrice?.toString() ?? '',
      salePrice: item.salePrice?.toString() ?? '',
      lotNumber: item.lotNumber || '',
      expirationDate: item.expirationDate ? item.expirationDate.split('T')[0] : '',
      manufacturingDate: item.manufacturingDate ? item.manufacturingDate.split('T')[0] : '',
      location: item.location || '',
    });
    setEditing(true);
  };

  const update = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  // ── Save ──────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Nome é obrigatório'); return; }
    await updateItem.mutateAsync({
      id,
      name: form.name.trim(),
      sku: form.sku || undefined,
      category: form.category || undefined,
      unit: form.unit,
      currentStock: form.currentStock ? parseFloat(form.currentStock) : 0,
      minStock: form.minStock ? parseFloat(form.minStock) : undefined,
      maxStock: form.maxStock ? parseFloat(form.maxStock) : undefined,
      costPrice: form.costPrice ? parseFloat(form.costPrice) : undefined,
      salePrice: form.salePrice ? parseFloat(form.salePrice) : undefined,
      lotNumber: form.lotNumber || undefined,
      expirationDate: form.expirationDate || undefined,
      manufacturingDate: form.manufacturingDate || undefined,
      location: form.location || undefined,
    });
    setEditing(false);
    refetch();
  };

  // ── Delete ────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    await deleteItem.mutateAsync(id);
    router.push('/inventory');
  };

  // ── Add movement ──────────────────────────────────────────────────────
  const handleAddMovement = async () => {
    const qty = parseFloat(mov.quantity);
    if (!mov.quantity || isNaN(qty) || qty <= 0) {
      toast.error('Quantidade inválida'); return;
    }
    setMovSaving(true);
    try {
      await inventoryApi.addMovement(id, {
        type: mov.type,
        quantity: qty,
        reason: mov.reason || undefined,
      });
      toast.success('Movimentação registrada!');
      setMov({ type: 'in', quantity: '', reason: '' });
      setShowMovement(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao registrar movimentação');
    } finally {
      setMovSaving(false);
    }
  };

  // ── Status helpers ────────────────────────────────────────────────────
  const isLowStock = item && item.currentStock != null && item.minStock != null && item.currentStock <= item.minStock;
  const isExpiringSoon = item?.expirationDate && new Date(item.expirationDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const isExpired = item?.expirationDate && new Date(item.expirationDate) < new Date();

  // ── Loading / Error / Empty ───────────────────────────────────────────
  if (isLoading) return <DetailSkeleton />;
  if (error && !isLoading) return <ErrorState title="Erro ao carregar item" message={(error as any)?.message} onRetry={() => refetch()} />;
  if (!item) return <ErrorState title="Item não encontrado" message="O item de inventário solicitado não existe." />;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => router.push('/inventory')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground min-w-0 break-words">{item.name}</h1>
              {isLowStock && <Badge variant="destructive"><AlertTriangle className="h-3 w-3 mr-1" />Estoque baixo</Badge>}
              {isExpired && <Badge variant="destructive">Vencido</Badge>}
              {!isExpired && isExpiringSoon && <Badge variant="warning"><Clock className="h-3 w-3 mr-1" />Vencimento próximo</Badge>}
            </div>
            <p className="text-muted-foreground mt-0.5">
              {item.sku && `SKU: ${item.sku} · `}
              {item.category && `${item.category} · `}
              {item.unit && `Unidade: ${item.unit}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {editing ? (
            <>
              <Button variant="gradient" onClick={handleSave} loading={updateItem.isPending} size="sm">
                <Save className="h-4 w-4 mr-1.5" />Salvar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancelar</Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setShowMovement(true)}>
                <Plus className="h-4 w-4 mr-1.5" />Movimentação
              </Button>
              <Button variant="outline" size="sm" onClick={enterEdit}>
                <Pencil className="h-4 w-4 mr-1.5" />Editar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowDeleteConfirm(true)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main card */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{editing ? 'Editar Item' : 'Informações do Produto'}</CardTitle>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              {editing ? (
                /* ── Edit Form ─────────────────────────────────────────── */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 space-y-2">
                    <label className="text-sm font-medium">Nome *</label>
                    <Input value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Nome do produto" />
                  </div>
                  <div className="space-y-2"><label className="text-sm font-medium">SKU</label><Input value={form.sku} onChange={(e) => update('sku', e.target.value)} placeholder="Código" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Categoria</label><Input value={form.category} onChange={(e) => update('category', e.target.value)} placeholder="Ex: Insumos" /></div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Unidade</label>
                    <select className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={form.unit} onChange={(e) => update('unit', e.target.value)}>
                      {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2"><label className="text-sm font-medium">Estoque Atual</label><Input type="number" value={form.currentStock} onChange={(e) => update('currentStock', e.target.value)} placeholder="0" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Estoque Mínimo</label><Input type="number" value={form.minStock} onChange={(e) => update('minStock', e.target.value)} placeholder="0" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Estoque Máximo</label><Input type="number" value={form.maxStock} onChange={(e) => update('maxStock', e.target.value)} placeholder="0" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Preço de Custo (R$)</label><Input type="number" step="0.01" value={form.costPrice} onChange={(e) => update('costPrice', e.target.value)} placeholder="0.00" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Preço de Venda (R$)</label><Input type="number" step="0.01" value={form.salePrice} onChange={(e) => update('salePrice', e.target.value)} placeholder="0.00" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Nº Lote</label><Input value={form.lotNumber} onChange={(e) => update('lotNumber', e.target.value)} placeholder="Lote" /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Data de Validade</label><Input type="date" value={form.expirationDate} onChange={(e) => update('expirationDate', e.target.value)} /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Data de Fabricação</label><Input type="date" value={form.manufacturingDate} onChange={(e) => update('manufacturingDate', e.target.value)} /></div>
                  <div className="space-y-2"><label className="text-sm font-medium">Localização</label><Input value={form.location} onChange={(e) => update('location', e.target.value)} placeholder="Ex: Prateleira A3" /></div>
                </div>
              ) : (
                /* ── View Mode ─────────────────────────────────────────── */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <DetailField icon={Hash} label="SKU" value={item.sku} />
                  <DetailField icon={Box} label="Categoria" value={item.category} />
                  <DetailField icon={Box} label="Unidade" value={item.unit} />
                  <DetailField icon={Package} label="Estoque Atual" value={item.currentStock != null ? `${item.currentStock} ${item.unit || ''}` : '—'} highlight={isLowStock} />
                  <DetailField icon={AlertTriangle} label="Estoque Mínimo" value={item.minStock != null ? `${item.minStock} ${item.unit || ''}` : '—'} />
                  <DetailField icon={Package} label="Estoque Máximo" value={item.maxStock != null ? `${item.maxStock} ${item.unit || ''}` : '—'} />
                  <DetailField icon={DollarSign} label="Preço de Custo" value={item.costPrice != null ? formatCurrency(item.costPrice) : '—'} />
                  <DetailField icon={DollarSign} label="Preço de Venda" value={item.salePrice != null ? formatCurrency(item.salePrice) : '—'} />
                  <DetailField icon={Hash} label="Nº Lote" value={item.lotNumber} />
                  <DetailField icon={Calendar} label="Data de Validade" value={item.expirationDate ? formatDate(item.expirationDate) : '—'} highlight={isExpiringSoon} />
                  <DetailField icon={Calendar} label="Data de Fabricação" value={item.manufacturingDate ? formatDate(item.manufacturingDate) : '—'} />
                  <DetailField icon={MapPin} label="Localização" value={item.location} />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Movements */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Histórico de Movimentações</CardTitle>
              <Button variant="outline" size="sm" onClick={() => setShowMovement(true)}>
                <Plus className="h-4 w-4 mr-1.5" />Registrar
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {item.movements?.length > 0 ? (
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="text-left px-4 py-2.5 font-medium">Tipo</th>
                      <th className="text-left px-4 py-2.5 font-medium">Qtd</th>
                      <th className="text-left px-4 py-2.5 font-medium">Motivo</th>
                      <th className="text-left px-4 py-2.5 font-medium">Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.movements.map((m: any) => (
                      <tr key={m.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <Badge variant={m.type === 'in' ? 'success' : 'destructive'} className="text-xs">
                            {m.type === 'in' ? <Plus className="h-3 w-3 mr-1" /> : <Minus className="h-3 w-3 mr-1" />}
                            {m.type === 'in' ? 'Entrada' : 'Saída'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-sm font-medium">{m.quantity}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{m.reason || '—'}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(m.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-6">
                  <EmptyState icon={Package} title="Sem movimentações" description="Registre entradas e saídas de estoque." />
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar — Summary */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Resumo</CardTitle></CardHeader>
            <CardContent className="p-4 space-y-3">
              <SummaryRow label="Status" value={item.status === 'active' ? 'Ativo' : 'Inativo'} />
              <SummaryRow label="Estoque Atual" value={`${item.currentStock ?? 0} ${item.unit || ''}`} highlight={isLowStock} />
              <SummaryRow label="Valor em Estoque" value={item.costPrice != null && item.currentStock != null ? formatCurrency(item.costPrice * item.currentStock) : '—'} />
              <SummaryRow label="Criado em" value={formatDate(item.createdAt)} />
              <SummaryRow label="Atualizado em" value={formatDate(item.updatedAt)} />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Delete confirm */}
      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Excluir item"
        description={`Tem certeza que deseja excluir "${item.name}"? Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        variant="destructive"
        loading={deleteItem.isPending}
        onConfirm={handleDelete}
      />

      {/* Movement dialog */}
      {showMovement && (
        <MovementDialog
          type={mov.type}
          quantity={mov.quantity}
          reason={mov.reason}
          onTypeChange={(v) => setMov((p) => ({ ...p, type: v }))}
          onQuantityChange={(v) => setMov((p) => ({ ...p, quantity: v }))}
          onReasonChange={(v) => setMov((p) => ({ ...p, reason: v }))}
          onCancel={() => setShowMovement(false)}
          onConfirm={handleAddMovement}
          loading={movSaving}
        />
      )}
    </motion.div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function DetailField({ icon: Icon, label, value, highlight }: {
  icon: any; label: string; value?: string | null; highlight?: boolean;
}) {
  return (
    <div className={cn('rounded-lg border border-border p-3', highlight && 'border-destructive/50 bg-destructive/5')}>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
        <Icon className="h-3.5 w-3.5" />{label}
      </div>
      <p className={cn('text-sm font-medium', highlight ? 'text-destructive' : 'text-foreground')}>
        {value || '—'}
      </p>
    </div>
  );
}

function SummaryRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-medium', highlight && 'text-destructive')}>{value}</span>
    </div>
  );
}

function MovementDialog({ type, quantity, reason, onTypeChange, onQuantityChange, onReasonChange, onCancel, onConfirm, loading }: {
  type: 'in' | 'out'; quantity: string; reason: string;
  onTypeChange: (v: 'in' | 'out') => void; onQuantityChange: (v: string) => void;
  onReasonChange: (v: string) => void; onCancel: () => void; onConfirm: () => void; loading: boolean;
}) {
  return (
    <>
      <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm" onClick={onCancel} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-sm rounded-xl border border-border bg-card shadow-xl">
          <div className="p-6 space-y-4">
            <h3 className="text-lg font-semibold text-foreground">Registrar Movimentação</h3>

            <div className="space-y-2">
              <label className="text-sm font-medium">Tipo</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onTypeChange('in')}
                  className={cn('flex-1 flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                    type === 'in' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600' : 'border-border bg-background text-muted-foreground hover:bg-accent')}
                >
                  <Plus className="h-4 w-4" />Entrada
                </button>
                <button
                  type="button"
                  onClick={() => onTypeChange('out')}
                  className={cn('flex-1 flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                    type === 'out' ? 'border-destructive bg-destructive/10 text-destructive' : 'border-border bg-background text-muted-foreground hover:bg-accent')}
                >
                  <Minus className="h-4 w-4" />Saída
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Quantidade</label>
              <Input type="number" placeholder="0" value={quantity} onChange={(e) => onQuantityChange(e.target.value)} min="0" step="0.01" />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Motivo</label>
              <Input placeholder="Ex: Compra, consumo, perda..." value={reason} onChange={(e) => onReasonChange(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
            <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
            <Button variant="gradient" onClick={onConfirm} loading={loading} disabled={!quantity || parseFloat(quantity) <= 0}>
              <Save className="h-4 w-4 mr-1.5" />Registrar
            </Button>
          </div>
        </motion.div>
      </div>
    </>
  );
}

// ── Skeleton ────────────────────────────────────────────────────────────────

function DetailSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton variant="text" className="w-10 h-10 rounded-lg" />
        <div className="space-y-2">
          <Skeleton variant="text" className="w-48 h-6" />
          <Skeleton variant="text" className="w-32 h-4" />
        </div>
      </div>
      <Card><CardContent className="p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-border p-3 space-y-2">
              <Skeleton variant="text" className="w-16 h-3" />
              <Skeleton variant="text" className="w-24 h-5" />
            </div>
          ))}
        </div>
      </CardContent></Card>
    </div>
  );
}
