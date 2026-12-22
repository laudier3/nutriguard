'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Building2, Phone, Mail, MapPin, Hash, ListChecks,
  Edit, Trash2, SearchCheck, FileText, FileSignature,
  Plus, Users, CalendarDays, Clock, Download,
  ExternalLink, Paperclip, User, Upload, Image, Video,
  Loader2, X, Play, Eye, ClipboardCheck, Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ClientPortalCard } from '@/components/clients/client-portal-card';
import {
  useClient,
  useClientHistory,
  useClientActionPlans,
  useClientFiles,
  useDeleteClient,
  useDeleteContact,
  useDeleteFile,
  useAddContact,
  useAddFile,
  useClientChecklists,
  useAssignChecklist,
  useRemoveChecklist,
} from '@/hooks/use-clients';
import { useChecklists } from '@/hooks/use-checklists';
import { cn, getInitials, formatCnpj, formatCpf, formatPhone, formatCurrency } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';
import { hasFeature } from '@/lib/access-control';
import { Input } from '@/components/ui/input';
import { uploadApi } from '@/lib/api-services';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useDeleteInspection, useStartInspection } from '@/hooks/use-inspections';

const segmentLabels: Record<string, string> = {
  RESTAURANT: 'Restaurante', BAKERY: 'Padaria', BUTCHERY: 'Açougue',
  SUPERMARKET: 'Supermercado', SNACK_BAR: 'Lanchonete',
  FOOD_INDUSTRY: 'Indústria', CATERING: 'Buffet', HOTEL: 'Hotel',
  HOSPITAL: 'Hospital', SCHOOL: 'Escola', FOOD_TRUCK: 'Food Truck', OTHER: 'Outro',
};

