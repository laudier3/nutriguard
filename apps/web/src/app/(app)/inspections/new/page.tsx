'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, SearchCheck, Building2, ClipboardCheck,
  CalendarDays, MapPin, User, FileText, Save, Play, Loader2, Link,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useCreateInspection } from '@/hooks/use-inspections';
import { useClients } from '@/hooks/use-clients';
import { useChecklists } from '@/hooks/use-checklists';
import { api } from '@/lib/api';
import { clientsApi } from '@/lib/api-services';
import { enqueueOffline } from '@/lib/offline-queue';

export default function NewInspectionPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [checklistId, setChecklistId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [description, setDescription] = useState('');
  const [linkedChecklists, setLinkedChecklists] = useState<any[]>([]);
  const router = useRouter();
  const searchParams = useSearchParams();

  const createInspection = useCreateInspection({ suppressErrorToast: true });
  const { data: clientsData, isLoading: loadingClients } = useClients({ limit: 100 });
  const { data: checklistsData, isLoading: loadingChecklists } = useChecklists({ limit: 50 });

  const clients = clientsData?.data || [];
  const checklists = checklistsData?.data || [];

  // Pré-seleciona o cliente vindo do link "Nova inspeção" do cadastro do
  // cliente (?clientId=...) e o checklist vindo do botão "Usar em inspeção"
  // dos modelos RDC (?checklistId=...) — itens 5 e 1.5 do reteste
  useEffect(() => {
    const clientIdParam = searchParams.get('clientId');
    if (clientIdParam && !clientId) setClientId(clientIdParam);
    const checklistIdParam = searchParams.get('checklistId');
    if (checklistIdParam && !checklistId) setChecklistId(checklistIdParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // When client changes, fetch client details and linked checklists
  useEffect(() => {
    if (!clientId) {
      setLinkedChecklists([]);
      return;
    }

    // Endereço: usa os dados já carregados da listagem (sem request extra)
    // e complementa com o fetch do detalhe quando a listagem não trouxer.
    const applyAddress = (data: any) => {
      const addr = [data.street, data.number, data.neighborhood, data.city, data.state]
        .filter(Boolean).join(', ');
      if (addr) setLocationAddress(addr);
    };

    const fromList = clients.find((c: any) => c.id === clientId);
    if (fromList) applyAddress(fromList);

    api.get(`/clients/${clientId}`)
      .then(({ data }) => {
        if (data) applyAddress(data);
      })
      .catch(() => {});

    // Fetch linked checklists for this client
    clientsApi.getChecklists(clientId)
      .then(({ data }: any) => {
        const linked = Array.isArray(data) ? data : [];
        setLinkedChecklists(linked);
        // Auto-select if only one linked checklist and none selected
        if (linked.length === 1 && !checklistId) {
          setChecklistId(linked[0].checklist?.id || linked[0].checklistId);
          toast.success('Checklist vinculado ao cliente selecionado automaticamente');
        }
      })
      .catch(() => setLinkedChecklists([]));
  }, [clientId]);

  const buildPayload = () => ({
    title,
    clientId: clientId || undefined,
    checklistId: checklistId || undefined,
    scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
    locationAddress: locationAddress || undefined,
    description: description || undefined,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { toast.error('Título da inspeção é obrigatório'); return; }
    if (!clientId) { toast.error('Selecione um cliente'); return; }
    setIsLoading(true);
    try {
      const inspection = await createInspection.mutateAsync(buildPayload());
      toast.success('Inspeção criada com sucesso!');
      router.push(`/inspections/${inspection.id}`);
    } catch (err: any) {
      // Reteste 23/12 (item 6): sem conexão → a inspeção entra na fila do
      // aparelho e sincroniza quando o sinal voltar (aparece na lista).
      const isNetworkError = !err?.response || err?.code === 'ERR_NETWORK' || err?.message?.includes('Network');
      if (isNetworkError) {
        await enqueueOffline('POST', '/api/v1/inspections', buildPayload());
        toast.info('Sem conexão — inspeção salva neste aparelho e será sincronizada automaticamente.', { id: 'offline-inspection' });
        router.push('/inspections');
      } else {
        toast.error(err?.response?.data?.message || 'Erro ao criar inspeção');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartNow = async () => {
    if (!title.trim()) { toast.error('Título da inspeção é obrigatório'); return; }
    if (!clientId) { toast.error('Selecione um cliente'); return; }
    setIsLoading(true);
    try {
      const inspection = await createInspection.mutateAsync({
        ...buildPayload(),
        scheduledAt: new Date().toISOString(),
        status: 'IN_PROGRESS',
      });
      toast.success('Inspeção iniciada!');
      router.push(`/inspections/${inspection.id}/conduct`);
    } catch (err: any) {
      const isNetworkError = !err?.response || err?.code === 'ERR_NETWORK' || err?.message?.includes('Network');
      if (isNetworkError) {
        await enqueueOffline('POST', '/api/v1/inspections', {
          ...buildPayload(),
          scheduledAt: new Date().toISOString(),
          status: 'IN_PROGRESS',
        });
        toast.info('Sem conexão — inspeção salva neste aparelho e será sincronizada automaticamente.', { id: 'offline-inspection' });
        router.push('/inspections');
      } else {
        toast.error(err?.response?.data?.message || 'Erro ao criar inspeção');
      }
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
            <Input
              label="Título da inspeção *"
              placeholder="Ex: Inspeção Sanitária - Restaurante X"
              icon={<SearchCheck className="h-4 w-4" />}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            {/* Client select — real data */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Cliente *</label>
              {loadingClients ? (
                <Skeleton variant="text" className="h-10 w-full" />
              ) : (
                <select
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                >
                  <option value="">Selecione um cliente</option>
                  {clients.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.fantasyName ? ` (${c.fantasyName})` : ''}{c.city ? ` — ${c.city}/${c.state || ''}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Checklist select — vincula checklists linked to client first */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                <ClipboardCheck className="h-3.5 w-3.5 inline mr-1.5" />
                Checklist
              </label>
              {loadingChecklists ? (
                <Skeleton variant="text" className="h-10 w-full" />
              ) : (
                <select
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={checklistId}
                  onChange={(e) => setChecklistId(e.target.value)}
                >
                  <option value="">Selecione um checklist</option>
                  {/* Linked checklists first */}
                  {linkedChecklists.length > 0 && (
                    <optgroup label="── Vinculados ao cliente ──">
                      {linkedChecklists.map((lc: any) => {
                        const cl = lc.checklist || lc;
                        return (
                          <option key={cl.id} value={cl.id}>
                            🔗 {cl.name}{cl.version ? ` (v${cl.version})` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {/* All other checklists */}
                  {checklists
                    .filter((c: any) => !linkedChecklists.some((lc: any) => (lc.checklist?.id || lc.checklistId) === c.id))
                    .map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.version ? ` (v${c.version})` : ''}{c.category ? ` — ${c.category}` : ''}
                      </option>
                    ))}
                </select>
              )}
              {linkedChecklists.length > 0 && (
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <Link className="h-3 w-3" /> {linkedChecklists.length} checklist{linkedChecklists.length > 1 ? 's' : ''} vinculado{linkedChecklists.length > 1 ? 's' : ''} a este cliente
                </p>
              )}
            </div>

            <Input
              label="Data e Hora"
              type="datetime-local"
              icon={<CalendarDays className="h-4 w-4" />}
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />

            <Input
              label="Endereço da Inspeção"
              placeholder="Endereço completo (preenchido automaticamente ao selecionar o cliente)"
              icon={<MapPin className="h-4 w-4" />}
              value={locationAddress}
              onChange={(e) => setLocationAddress(e.target.value)}
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Descrição / Observações</label>
              <textarea
                rows={3}
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                placeholder="Detalhes adicionais sobre a inspeção..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" type="button" onClick={() => router.back()}>Cancelar</Button>
          <Button variant="outline" type="submit" loading={isLoading}>
            <Save className="h-4 w-4 mr-2" /> Agendar
          </Button>
          <Button variant="gradient" type="button" onClick={handleStartNow} loading={isLoading}>
            <Play className="h-4 w-4 mr-2" /> Iniciar Agora
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
