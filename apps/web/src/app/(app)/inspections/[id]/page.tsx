'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Play, Edit, Trash2, Clock,
  MapPin, Building2, User, AlertTriangle,
  CalendarDays, Save, Eye, FileText, Bot,
  History, CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ActionPlanSuggestions } from '@/components/inspections/action-plan-suggestions';
import { ErrorState } from '@/components/ui/error-state';
import { cn, formatDate } from '@/lib/utils';
import { useInspection, useUpdateInspection, useDeleteInspection, useStartInspection } from '@/hooks/use-inspections';
import { useChecklists } from '@/hooks/use-checklists';
import { toast } from 'sonner';

const statusLabels: Record<string, string> = {
  DRAFT: 'Rascunho', SCHEDULED: 'Agendada', IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluída', CANCELLED: 'Cancelada',
};

const statusVariants: Record<string, 'default' | 'success' | 'warning' | 'secondary'> = {
  DRAFT: 'default', SCHEDULED: 'default', IN_PROGRESS: 'warning',
  COMPLETED: 'success', CANCELLED: 'secondary',
};

const severityStyles: Record<string, { color: string; bg: string; label: string }> = {
  CRITICAL: { color: 'text-red-500', bg: 'bg-red-500/10', label: 'Crítica' },
  HIGH: { color: 'text-amber-500', bg: 'bg-amber-500/10', label: 'Alta' },
  MEDIUM: { color: 'text-blue-500', bg: 'bg-blue-500/10', label: 'Média' },
  LOW: { color: 'text-green-500', bg: 'bg-green-500/10', label: 'Baixa' },
};