export default function ClientDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const { data: client, isLoading, error, refetch } = useClient(id);
  const { data: history } = useClientHistory(id);
  const { data: actionPlans } = useClientActionPlans(id);
  const { data: files } = useClientFiles(id);
  const deleteClient = useDeleteClient();
  const deleteContact = useDeleteContact(id);
  const deleteFile = useDeleteFile(id);

  const { user } = useAuth();
  const addContact = useAddContact(id);
  const addFile = useAddFile(id);
  const deleteInspection = useDeleteInspection();
  const startInspection = useStartInspection();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Checklists
  const { data: linkedChecklistsData } = useClientChecklists(id);
  const assignChecklist = useAssignChecklist(id);
  const removeChecklist = useRemoveChecklist(id);
  const [checklistSearch, setChecklistSearch] = useState('');
  const [showChecklistPicker, setShowChecklistPicker] = useState(false);
  const { data: availableChecklistsData } = useChecklists({
    search: checklistSearch || undefined,
    status: 'PUBLISHED',
    limit: 50,
  });

  const linkedChecklists = linkedChecklistsData || client?.clientChecklists || [];
  const availableChecklists = (availableChecklistsData?.data || []).filter(
    (cl: any) => !linkedChecklists.some((l: any) => l.checklistId === cl.id || l.checklist?.id === cl.id)
  );

  // Refetch ao montar para garantir dados frescos (inspeções, arquivos)
  useEffect(() => { refetch(); }, []);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [contactToDelete, setContactToDelete] = useState<string | null>(null);
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', role: '', isPrimary: false });
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<{ file: File; preview: string } | null>(null);
  const [inspectionToDelete, setInspectionToDelete] = useState<string | null>(null);

  const inspections = history?.inspections || client?.inspections || [];
  const contracts = client?.contracts || [];
  const clientFiles = files || client?.files || [];
  const contacts = client?.contacts || [];

  // ── URLs de visualização dos arquivos (bucket privado) ──────────────
  // A API autenticada emite URLs assinadas por chave; pré-buscamos todas
  // de uma vez para os thumbnails e links. Declarado ANTES do early return
  // de erro (hooks incondicionais — react-hooks/rules-of-hooks).
  const [fileViewUrls, setFileViewUrls] = useState<Record<string, string | null>>({});
  useEffect(() => {
    if (!clientFiles.length) return;
    let cancelled = false;
    Promise.all(
      clientFiles.map(async (f: any) => {
        const raw = f.url;
        if (!raw || raw.startsWith('http://') || raw.startsWith('https://')) return [raw, raw] as const;
        try {
          const { data } = await api.get('/upload/view-url', { params: { key: raw } });
          return [raw, (data?.url ?? null) as string | null] as const;
        } catch {
          return [raw, null] as const;
        }
      }),
    ).then((pairs) => {
      if (!cancelled) setFileViewUrls(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
  }, [clientFiles]);

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar cliente"
        message={(error as any)?.message || 'Cliente não encontrado.'}
        onRetry={() => refetch()}
      />
    );
  }

  const addressParts = [client?.street, client?.number, client?.complement, client?.neighborhood, client?.city && client?.state ? `${client.city} - ${client.state}` : '', client?.zipCode].filter(Boolean);

  // ── Gerar Relatório com validação de plano ──────────────────────────
  const handleGenerateReport = () => {
    const hasReports = hasFeature(user?.plan?.features, 'reports', user?.role);
    if (!hasReports) {
      toast.error('O módulo de Relatórios requer um plano superior.');
      router.push('/subscriptions/plans');
      return;
    }
    router.push(`/reports/new?clientId=${id}`);
  };

  // ── Adicionar contato ───────────────────────────────────────────────
  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim()) { toast.error('Nome do contato é obrigatório'); return; }
    await addContact.mutateAsync({
      name: contactForm.name.trim(),
      email: contactForm.email.trim() || undefined,
      phone: contactForm.phone.trim() || undefined,
      role: contactForm.role.trim() || undefined,
      isPrimary: contactForm.isPrimary,
    });
    setContactForm({ name: '', email: '', phone: '', role: '', isPrimary: false });
    setShowContactForm(false);
    refetch();
  };

  // ── Upload de arquivo ───────────────────────────────────────────────
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Valida tipo: imagem ou vídeo
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      toast.error('Apenas imagens e vídeos são permitidos.');
      return;
    }

    // Valida tamanho: max 50MB
    if (file.size > 50 * 1024 * 1024) {
      toast.error('O arquivo deve ter no máximo 50MB.');
      return;
    }

    const preview = URL.createObjectURL(file);
    setUploadPreview({ file, preview });
    setShowUpload(true);
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadConfirm = async () => {
    if (!uploadPreview) return;
    setUploading(true);
    try {
      // 1. Faz upload do arquivo para o S3/MinIO
      const folder = uploadPreview.file.type.startsWith('image/') ? 'images' : 'videos';
      const { data: uploadData } = await uploadApi.uploadFile(uploadPreview.file, folder);

      // 2. Registra o arquivo no cliente
      await addFile.mutateAsync({
        name: uploadData.name,
        type: uploadPreview.file.type.startsWith('image/') ? 'image' : 'video',
        url: uploadData.key, // salva a key, não a URL direta
        size: uploadData.size,
        mimeType: uploadData.mimeType,
      });

      toast.success('Arquivo enviado com sucesso!');
      setShowUpload(false);
      setUploadPreview(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar arquivo');
    } finally {
      setUploading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          {isLoading ? (
            <div className="flex items-center gap-4">
              <Skeleton variant="circular" className="w-14 h-14" />
              <div className="space-y-2">
                <Skeleton variant="text" className="w-40 h-6" />
                <Skeleton variant="text" className="w-24 h-4" />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="flex items-center justify-center w-14 h-14 rounded-xl gradient-brand text-white font-bold text-xl">
                {getInitials(client?.name || client?.companyName || '?')}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-foreground min-w-0 break-words">
                    {client?.fantasyName || client?.name || client?.companyName}
                  </h1>
                  <Badge variant={String(client?.status || '').toLowerCase() === 'active' ? 'success' : 'secondary'}>
                    {String(client?.status || '').toLowerCase() === 'active' ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                {client?.fantasyName && (
                  <p className="text-sm text-muted-foreground">{client.name}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {!isLoading && (
          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <Button variant="outline" size="sm" onClick={() => router.push(`/clients/${id}/edit`)}>
              <Edit className="h-4 w-4 mr-2" /> Editar
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" /> Desativar
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Info cards grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
              : [
                  { label: 'Segmento', value: segmentLabels[client?.segment] || client?.segment || '—', icon: Building2 },
                  { label: 'Documento', value: client?.type === 'PJ' ? formatCnpj(client?.cnpj || '') : formatCpf(client?.cpf || ''), icon: Hash },
                  { label: 'Telefone', value: formatPhone(client?.phone || ''), icon: Phone },
                  { label: 'Cliente desde', value: client?.createdAt ? new Date(client.createdAt).toLocaleDateString('pt-BR') : '—', icon: CalendarDays },
                ].map(({ label, value, icon: Icon }) => (
                  <Card key={label}>
                    <CardContent className="p-4 text-center">
                      <Icon className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="text-sm font-semibold text-foreground mt-0.5">{value}</p>
                    </CardContent>
                  </Card>
                ))}
          </div>

          {/* Address */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground" /> Endereço
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton variant="text" className="w-2/3" />
              ) : addressParts.length > 0 ? (
                <p className="text-sm text-muted-foreground">{addressParts.join(', ')}</p>
              ) : (
                <p className="text-sm text-muted-foreground">Endereço não cadastrado</p>
              )}
            </CardContent>
          </Card>

          {/* Tabs: Contacts | Inspections | Files | Checklists */}
          <Tabs defaultValue="contacts" className="w-full">
            <TabsList className="w-full overflow-x-auto justify-start">
              <TabsTrigger value="contacts" className="flex-1 min-w-0">
                <Users className="h-4 w-4 mr-2" />
                Contatos ({contacts.length})
              </TabsTrigger>
              <TabsTrigger value="inspections" className="flex-1">
                <SearchCheck className="h-4 w-4 mr-2" />
                Inspeções ({inspections.length})
              </TabsTrigger>
              <TabsTrigger value="files" className="flex-1">
                <Paperclip className="h-4 w-4 mr-2" />
                Arquivos ({clientFiles.length})
              </TabsTrigger>
              <TabsTrigger value="checklists" className="flex-1">
                <ClipboardCheck className="h-4 w-4 mr-2" />
                Checklists ({linkedChecklists.length})
              </TabsTrigger>
              <TabsTrigger value="tasks" className="flex-1">
                <ListChecks className="h-4 w-4 mr-2" />
                Tarefas ({actionPlans?.length ?? 0})
              </TabsTrigger>
            </TabsList>

            {/* Contacts Tab */}
            <TabsContent value="contacts" className="mt-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardDescription>
                    {contacts.length} contato{contacts.length !== 1 ? 's' : ''} cadastrado{contacts.length !== 1 ? 's' : ''}
                  </CardDescription>
                  <Button variant="ghost" size="sm" onClick={() => setShowContactForm(true)}>
                    <Plus className="h-4 w-4 mr-1" /> Adicionar
                  </Button>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    Array.from({ length: 2 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 py-3">
                        <Skeleton variant="circular" className="w-10 h-10" />
                        <div className="flex-1 space-y-1">
                          <Skeleton variant="text" className="w-1/3" />
                          <Skeleton variant="text" className="w-1/2" />
                        </div>
                      </div>
                    ))
                  ) : contacts.length === 0 ? (
                    <EmptyState
                      icon={Users}
                      title="Nenhum contato"
                      description="Adicione contatos para facilitar a comunicação."
                    />
                  ) : (
                    <div className="space-y-3">
                      {contacts.map((contact: any) => (
                        <div
                          key={contact.id}
                          className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10">
                              <User className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium text-foreground">{contact.name}</p>
                                {contact.isPrimary && (
                                  <Badge variant="info">Principal</Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">{contact.role || 'Sem cargo'}</p>
                            </div>
                          </div>
                          <div className="hidden md:flex items-center gap-4 text-sm text-muted-foreground">
                            {contact.email && <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{contact.email}</span>}
                            {contact.phone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{contact.phone}</span>}
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setContactToDelete(contact.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Inspections Tab */}
            <TabsContent value="inspections" className="mt-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardDescription>
                    {inspections.length} inspeção{inspections.length !== 1 ? 'ões' : ''} realizada{inspections.length !== 1 ? 's' : ''}
                  </CardDescription>
                  <Button variant="ghost" size="sm" onClick={() => router.push(`/inspections/new?clientId=${id}`)}>
                    <Plus className="h-4 w-4 mr-1" /> Nova
                  </Button>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 py-3">
                        <Skeleton variant="circular" className="w-10 h-10" />
                        <div className="flex-1 space-y-1">
                          <Skeleton variant="text" className="w-1/3" />
                          <Skeleton variant="text" className="w-1/2" />
                        </div>
                      </div>
                    ))
                  ) : inspections.length === 0 ? (
                    <EmptyState
                      icon={SearchCheck}
                      title="Nenhuma inspeção"
                      description="Realize a primeira inspeção para este cliente."
                      action={{ label: 'Nova Inspeção', onClick: () => router.push(`/inspections/new?clientId=${id}`) }}
                    />
                  ) : (
                    <div className="space-y-2">
                      {inspections.map((insp: any) => {
                        const isDraft = insp.status === 'DRAFT' || insp.status === 'SCHEDULED';
                        const isInProgress = insp.status === 'IN_PROGRESS';
                        const isCompleted = insp.status === 'COMPLETED';
                        const isCancelled = insp.status === 'CANCELLED';

                        return (
                        <div
                          key={insp.id}
                          className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors group"
                        >
                          {/* Main area: clickable */}
                          <div
                            className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                            onClick={() => router.push(`/inspections/${insp.id}`)}
                          >
                            <div className={cn(
                              'flex items-center justify-center w-10 h-10 rounded-lg flex-shrink-0',
                              isCompleted ? 'bg-success/10' : isCancelled ? 'bg-muted' : 'bg-amber-500/10',
                            )}>
                              <SearchCheck className={cn(
                                'h-5 w-5',
                                isCompleted ? 'text-success' : isCancelled ? 'text-muted-foreground' : 'text-amber-500',
                              )} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{insp.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {insp.completedAt
                                  ? new Date(insp.completedAt).toLocaleDateString('pt-BR')
                                  : insp.scheduledAt
                                    ? `Agendada: ${new Date(insp.scheduledAt).toLocaleDateString('pt-BR')}`
                                    : 'Sem data'}
                              </p>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1 ml-2">
                            {insp.score !== null && insp.score !== undefined && (
                              <span className={cn(
                                'text-sm font-bold mr-2',
                                insp.score >= 80 ? 'text-success' : insp.score >= 60 ? 'text-warning' : 'text-destructive',
                              )}>
                                {Math.round(insp.score)}%
                              </span>
                            )}
                            <Badge variant={
                              isCompleted ? 'success'
                                : isInProgress ? 'warning'
                                : isCancelled ? 'secondary'
                                : 'default'
                            } className="mr-1">
                              {isCompleted ? 'Concluída'
                                : isInProgress ? 'Em andamento'
                                : isCancelled ? 'Cancelada'
                                : 'Pendente'}
                            </Badge>

                            {/* Action buttons — sempre visíveis */}
                            {!isCompleted && !isCancelled && (
                              <div className="flex items-center gap-0.5">
                                {isDraft && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50"
                                    title="Iniciar inspeção"
                                    onClick={(e) => { e.stopPropagation(); startInspection.mutate(insp.id); }}
                                  >
                                    <Play className="h-4 w-4" />
                                  </Button>
                                )}
                                {isInProgress && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10"
                                    title="Continuar inspeção"
                                    onClick={(e) => { e.stopPropagation(); router.push(`/inspections/${insp.id}/conduct`); }}
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-accent"
                                  title="Editar inspeção"
                                  onClick={(e) => { e.stopPropagation(); router.push(`/inspections/${insp.id}`); }}
                                >
                                  <Edit className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                  title="Excluir inspeção"
                                  onClick={(e) => { e.stopPropagation(); setInspectionToDelete(insp.id); }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}

                            {/* Completed/Cancelled: only view + delete */}
                            {(isCompleted || isCancelled) && (
                              <div className="flex items-center gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-accent"
                                  title="Ver inspeção"
                                  onClick={(e) => { e.stopPropagation(); router.push(`/inspections/${insp.id}`); }}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                  title="Excluir inspeção"
                                  onClick={(e) => { e.stopPropagation(); setInspectionToDelete(insp.id); }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      )})}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Files Tab */}
            <TabsContent value="files" className="mt-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardDescription>
                    {clientFiles.length} arquivo{clientFiles.length !== 1 ? 's' : ''}
                  </CardDescription>
                  <Button variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-4 w-4 mr-1" /> Upload
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    Array.from({ length: 2 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 py-3">
                        <Skeleton variant="circular" className="w-10 h-10" />
                        <div className="flex-1 space-y-1">
                          <Skeleton variant="text" className="w-1/3" />
                          <Skeleton variant="text" className="w-1/2" />
                        </div>
                      </div>
                    ))
                  ) : clientFiles.length === 0 ? (
                    <EmptyState
                      icon={Paperclip}
                      title="Nenhum arquivo"
                      description="Faça upload de imagens e vídeos do cliente."
                    />
                  ) : (
                    <div className="space-y-2">
                      {clientFiles.map((file: any) => {
                        const isImage = file.mimeType?.startsWith('image/') || file.type === 'image';
                        const isVideo = file.mimeType?.startsWith('video/') || file.type === 'video';
                        const fileUrl =
                          fileViewUrls[file.url] ??
                          (file.url?.startsWith('http') ? file.url : undefined);
                        return (
                        <div
                          key={file.id}
                          className="flex items-center justify-between p-3 rounded-lg bg-muted/50 group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 overflow-hidden flex-shrink-0">
                              {isImage && fileUrl ? (
                                <img src={fileUrl} alt={file.name} className="w-full h-full object-cover" />
                              ) : isVideo ? (
                                <Video className="h-5 w-5 text-primary" />
                              ) : (
                                <Image className="h-5 w-5 text-primary" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {isImage ? 'Imagem' : isVideo ? 'Vídeo' : 'Arquivo'}
                                {file.size && ` · ${(file.size / 1024).toFixed(1)} KB`}
                                {file.createdAt && ` · ${new Date(file.createdAt).toLocaleDateString('pt-BR')}`}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 touch-always-visible transition-opacity">
                            <a
                              href={fileUrl || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Visualizar"
                              onClick={(e) => { if (!fileUrl) e.preventDefault(); }}
                            >
                              <Button variant="ghost" size="icon" asChild>
                                <span><ExternalLink className="h-4 w-4" /></span>
                              </Button>
                            </a>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => deleteFile.mutate(file.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )})}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Checklists Tab */}
            <TabsContent value="checklists" className="mt-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardDescription>
                    {linkedChecklists.length} checklist{linkedChecklists.length !== 1 ? 's' : ''} vinculado{linkedChecklists.length !== 1 ? 's' : ''}
                  </CardDescription>
                  <Button variant="ghost" size="sm" onClick={() => setShowChecklistPicker(!showChecklistPicker)}>
                    <Plus className="h-4 w-4 mr-1" /> Vincular
                  </Button>
                </CardHeader>
                <CardContent>
                  {/* Checklist picker */}
                  {showChecklistPicker && (
                    <div className="mb-4 p-3 rounded-lg bg-muted/30 space-y-3">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Buscar checklists..."
                          value={checklistSearch}
                          onChange={(e) => setChecklistSearch(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                      {availableChecklists.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-2">
                          {checklistSearch ? 'Nenhum checklist encontrado' : 'Nenhum checklist disponível'}
                        </p>
                      ) : (
                        <div className="max-h-48 overflow-y-auto space-y-1">
                          {availableChecklists.map((cl: any) => (
                            <button
                              key={cl.id}
                              className="w-full flex items-center justify-between p-2 rounded-md hover:bg-muted transition-colors text-left"
                              onClick={() => {
                                assignChecklist.mutate(cl.id);
                                setShowChecklistPicker(false);
                                setChecklistSearch('');
                              }}
                              disabled={assignChecklist.isPending}
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{cl.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {cl.category && `${cl.category} · `}v{cl.version}
                                </p>
                              </div>
                              <Plus className="h-4 w-4 text-muted-foreground flex-shrink-0 ml-2" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Linked checklists list */}
                  {isLoading ? (
                    Array.from({ length: 2 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 py-3">
                        <Skeleton variant="circular" className="w-10 h-10" />
                        <div className="flex-1 space-y-1">
                          <Skeleton variant="text" className="w-1/3" />
                          <Skeleton variant="text" className="w-1/2" />
                        </div>
                      </div>
                    ))
                  ) : linkedChecklists.length === 0 ? (
                    <EmptyState
                      icon={ClipboardCheck}
                      title="Nenhum checklist vinculado"
                      description="Vincule checklists publicados para este cliente."
                    />
                  ) : (
                    <div className="space-y-2">
                      {linkedChecklists.map((link: any) => {
                        const cl = link.checklist || link;
                        return (
                        <div
                          key={link.id || cl.id}
                          className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-emerald-500/10 flex-shrink-0">
                              <ClipboardCheck className="h-5 w-5 text-emerald-500" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{cl.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {cl.category && `${cl.category} · `}v{cl.version}
                                {cl.status && ` · ${cl.status === 'PUBLISHED' ? 'Publicado' : cl.status}`}
                              </p>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive flex-shrink-0"
                            onClick={() => removeChecklist.mutate(cl.id)}
                            loading={removeChecklist.isPending}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      )})}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tarefas de adequação — item 4 dos diferenciais */}
            <TabsContent value="tasks" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ListChecks className="h-4 w-4 text-primary" /> Tarefas de adequação
                  </CardTitle>
                  <CardDescription>
                    Planos de ação gerados a partir das não conformidades deste cliente — com prazo e status.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(!actionPlans || actionPlans.length === 0) ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">
                      Nenhuma tarefa ainda. Conclua uma inspeção com não conformidades e aceite o plano de ação sugerido.
                    </p>
                  ) : (
                    actionPlans.map((task: any) => {
                      const statusMap: Record<string, { label: string; variant: any }> = {
                        PENDING: { label: 'Pendente', variant: 'warning' },
                        IN_PROGRESS: { label: 'Em andamento', variant: 'default' },
                        COMPLETED: { label: 'Concluída', variant: 'success' },
                        OVERDUE: { label: 'Atrasada', variant: 'destructive' },
                      };
                      const st = statusMap[task.status] ?? { label: task.status, variant: 'secondary' };
                      return (
                        <div key={task.id} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground">{task.description}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {task.responsibleName ? `Responsável: ${task.responsibleName} · ` : ''}
                              Prazo: {task.deadline ? new Date(task.deadline).toLocaleDateString('pt-BR') : '—'}
                              {task.inspectionTitle ? ` · ${task.inspectionTitle}` : ''}
                            </p>
                          </div>
                          <Badge variant={st.variant} className="flex-shrink-0">{st.label}</Badge>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Portal do cliente (item 5 dos diferenciais) */}
          {client && (
            <ClientPortalCard clientId={client.id} clientEmail={client.email} />
          )}

          {/* Stats summary */}
          <Card>
            <CardHeader><CardTitle className="text-base">Resumo</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="text" className="h-8" />)
              ) : (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Inspeções</span>
                    <span className="font-medium">{client?._count?.inspections ?? inspections.length}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Contratos</span>
                    <span className="font-medium">{client?._count?.contracts ?? contracts.length}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Checklists</span>
                    <span className="font-medium">{linkedChecklists.length}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Arquivos</span>
                    <span className="font-medium">{client?._count?.files ?? clientFiles.length}</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Quick actions */}
          <Card>
            <CardHeader><CardTitle className="text-base">Ações Rápidas</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start"
                size="sm"
                onClick={() => router.push(`/inspections/new?clientId=${id}`)}
              >
                <SearchCheck className="h-4 w-4 mr-2" /> Nova Inspeção
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm" onClick={handleGenerateReport}>
                <FileText className="h-4 w-4 mr-2" /> Gerar Relatório
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                size="sm"
                onClick={() => router.push(`/contracts/new?clientId=${id}`)}
              >
                <FileSignature className="h-4 w-4 mr-2" /> Novo Contrato
              </Button>
            </CardContent>
          </Card>

          {/* Contracts */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contratos</CardTitle>
            </CardHeader>
            <CardContent>
              {contracts.length === 0 ? (
                <EmptyState
                  icon={FileSignature}
                  title="Nenhum contrato"
                  description="Crie um contrato para este cliente."
                />
              ) : (
                <div className="space-y-3">
                  {contracts.map((contract: any) => (
                    <div
                      key={contract.id}
                      className="p-3 rounded-lg bg-muted/50 cursor-pointer hover:bg-muted transition-colors"
                      onClick={() => router.push(`/contracts/${contract.id}`)}
                    >
                      <p className="text-sm font-medium text-foreground">{contract.title}</p>
                      {contract.value && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {formatCurrency(contract.value)}
                          {contract.recurrence ? `/mês` : ''}
                        </p>
                      )}
                      {(contract.startDate || contract.endDate) && (
                        <p className="text-xs text-muted-foreground">
                          {contract.startDate && new Date(contract.startDate).toLocaleDateString('pt-BR')}
                          {contract.startDate && contract.endDate && ' — '}
                          {contract.endDate && new Date(contract.endDate).toLocaleDateString('pt-BR')}
                        </p>
                      )}
                      {contract.status && (
                        <Badge variant="outline" className="mt-1">
                          {contract.status === 'ACTIVE' ? 'Ativo'
                            : contract.status === 'SIGNED' ? 'Assinado'
                            : contract.status === 'EXPIRED' ? 'Expirado'
                            : contract.status}
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Notes */}
          {client?.notes && (
            <Card>
              <CardHeader><CardTitle className="text-base">Observações</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{client.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Desativar Cliente"
        description="Tem certeza que deseja desativar este cliente? Ele não será exibido nas listagens principais, mas seus dados serão preservados."
        variant="destructive"
        confirmLabel="Desativar"
        onConfirm={() => {
          deleteClient.mutate(id);
          setDeleteDialogOpen(false);
        }}
        loading={deleteClient.isPending}
      />

      {/* Delete Contact Confirmation */}
      <ConfirmDialog
        open={!!contactToDelete}
        onOpenChange={(open) => { if (!open) setContactToDelete(null); }}
        title="Remover Contato"
        description="Tem certeza que deseja remover este contato?"
        variant="destructive"
        confirmLabel="Remover"
        onConfirm={() => {
          if (contactToDelete) {
            deleteContact.mutate(contactToDelete);
            setContactToDelete(null);
          }
        }}
        loading={deleteContact.isPending}
      />

      {/* Delete Inspection Confirmation */}
      <ConfirmDialog
        open={!!inspectionToDelete}
        onOpenChange={(open) => { if (!open) setInspectionToDelete(null); }}
        title="Excluir Inspeção"
        description="Tem certeza que deseja excluir esta inspeção? Esta ação não pode ser desfeita."
        variant="destructive"
        confirmLabel="Excluir"
        onConfirm={() => {
          if (inspectionToDelete) {
            deleteInspection.mutate(inspectionToDelete);
            setInspectionToDelete(null);
          }
        }}
        loading={deleteInspection.isPending}
      />

      {/* Add Contact Modal */}
      {showContactForm && (
        <>
          <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm" onClick={() => setShowContactForm(false)} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-md rounded-xl border border-border bg-card shadow-xl"
            >
              <form onSubmit={handleAddContact}>
                <div className="p-6 space-y-4">
                  <h3 className="text-lg font-semibold text-foreground">Adicionar Contato</h3>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Nome *</label>
                    <Input
                      placeholder="Nome do contato"
                      value={contactForm.name}
                      onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Email</label>
                      <Input
                        type="email"
                        placeholder="email@exemplo.com"
                        value={contactForm.email}
                        onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Telefone</label>
                      <Input
                        placeholder="(00) 00000-0000"
                        value={contactForm.phone}
                        onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Cargo</label>
                    <Input
                      placeholder="Ex: Gerente, Sócio..."
                      value={contactForm.role}
                      onChange={(e) => setContactForm((p) => ({ ...p, role: e.target.value }))}
                    />
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contactForm.isPrimary}
                      onChange={(e) => setContactForm((p) => ({ ...p, isPrimary: e.target.checked }))}
                      className="rounded border-input text-primary focus:ring-primary h-4 w-4"
                    />
                    <span className="text-sm text-foreground">Contato principal</span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
                  <Button variant="ghost" type="button" onClick={() => setShowContactForm(false)}>
                    Cancelar
                  </Button>
                  <Button variant="gradient" type="submit" loading={addContact.isPending}>
                    <Plus className="h-4 w-4 mr-1.5" /> Adicionar
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        </>
      )}

      {/* Upload Preview Modal */}
      {showUpload && uploadPreview && (
        <>
          <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm" onClick={() => { if (!uploading) { setShowUpload(false); setUploadPreview(null); } }} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-lg rounded-xl border border-border bg-card shadow-xl overflow-hidden"
            >
              <div className="p-4 border-b border-border flex items-center justify-between">
                <h3 className="font-semibold text-foreground">Preview do Upload</h3>
                <button
                  onClick={() => { if (!uploading) { setShowUpload(false); setUploadPreview(null); } }}
                  className="p-1 rounded-lg hover:bg-muted transition-colors"
                  disabled={uploading}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Preview */}
              <div className="p-4">
                {uploadPreview.file.type.startsWith('image/') ? (
                  <img
                    src={uploadPreview.preview}
                    alt="Preview"
                    className="w-full max-h-64 object-contain rounded-lg bg-muted/30"
                  />
                ) : (
                  <video
                    src={uploadPreview.preview}
                    controls
                    className="w-full max-h-64 rounded-lg bg-black"
                  />
                )}
                <div className="mt-3 space-y-1">
                  <p className="text-sm font-medium text-foreground truncate">{uploadPreview.file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {uploadPreview.file.type.startsWith('image/') ? 'Imagem' : 'Vídeo'}
                    {' · '}{(uploadPreview.file.size / 1024).toFixed(1)} KB
                    {' · '}{uploadPreview.file.type}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
                <Button
                  variant="ghost"
                  onClick={() => { setShowUpload(false); setUploadPreview(null); }}
                  disabled={uploading}
                >
                  Cancelar
                </Button>
                <Button variant="gradient" onClick={handleUploadConfirm} loading={uploading}>
                  <Upload className="h-4 w-4 mr-1.5" /> Enviar Arquivo
                </Button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </motion.div>
  );
}