export default function InspectionDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { data: insp, isLoading, error, refetch } = useInspection(id);
  const updateInspection = useUpdateInspection();
  const deleteInspection = useDeleteInspection();
  const startInspection = useStartInspection();

  const { data: checklistsData } = useChecklists({ limit: 50, status: 'PUBLISHED' });
  const availableChecklists = checklistsData?.data || [];

  const [editing, setEditing] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [form, setForm] = useState({ title: '', scheduledAt: '', locationAddress: '', generalNotes: '', checklistId: '' });

  const enterEdit = () => {
    if (!insp) return;
    setForm({
      title: insp.title || '',
      scheduledAt: insp.scheduledAt ? insp.scheduledAt.split('T')[0] : '',
      locationAddress: insp.locationAddress || '',
      generalNotes: insp.generalNotes || '',
      checklistId: insp.checklistId || '',
    });
    setEditing(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error('Título é obrigatório'); return; }
    await updateInspection.mutateAsync({
      id,
      title: form.title.trim(),
      scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : undefined,
      locationAddress: form.locationAddress || undefined,
      generalNotes: form.generalNotes || undefined,
      checklistId: form.checklistId || undefined,
    });
    setEditing(false);
    refetch();
  };

  const handleDelete = async () => {
    await deleteInspection.mutateAsync(id);
    router.push('/inspections');
  };

  const handleStart = () => {
    startInspection.mutate(id, {
      onSuccess: () => router.push(`/inspections/${id}/conduct`),
    });
  };

  // ── Loading / Error ──────────────────────────────────────────────────
  if (isLoading) return <DetailSkeleton />;
  if (error && !isLoading) return <ErrorState title="Erro ao carregar inspeção" message={(error as any)?.message} onRetry={() => refetch()} />;
  if (!insp) return <ErrorState title="Inspeção não encontrada" message="A inspeção solicitada não existe." />;

  const isDraft = insp.status === 'DRAFT' || insp.status === 'SCHEDULED';
  const isInProgress = insp.status === 'IN_PROGRESS';
  const isCompleted = insp.status === 'COMPLETED';
  const isCancelled = insp.status === 'CANCELLED';
  const nonConformities = insp.nonConformities || [];
  const actionPlans = insp.actionPlans || [];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground min-w-0 break-words">{insp.title}</h1>
              <Badge variant={statusVariants[insp.status] || 'default'}>{statusLabels[insp.status] || insp.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {insp.client?.name && `${insp.client.name} · `}
              {insp.checklist?.name || 'Checklist não definido'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isDraft && (
            <Button variant="gradient" size="sm" onClick={handleStart} loading={startInspection.isPending}>
              <Play className="h-4 w-4 mr-1.5" /> Iniciar
            </Button>
          )}
          {isInProgress && (
            <Button variant="gradient" size="sm" onClick={() => router.push(`/inspections/${id}/conduct`)}>
              <Eye className="h-4 w-4 mr-1.5" /> Continuar
            </Button>
          )}
          {isCompleted && (
            <Button variant="outline" size="sm" onClick={() => router.push(`/inspections/${id}/report`)}>
              <FileText className="h-4 w-4 mr-1.5" /> Relatório
            </Button>
          )}
          {editing ? (
            <>
              <Button variant="gradient" size="sm" onClick={handleSave} loading={updateInspection.isPending}>
                <Save className="h-4 w-4 mr-1.5" /> Salvar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancelar</Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={enterEdit}>
              <Edit className="h-4 w-4 mr-1.5" /> Editar
            </Button>
          )}
          {!isInProgress && (
            <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => setShowDelete(true)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Score / Info cards */}
      {isCompleted && insp.score != null && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="md:col-span-1">
            <CardContent className="p-6 text-center">
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-primary/10 mb-4">
                <span className={cn('text-4xl font-extrabold',
                  insp.score >= 80 ? 'text-green-500' : insp.score >= 60 ? 'text-amber-500' : 'text-red-500',
                )}>{Math.round(insp.score)}%</span>
              </div>
              <p className="text-sm font-medium text-foreground">Score Final</p>
            </CardContent>
          </Card>
          {[
            { label: 'Início', value: insp.startedAt ? formatDate(insp.startedAt) : '—', icon: Clock },
            { label: 'Concluída', value: insp.completedAt ? formatDate(insp.completedAt) : '—', icon: CalendarDays },
            { label: 'Não Conformidades', value: nonConformities.length, icon: AlertTriangle },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="p-4 text-center">
                <Icon className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
                <p className="text-xl font-bold text-foreground">{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Edit form or View */}
      <Card>
        <CardHeader>
          <CardTitle>{editing ? 'Editar Inspeção' : 'Detalhes'}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 md:p-6">
          {editing ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-2">
                <label className="text-sm font-medium">Título *</label>
                <Input value={form.title} onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Checklist</label>
                <select
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={form.checklistId}
                  onChange={(e) => setForm(p => ({ ...p, checklistId: e.target.value }))}
                >
                  <option value="">Nenhum (sem checklist)</option>
                  {availableChecklists.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.version ? ` (v${c.version})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Data Agendada</label>
                <Input type="date" value={form.scheduledAt} onChange={(e) => setForm(p => ({ ...p, scheduledAt: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Local</label>
                <Input value={form.locationAddress} onChange={(e) => setForm(p => ({ ...p, locationAddress: e.target.value }))} placeholder="Endereço" />
              </div>
              <div className="sm:col-span-2 space-y-2">
                <label className="text-sm font-medium">Observações</label>
                <textarea
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm resize-none min-h-[80px]"
                  value={form.generalNotes}
                  onChange={(e) => setForm(p => ({ ...p, generalNotes: e.target.value }))}
                  placeholder="Notas gerais da inspeção..."
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Cliente', value: insp.client?.name, icon: Building2 },
                { label: 'Inspetor', value: insp.inspector?.name, icon: User },
                { label: 'Agendada', value: insp.scheduledAt ? formatDate(insp.scheduledAt) : '—', icon: CalendarDays },
                { label: 'Local', value: insp.locationAddress, icon: MapPin },
                { label: 'Checklist', value: insp.checklist?.name, icon: FileText },
                { label: 'Iniciada', value: insp.startedAt ? formatDate(insp.startedAt) : '—', icon: Play },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="flex items-center gap-3 p-3 rounded-lg border border-border">
                  <Icon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-sm font-medium text-foreground truncate">{value || '—'}</p>
                  </div>
                </div>
              ))}
              {insp.generalNotes && (
                <div className="sm:col-span-2 p-3 rounded-lg bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Observações</p>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{insp.generalNotes}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Non-conformities */}
      {nonConformities.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500" />Não Conformidades</CardTitle>
                <CardDescription>{nonConformities.length} encontradas</CardDescription>
              </div>
              {/* Item 22: assistente de IA acessível no trial — sugere um
                  plano de ação a partir das não conformidades */}
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  const list = nonConformities
                    .map((nc: any, i: number) => `${i + 1}. ${nc.description}${nc.reference ? ` (${nc.reference})` : ''}`)
                    .join('\n');
                  document.dispatchEvent(
                    new CustomEvent('ng:chat-open', {
                      detail: {
                        prompt: `Preciso montar um plano de ação para corrigir estas não conformidades de uma inspeção sanitária:\n${list}\n\nSugira ações corretivas com responsáveis, prazos e medidas de verificação, considerando as boas práticas da RDC 216/2004.`,
                      },
                    }),
                  );
                }}
              >
                <Bot className="h-3.5 w-3.5 mr-1.5" /> Gerar plano de ação com IA
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {nonConformities.map((nc: any) => (
              <div key={nc.id} className="flex items-start justify-between p-4 rounded-lg bg-muted/30">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className={cn('px-2 py-1 rounded text-xs font-bold flex-shrink-0', severityStyles[nc.severity]?.bg, severityStyles[nc.severity]?.color)}>
                    {severityStyles[nc.severity]?.label || nc.severity}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{nc.description}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                      {nc.category && <span>Categoria: {nc.category}</span>}
                      {nc.deadline && <span>Prazo: {formatDate(nc.deadline)}</span>}
                    </div>
                  </div>
                </div>
                <Badge variant={nc.status === 'COMPLETED' ? 'success' : 'warning'} className="flex-shrink-0">
                  {nc.status === 'COMPLETED' ? 'Resolvida' : 'Pendente'}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Item 4: plano de ação automático sugerido (inspeção concluída) */}
      {insp?.status === 'COMPLETED' && (
        <ActionPlanSuggestions
          inspectionId={insp.id}
          onAccepted={() => refetch()}
        />
      )}

      {/* Item 4: reincidência — NCs de inspeções anteriores do cliente */}
      {insp?.previousNonConformities?.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" /> Não conformidades anteriores deste cliente
            </CardTitle>
            <CardDescription>
              Verifique se os itens abaixo foram corrigidos — itens repetidos nesta inspeção aparecem marcados como reincidentes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {insp.previousNonConformities.map((prev: any) => (
              <div key={prev.inspectionId} className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {prev.inspectionTitle} · {prev.completedAt ? new Date(prev.completedAt).toLocaleDateString('pt-BR') : '—'}
                </p>
                {prev.nonConformities.map((nc: any) => {
                  const recurrent = nonConformities.some(
                    (current: any) =>
                      current.description &&
                      nc.description &&
                      current.description.toLowerCase().includes(nc.description.toLowerCase().slice(0, 40)),
                  );
                  const resolved = nc.actionPlans?.some((ap: any) => ap.status === 'COMPLETED');
                  return (
                    <div key={nc.id} className="flex items-start gap-2 text-sm rounded-lg bg-muted/30 px-3 py-2">
                      {recurrent ? (
                        <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 flex-shrink-0" />
                      ) : resolved ? (
                        <CheckCircle2 className="h-4 w-4 text-success mt-0.5 flex-shrink-0" />
                      ) : (
                        <Clock className="h-4 w-4 text-amber-500 mt-0.5 flex-shrink-0" />
                      )}
                      <span className={cn('flex-1', recurrent ? 'text-destructive font-medium' : 'text-foreground')}>
                        {nc.description}
                      </span>
                      {recurrent && (
                        <Badge variant="destructive" className="flex-shrink-0 text-[10px]">Reincidente</Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Action Plans */}
      {actionPlans.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Planos de Ação</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {actionPlans.map((ap: any) => (
              <div key={ap.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{ap.description}</p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    {ap.responsibleName && <span>Responsável: {ap.responsibleName}</span>}
                    {ap.deadline && <span>Prazo: {formatDate(ap.deadline)}</span>}
                  </div>
                </div>
                <Badge variant={ap.status === 'COMPLETED' ? 'success' : ap.status === 'IN_PROGRESS' ? 'default' : 'warning'}>
                  {ap.status === 'COMPLETED' ? 'Concluído' : ap.status === 'IN_PROGRESS' ? 'Em Andamento' : 'Pendente'}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Delete confirmation */}
      <ConfirmDialog
        open={showDelete}
        onOpenChange={setShowDelete}
        title="Excluir Inspeção"
        description={`Tem certeza que deseja excluir "${insp.title}"? Esta ação não pode ser desfeita.`}
        variant="destructive"
        confirmLabel="Excluir"
        onConfirm={handleDelete}
        loading={deleteInspection.isPending}
      />
    </motion.div>
  );
}

// ── Skeleton ──────────────────────────────────────────────────────────────
function DetailSkeleton() {
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Skeleton variant="text" className="w-10 h-10 rounded-lg" />
        <div className="space-y-2">
          <Skeleton variant="text" className="w-64 h-7" />
          <Skeleton variant="text" className="w-48 h-4" />
        </div>
      </div>
      <Card><CardContent className="p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} variant="text" className="h-16" />
          ))}
        </div>
      </CardContent></Card>
    </div>
  );
}
