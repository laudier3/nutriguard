'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Plus, Trash2, Pencil, KeyRound, ShieldOff, MailPlus, AlertTriangle,
  Utensils, Droplets, Loader2, Scale, CalendarDays,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { patientsApi } from '@/lib/api-services';
import { formatDate } from '@/lib/utils';
import { toast } from 'sonner';

const genderLabels: Record<string, string> = {
  MALE: 'Masculino',
  FEMALE: 'Feminino',
  OTHER: 'Outro',
};

const inputCls =
  'mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50';

// ===================================================================
// Página de detalhe do paciente (nutricionista)
// ===================================================================

const VALID_TABS = ['profile', 'meal-plan', 'water', 'evolution'] as const;

export default function PatientDetailPage() {
  return (
    <Suspense fallback={null}>
      <PatientDetailContent />
    </Suspense>
  );
}

function PatientDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  // Aba endereçável pela URL (?tab=evolution|water|...) — as notificações
  // de progresso do paciente apontam direto para a aba certa.
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<string>(
    tabParam && (VALID_TABS as readonly string[]).includes(tabParam) ? tabParam : 'profile',
  );

  const [patient, setPatient] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [confirmDeletePatient, setConfirmDeletePatient] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    setIsLoading(true);
    setError(null);
    patientsApi
      .getById(id)
      .then(({ data }: any) => {
        setPatient(data);
        setIsLoading(false);
      })
      .catch((err: any) => {
        setError(err);
        setIsLoading(false);
      });
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Exclusão é soft no backend (isActive = false): o paciente some da lista,
  // o acesso ao portal é bloqueado e o histórico é preservado.
  const removePatient = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await patientsApi.delete(id);
      toast.success('Paciente excluído com sucesso');
      router.push('/patients');
    } catch {
      toast.error('Não foi possível excluir o paciente');
      setDeleting(false);
    }
  };

  if (error && !isLoading) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => router.push('/patients')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Voltar
        </Button>
        <ErrorState
          title="Erro ao carregar paciente"
          message={(error as any)?.response?.data?.message || (error as any)?.message || 'Paciente não encontrado.'}
          onRetry={load}
        />
      </div>
    );
  }

  if (isLoading || !patient) {
    return (
      <div className="space-y-6">
        <Skeleton variant="text" className="w-1/3 h-8" />
        <Skeleton variant="text" className="w-1/2" />
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <Skeleton variant="circular" className="w-16 h-16" />
              <div className="flex-1 space-y-2">
                <Skeleton variant="text" className="w-1/4" />
                <Skeleton variant="text" className="w-1/3" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title={patient.name}
        description={
          [genderLabels[patient.gender], patient.birthDate ? formatDate(patient.birthDate) : null]
            .filter(Boolean)
            .join(' · ') || 'Paciente'
        }
      >
        <Button variant="outline" size="sm" onClick={() => router.push('/patients')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Voltar
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-destructive hover:text-destructive hover:border-destructive/50"
          onClick={() => setConfirmDeletePatient(true)}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Excluir paciente
        </Button>
      </PageHeader>

      <ConfirmDialog
        open={confirmDeletePatient}
        onOpenChange={(open) => !open && setConfirmDeletePatient(false)}
        title="Excluir paciente"
        description={`"${patient.name}" será removido da sua lista de pacientes e o acesso ao portal (se existir) será bloqueado.`}
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={removePatient}
        loading={deleting}
      />

      {/* Resumo rápido */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Peso atual</p>
              <p className="text-lg font-semibold text-foreground">
                {patient.latestWeight ? `${patient.latestWeight.weightKg} kg` : '—'}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-sky-500/10 text-sky-500">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Água hoje</p>
              <p className="text-lg font-semibold text-foreground">
                {patient.waterGoal
                  ? `${patient.waterGoal.todayIntakeMl} / ${patient.waterGoal.dailyTargetMl} ml`
                  : 'Sem meta'}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-500/10 text-violet-500">
              <Utensils className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Planos alimentares</p>
              <p className="text-lg font-semibold text-foreground">{patient._count?.mealPlans ?? 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Portal do paciente</p>
              <p className="text-lg font-semibold text-foreground">
                {patient.portalAccess?.hasPendingInvite
                  ? 'Convite enviado'
                  : patient.hasPortalAccess
                    ? 'Ativo'
                    : 'Desativado'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full sm:w-auto flex-wrap h-auto">
          <TabsTrigger value="profile">Perfil</TabsTrigger>
          <TabsTrigger value="meal-plan">Plano Alimentar</TabsTrigger>
          <TabsTrigger value="water">Água</TabsTrigger>
          <TabsTrigger value="evolution">Evolução</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileTab patient={patient} onReload={load} />
        </TabsContent>
        <TabsContent value="meal-plan">
          <MealPlanTab patientId={id} />
        </TabsContent>
        <TabsContent value="water">
          <WaterTab patientId={id} activeGoal={patient.waterGoal} />
        </TabsContent>
        <TabsContent value="evolution">
          <EvolutionTab patientId={id} />
        </TabsContent>
      </Tabs>
    </motion.div>
  );
}

// ===================================================================
// ABA: PERFIL (dados + acesso ao portal)
// ===================================================================
function ProfileTab({ patient, onReload }: { patient: any; onReload: () => void }) {
  const [portalDialogOpen, setPortalDialogOpen] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [portalEmail, setPortalEmail] = useState(patient.email || '');
  const [inviteEmail, setInviteEmail] = useState(patient.email || '');
  const [portalPassword, setPortalPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalMessage, setPortalMessage] = useState<string | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  // Confirmação de divergência: o email informado difere do cadastrado
  const [pendingDivergence, setPendingDivergence] = useState<'grant' | 'invite' | null>(null);

  const emailDiverges = (email: string) => {
    const normalized = email.trim().toLowerCase();
    const registered = (patient.email || '').trim().toLowerCase();
    return !!registered && normalized !== registered;
  };

  const doGrant = async () => {
    setSaving(true);
    setPortalError(null);
    try {
      await patientsApi.grantPortalAccess(patient.id, {
        email: portalEmail,
        password: portalPassword,
      });
      setPortalMessage(`Acesso criado para ${portalEmail.trim().toLowerCase()}.`);
      setPortalDialogOpen(false);
      setPendingDivergence(null);
      setPortalPassword('');
      onReload();
    } catch (err: any) {
      setPortalError(err?.response?.data?.message || 'Não foi possível conceder o acesso.');
    } finally {
      setSaving(false);
    }
  };

  const grant = () => {
    if (!portalEmail.trim()) {
      setPortalError('Informe o email de acesso.');
      return;
    }
    if (portalPassword.length < 8) {
      setPortalError('A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (emailDiverges(portalEmail)) {
      setPendingDivergence('grant');
      return;
    }
    doGrant();
  };

  const doInvite = async () => {
    setSaving(true);
    setPortalError(null);
    try {
      await patientsApi.invitePortalAccess(patient.id, { email: inviteEmail });
      setPortalMessage(
        `Convite enviado para ${inviteEmail.trim().toLowerCase()} (válido por 7 dias).`,
      );
      setInviteDialogOpen(false);
      setPendingDivergence(null);
      onReload();
    } catch (err: any) {
      setPortalError(err?.response?.data?.message || 'Não foi possível enviar o convite.');
    } finally {
      setSaving(false);
    }
  };

  const invite = () => {
    if (!inviteEmail.trim()) {
      setPortalError('Informe o email que receberá o convite.');
      return;
    }
    if (emailDiverges(inviteEmail)) {
      setPendingDivergence('invite');
      return;
    }
    doInvite();
  };

  const revoke = async () => {
    setRevoking(true);
    try {
      await patientsApi.revokePortalAccess(patient.id);
      setRevokeOpen(false);
      onReload();
    } catch {
      // mantém o diálogo aberto em caso de falha
    } finally {
      setRevoking(false);
    }
  };

  const access = patient.portalAccess;
  const divergenceWarning = (email: string) =>
    emailDiverges(email) && (
      <p className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 rounded-lg p-2">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          Este email é <strong>diferente do cadastrado</strong> ({patient.email}). Ao salvar, você
          confirmará que o acesso deve ser criado para <strong>{email.trim().toLowerCase()}</strong>.
        </span>
      </p>
    );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados do paciente</CardTitle>
          <CardDescription>Informações cadastrais e acompanhamento</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            {[
              ['Email', patient.email],
              ['Telefone', patient.phone],
              ['WhatsApp', patient.whatsapp],
              ['Nascimento', patient.birthDate ? formatDate(patient.birthDate) : null],
              ['Sexo', patient.gender ? genderLabels[patient.gender] : null],
              ['Altura', patient.heightCm != null ? `${patient.heightCm} cm` : null],
              ['Peso meta', patient.goalWeightKg != null ? `${patient.goalWeightKg} kg` : null],
            ].map(([label, value]) => (
              <div key={label as string} className="flex flex-wrap justify-between gap-x-4 border-b border-border/60 pb-2 min-w-0">
                <dt className="text-muted-foreground flex-shrink-0">{label}</dt>
                <dd className="font-medium text-foreground text-right min-w-0 break-words">{value || '—'}</dd>
              </div>
            ))}
          </dl>
          {patient.notes && (
            <div className="mt-4 rounded-lg bg-muted/50 p-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                Anotações (privadas)
              </p>
              <p className="text-foreground whitespace-pre-wrap">{patient.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Acesso ao portal */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Portal do paciente</CardTitle>
          <CardDescription>
            O paciente acessa o próprio plano alimentar e registra água, peso e evolução.
            A senha nunca é enviada por email — o paciente pode redefini-la pela tela de login.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {access?.hasPendingInvite ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="secondary" className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30">
                  <MailPlus className="h-3 w-3 mr-1" />
                  Convite enviado
                </Badge>
                <span className="text-muted-foreground">
                  para <strong className="text-foreground">{access.email}</strong>
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {access.inviteExpiresAt
                  ? `O paciente cria a própria senha pelo link do email (válido até ${formatDate(access.inviteExpiresAt)}).`
                  : 'O paciente cria a própria senha pelo link do email.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setInviteEmail(access.email); setInviteDialogOpen(true); }}>
                  <MailPlus className="h-4 w-4 mr-2" />
                  Reenviar convite
                </Button>
                <Button variant="destructive" size="sm" onClick={() => setRevokeOpen(true)}>
                  <ShieldOff className="h-4 w-4 mr-2" />
                  Revogar acesso
                </Button>
              </div>
            </div>
          ) : access && access.status === 'ACTIVE' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="success">
                  <KeyRound className="h-3 w-3 mr-1" />
                  Acesso ativo
                </Badge>
                <span className="text-muted-foreground">
                  para <strong className="text-foreground">{access.email}</strong>
                </span>
                {access.grantedBy?.name && (
                  <span className="text-xs text-muted-foreground">
                    · concedido por {access.grantedBy.name}
                  </span>
                )}
              </div>
              {access.email !== (patient.email || '').trim().toLowerCase() && patient.email && (
                <p className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 rounded-lg p-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Atenção: o acesso está no email <strong>{access.email}</strong>, diferente do
                    email cadastrado do paciente ({patient.email}). O paciente deve entrar com{' '}
                    <strong>{access.email}</strong>.
                  </span>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setPortalEmail(access.email); setPortalDialogOpen(true); }}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Alterar acesso
                </Button>
                <Button variant="destructive" size="sm" onClick={() => setRevokeOpen(true)}>
                  <ShieldOff className="h-4 w-4 mr-2" />
                  Revogar acesso
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <p className="text-sm text-muted-foreground">
                Este paciente ainda não acessa o portal.
              </p>
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <Button variant="outline" size="sm" onClick={() => { setInviteEmail(patient.email || ''); setInviteDialogOpen(true); }}>
                  <MailPlus className="h-4 w-4 mr-2" />
                  Enviar convite por e-mail
                </Button>
                <Button variant="gradient" size="sm" onClick={() => { setPortalEmail(patient.email || ''); setPortalDialogOpen(true); }}>
                  <KeyRound className="h-4 w-4 mr-2" />
                  Conceder acesso
                </Button>
              </div>
            </div>
          )}
          {portalMessage && (
            <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-400">{portalMessage}</p>
          )}
        </CardContent>
      </Card>

      {/* Conceder / alterar acesso (senha inicial definida pela nutricionista) */}
      <Dialog open={portalDialogOpen} onOpenChange={setPortalDialogOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Conceder acesso ao portal</DialogTitle>
            <DialogDescription>
              Será criado (ou reativado) um usuário exclusivo do portal para este paciente.
              A senha definida aqui é inicial — o paciente pode redefini-la depois.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label required>Email de acesso</Label>
              <input
                type="email"
                className={inputCls}
                placeholder="paciente@email.com"
                value={portalEmail}
                onChange={(e) => setPortalEmail(e.target.value)}
              />
              {divergenceWarning(portalEmail)}
            </div>
            <div>
              <Label required>Senha inicial (mín. 8 caracteres)</Label>
              <input
                type="password"
                className={inputCls}
                placeholder="••••••••"
                value={portalPassword}
                onChange={(e) => setPortalPassword(e.target.value)}
              />
            </div>
            {portalError && <p className="text-sm text-destructive">{portalError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPortalDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="gradient" onClick={grant} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Conceder acesso
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Convite por email (paciente cria a própria senha — nunca vira equipe) */}
      <Dialog open={inviteDialogOpen} onOpenChange={setInviteDialogOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Enviar convite por e-mail</DialogTitle>
            <DialogDescription>
              O paciente recebe um link para <strong>criar a própria senha</strong> e entra
              somente no portal de acompanhamento (sem acesso à área da empresa).
              O link vale por 7 dias e pode ser reenviado.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label required>Email do convite</Label>
              <input
                type="email"
                className={inputCls}
                placeholder="paciente@email.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
              {divergenceWarning(inviteEmail)}
            </div>
            {portalError && <p className="text-sm text-destructive">{portalError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="gradient" onClick={invite} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Enviar convite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de e-mail divergente do cadastrado */}
      <ConfirmDialog
        open={pendingDivergence !== null}
        onOpenChange={(open) => { if (!open) setPendingDivergence(null); }}
        title="Confirmar email de acesso"
        description={`O email informado (${(pendingDivergence === 'grant' ? portalEmail : inviteEmail).trim().toLowerCase()}) é diferente do email cadastrado do paciente (${patient.email || 'sem email cadastrado'}). Criar o acesso para o email informado mesmo assim?`}
        confirmLabel="Sim, usar este email"
        variant="default"
        loading={saving}
        onConfirm={() => (pendingDivergence === 'grant' ? doGrant() : doInvite())}
      />

      <ConfirmDialog
        open={revokeOpen}
        onOpenChange={setRevokeOpen}
        title="Revogar acesso ao portal"
        description="O paciente deixará de acessar o portal imediatamente. Esta ação pode ser revertida re-concedendo o acesso."
        confirmLabel="Revogar"
        variant="destructive"
        loading={revoking}
        onConfirm={revoke}
      />
    </div>
  );
}

// ===================================================================
// ABA: PLANO ALIMENTAR
// ===================================================================
interface MealItemDraft { description: string; quantity: string; kcal: string; proteinG: string; carbsG: string; fatG: string; }
interface MealDraft { title: string; timeHint: string; notes: string; items: MealItemDraft[]; }

interface PlanDraft {
  name: string;
  startDate: string;
  endDate: string;
  dailyKcal: string;
  dailyProteinG: string;
  dailyCarbsG: string;
  dailyFatG: string;
  notes: string;
  meals: MealDraft[];
}

const emptyItem = (): MealItemDraft => ({ description: '', quantity: '', kcal: '', proteinG: '', carbsG: '', fatG: '' });
const emptyMeal = (): MealDraft => ({ title: '', timeHint: '', notes: '', items: [emptyItem()] });

function MealPlanTab({ patientId }: { patientId: string }) {
  const [plans, setPlans] = useState<any[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<any | null>(null);

  const load = useCallback(() => {
    setIsLoading(true);
    setError(null);
    patientsApi
      .listMealPlans(patientId)
      .then(({ data }: any) => {
        setPlans(Array.isArray(data) ? data : []);
        setIsLoading(false);
      })
      .catch((err: any) => {
        setError(err);
        setIsLoading(false);
      });
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  const newDraft = (): PlanDraft => ({
    name: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    dailyKcal: '',
    dailyProteinG: '',
    dailyCarbsG: '',
    dailyFatG: '',
    notes: '',
    meals: [emptyMeal()],
  });

  const openCreate = () => {
    setEditing(null);
    setDraft(newDraft());
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = async (plan: any) => {
    setEditing(plan);
    setDialogOpen(true);
    setFormError(null);
    try {
      const { data }: any = await patientsApi.getMealPlan(plan.id);
      setDraft({
        name: data.name || '',
        startDate: data.startDate ? String(data.startDate).slice(0, 10) : '',
        endDate: data.endDate ? String(data.endDate).slice(0, 10) : '',
        dailyKcal: data.dailyKcal != null ? String(data.dailyKcal) : '',
        dailyProteinG: data.dailyProteinG != null ? String(data.dailyProteinG) : '',
        dailyCarbsG: data.dailyCarbsG != null ? String(data.dailyCarbsG) : '',
        dailyFatG: data.dailyFatG != null ? String(data.dailyFatG) : '',
        notes: data.notes || '',
        meals: (data.meals?.length ? data.meals : [emptyMeal()]).map((m: any) => ({
          title: m.title || '',
          timeHint: m.timeHint || '',
          notes: m.notes || '',
          items: m.items?.length
            ? m.items.map((it: any) => ({
                description: it.description || '',
                quantity: it.quantity || '',
                kcal: it.kcal != null ? String(it.kcal) : '',
                proteinG: it.proteinG != null ? String(it.proteinG) : '',
                carbsG: it.carbsG != null ? String(it.carbsG) : '',
                fatG: it.fatG != null ? String(it.fatG) : '',
              }))
            : [emptyItem()],
        })),
      });
    } catch {
      setFormError('Não foi possível carregar o plano alimentar.');
    }
  };

  const num = (v: string) => (v === '' ? undefined : Number(v));

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFormError('Informe o nome do plano.');
      return;
    }
    if (!draft.startDate) {
      setFormError('Informe a data de início.');
      return;
    }
    const meals = draft.meals
      .filter((m) => m.title.trim())
      .map((m) => ({
        title: m.title,
        timeHint: m.timeHint || undefined,
        notes: m.notes || undefined,
        items: m.items.filter((it) => it.description.trim()).map((it) => ({
          description: it.description,
          quantity: it.quantity || undefined,
          kcal: num(it.kcal),
          proteinG: num(it.proteinG),
          carbsG: num(it.carbsG),
          fatG: num(it.fatG),
        })),
      }));

    setSaving(true);
    setFormError(null);
    const payload = {
      name: draft.name,
      startDate: draft.startDate,
      endDate: draft.endDate || undefined,
      dailyKcal: num(draft.dailyKcal),
      dailyProteinG: num(draft.dailyProteinG),
      dailyCarbsG: num(draft.dailyCarbsG),
      dailyFatG: num(draft.dailyFatG),
      notes: draft.notes || undefined,
      meals,
    };
    try {
      if (editing) {
        await patientsApi.updateMealPlan(editing.id, payload);
      } else {
        await patientsApi.createMealPlan(patientId, payload);
      }
      setDialogOpen(false);
      load();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || 'Não foi possível salvar o plano alimentar.');
    } finally {
      setSaving(false);
    }
  };

  const removePlan = async () => {
    if (!confirmDelete) return;
    try {
      await patientsApi.deleteMealPlan(confirmDelete.id);
      setConfirmDelete(null);
      load();
    } catch {
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Planos alimentares do paciente</p>
        <Button variant="gradient" size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Novo plano
        </Button>
      </div>

      {error && !isLoading && (
        <ErrorState
          title="Erro ao carregar planos"
          message={(error as any)?.message || 'Não foi possível carregar os planos alimentares.'}
          onRetry={load}
        />
      )}

      {isLoading && (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton variant="text" className="w-1/3" />
                <Skeleton variant="text" className="w-1/2 mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && plans && plans.length === 0 && (
        <EmptyState
          icon={Utensils}
          title="Nenhum plano alimentar"
          description="Crie o primeiro plano alimentar para este paciente."
          action={{ label: 'Novo plano', onClick: openCreate }}
        />
      )}

      {!isLoading && plans && plans.length > 0 && (
        <div className="space-y-3">
          {plans.map((plan: any) => (
            <Card key={plan.id}>
              <CardContent className="p-4">
                <div className="flex items-start gap-4">
                  <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-500/10 text-violet-500 flex-shrink-0">
                    <Utensils className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">{plan.name}</h3>
                      {plan.isActive && <Badge variant="success">Ativo</Badge>}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {formatDate(plan.startDate)}
                        {plan.endDate ? ` → ${formatDate(plan.endDate)}` : ''}
                      </span>
                      {plan.dailyKcal != null && <span>{plan.dailyKcal} kcal/dia</span>}
                      {plan._count && <span>{plan._count.meals} refeições</span>}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button variant="outline" size="icon" onClick={() => openEdit(plan)} title="Editar">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setConfirmDelete(plan)} title="Excluir">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Editor de plano (refeições + itens) */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar plano alimentar' : 'Novo plano alimentar'}</DialogTitle>
            <DialogDescription>
              Monte as refeições com seus itens. Ao salvar uma edição, as refeições são substituídas pelas informadas.
            </DialogDescription>
          </DialogHeader>

          {draft && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label required>Nome do plano</Label>
                  <input
                    className={inputCls}
                    placeholder="Ex.: Emagrecimento — Fase 1"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label required>Início</Label>
                    <input
                      type="date"
                      className={inputCls}
                      value={draft.startDate}
                      onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Fim (opcional)</Label>
                    <input
                      type="date"
                      className={inputCls}
                      value={draft.endDate}
                      onChange={(e) => setDraft({ ...draft, endDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {([
                  ['dailyKcal', 'kcal/dia'],
                  ['dailyProteinG', 'Proteínas (g)'],
                  ['dailyCarbsG', 'Carboidratos (g)'],
                  ['dailyFatG', 'Gorduras (g)'],
                ] as const).map(([key, label]) => (
                  <div key={key}>
                    <Label>{label}</Label>
                    <input
                      type="number"
                      min="0"
                      className={inputCls}
                      placeholder="—"
                      value={draft[key]}
                      onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                    />
                  </div>
                ))}
              </div>

              {/* Refeições */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-foreground">Refeições</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDraft({ ...draft, meals: [...draft.meals, emptyMeal()] })}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Adicionar refeição
                  </Button>
                </div>

                {draft.meals.map((meal, mealIndex) => (
                  <div key={mealIndex} className="rounded-xl border border-border p-4 space-y-3">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-3">
                        <input
                          className={inputCls}
                          placeholder="Refeição (ex.: Café da manhã)"
                          value={meal.title}
                          onChange={(e) => {
                            const meals = [...draft.meals];
                            meals[mealIndex] = { ...meal, title: e.target.value };
                            setDraft({ ...draft, meals });
                          }}
                        />
                        <input
                          className={inputCls}
                          placeholder="Horário (HH:MM)"
                          value={meal.timeHint}
                          onChange={(e) => {
                            const meals = [...draft.meals];
                            meals[mealIndex] = { ...meal, timeHint: e.target.value };
                            setDraft({ ...draft, meals });
                          }}
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="flex-shrink-0"
                        onClick={() =>
                          setDraft({ ...draft, meals: draft.meals.filter((_, i) => i !== mealIndex) })
                        }
                        title="Remover refeição"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>

                    {/* Itens */}
                    <div className="space-y-2 pl-1">
                      {meal.items.map((item, itemIndex) => (
                        <div key={itemIndex} className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_70px_70px_70px_70px_auto] gap-2 items-start">
                          <input
                            className={inputCls}
                            placeholder="Item (ex.: Ovos mexidos)"
                            value={item.description}
                            onChange={(e) => {
                              const meals = [...draft.meals];
                              const items = [...meal.items];
                              items[itemIndex] = { ...item, description: e.target.value };
                              meals[mealIndex] = { ...meal, items };
                              setDraft({ ...draft, meals });
                            }}
                          />
                          <input
                            className={inputCls}
                            placeholder="Qtd."
                            value={item.quantity}
                            onChange={(e) => {
                              const meals = [...draft.meals];
                              const items = [...meal.items];
                              items[itemIndex] = { ...item, quantity: e.target.value };
                              meals[mealIndex] = { ...meal, items };
                              setDraft({ ...draft, meals });
                            }}
                          />
                          {(['kcal', 'proteinG', 'carbsG', 'fatG'] as const).map((field) => (
                            <input
                              key={field}
                              type="number"
                              min="0"
                              className={inputCls}
                              placeholder={field === 'kcal' ? 'kcal' : field}
                              value={item[field]}
                              onChange={(e) => {
                                const meals = [...draft.meals];
                                const items = [...meal.items];
                                items[itemIndex] = { ...item, [field]: e.target.value };
                                meals[mealIndex] = { ...meal, items };
                                setDraft({ ...draft, meals });
                              }}
                            />
                          ))}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="flex-shrink-0 mt-1"
                            onClick={() => {
                              const meals = [...draft.meals];
                              const items = meal.items.filter((_, i) => i !== itemIndex);
                              meals[mealIndex] = { ...meal, items: items.length ? items : [emptyItem()] };
                              setDraft({ ...draft, meals });
                            }}
                            title="Remover item"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const meals = [...draft.meals];
                          meals[mealIndex] = { ...meal, items: [...meal.items, emptyItem()] };
                          setDraft({ ...draft, meals });
                        }}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Adicionar item
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <Label>Observações do plano</Label>
                <textarea
                  rows={2}
                  className={inputCls}
                  placeholder="Orientações gerais..."
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </div>

              {formError && <p className="text-sm text-destructive">{formError}</p>}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="gradient" onClick={save} disabled={saving || !draft}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing ? 'Salvar alterações' : 'Criar plano'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Excluir plano alimentar"
        description="O plano será excluído permanentemente, incluindo refeições e itens."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={removePlan}
      />
    </div>
  );
}

// ===================================================================
// ABA: ÁGUA
// ===================================================================
function WaterTab({ patientId, activeGoal }: { patientId: string; activeGoal: any }) {
  const [goals, setGoals] = useState<any[] | null>(null);
  const [intakes, setIntakes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [targetMl, setTargetMl] = useState('');
  const [reminderTimes, setReminderTimes] = useState('');
  const [intakeMl, setIntakeMl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => {
    setIsLoading(true);
    setError(null);
    Promise.all([
      patientsApi.listWaterGoals(patientId),
      patientsApi.listWaterIntakes(patientId, new Date().toISOString().slice(0, 10)),
    ])
      .then(([goalsRes, intakesRes]: any[]) => {
        setGoals(Array.isArray(goalsRes.data) ? goalsRes.data : []);
        setIntakes(Array.isArray(intakesRes.data) ? intakesRes.data : []);
        setIsLoading(false);
      })
      .catch((err: any) => {
        setError(err);
        setIsLoading(false);
      });
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  const todayTotal = intakes.reduce((sum: number, i: any) => sum + (i.amountMl || 0), 0);
  const target = activeGoal?.dailyTargetMl ?? goals?.find((g: any) => g.isActive)?.dailyTargetMl ?? 0;
  const pct = target > 0 ? Math.min((todayTotal / target) * 100, 100) : 0;

  const createGoal = async () => {
    const ml = Number(targetMl);
    if (!ml || ml <= 0) {
      setFormError('Informe a meta diária em ml.');
      return;
    }
    // Mesma regra da API (DTO: @Min(100)) — evita a mensagem crua do servidor
    if (ml < 100) {
      setFormError('A meta mínima é 100 ml. Informe o valor em ml — ex.: 2000 para 2 litros.');
      return;
    }
    const times = reminderTimes
      .split(',')
      .map((t) => t.trim())
      .filter((t) => /^\d{2}:\d{2}$/.test(t));
    setSaving(true);
    setFormError(null);
    try {
      await patientsApi.createWaterGoal(patientId, {
        dailyTargetMl: ml,
        reminderTimes: times,
      });
      setGoalDialogOpen(false);
      setTargetMl('');
      setReminderTimes('');
      load();
    } catch (err: any) {
      const raw = err?.response?.data?.message;
      setFormError(
        typeof raw === 'string' && raw.includes('dailyTargetMl')
          ? 'Meta inválida: informe o valor em ml, com mínimo de 100 (ex.: 2000 para 2 litros).'
          : raw || 'Não foi possível criar a meta.',
      );
    } finally {
      setSaving(false);
    }
  };

  const addIntake = async () => {
    const ml = Number(intakeMl);
    if (!ml || ml <= 0) return;
    setSaving(true);
    try {
      await patientsApi.createWaterIntake(patientId, { amountMl: ml });
      setIntakeMl('');
      load();
    } catch {
      // silencioso: o registro pode ser refeito
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Meta ativa + progresso de hoje */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Meta diária</CardTitle>
          <CardDescription>Consumo registrado hoje</CardDescription>
        </CardHeader>
        <CardContent>
          {target > 0 ? (
            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <p className="text-2xl font-bold text-foreground">
                  {todayTotal} <span className="text-sm font-medium text-muted-foreground">/ {target} ml</span>
                </p>
                <p className="text-sm font-medium text-sky-500">{Math.round(pct)}%</p>
              </div>
              <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {activeGoal?.reminderTimes?.map((time: string) => (
                  <Badge key={time} variant="outline">
                    <Droplets className="h-3 w-3 mr-1" />
                    {time}
                  </Badge>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma meta de água ativa.</p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 mt-4">
            <input
              type="number"
              min="0"
              className={`${inputCls} sm:max-w-[160px]`}
              placeholder="ml consumidos"
              value={intakeMl}
              onChange={(e) => setIntakeMl(e.target.value)}
            />
            <Button variant="gradient" size="sm" onClick={addIntake} disabled={saving || !intakeMl}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Registrar consumo
            </Button>
            <Button variant="outline" size="sm" className="sm:ml-auto" onClick={() => setGoalDialogOpen(true)}>
              {target > 0 ? 'Substituir meta' : 'Definir meta'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Consumo de hoje */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Consumo de hoje</CardTitle>
        </CardHeader>
        <CardContent>
          {intakes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum consumo registrado hoje.</p>
          ) : (
            <ul className="space-y-2">
              {intakes.map((intake: any) => (
                <li
                  key={intake.id}
                  className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2 text-foreground">
                    <Droplets className="h-4 w-4 text-sky-500" />
                    {intake.amountMl} ml
                  </span>
                  <span className="text-muted-foreground">
                    {new Date(intake.consumedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {error && !isLoading && (
        <ErrorState
          title="Erro ao carregar dados de água"
          message={(error as any)?.message || 'Não foi possível carregar.'}
          onRetry={load}
        />
      )}

      <Dialog open={goalDialogOpen} onOpenChange={setGoalDialogOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Meta de água</DialogTitle>
            <DialogDescription>
              A nova meta substitui a anterior (apenas uma fica ativa por vez).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label required>Meta diária (ml) — ex.: 2000 para 2 litros</Label>
              <input
                type="number"
                min={100}
                className={inputCls}
                placeholder="2000"
                value={targetMl}
                onChange={(e) => setTargetMl(e.target.value)}
              />
            </div>
            <div>
              <Label>Horários de lembrete (HH:MM, separados por vírgula)</Label>
              <input
                className={inputCls}
                placeholder="08:00, 12:00, 20:00"
                value={reminderTimes}
                onChange={(e) => setReminderTimes(e.target.value)}
              />
            </div>
            {formError && <p className="text-sm text-destructive">{formError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGoalDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="gradient" onClick={createGoal} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Salvar meta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ===================================================================
// ABA: EVOLUÇÃO (peso + registros)
// ===================================================================
function EvolutionTab({ patientId }: { patientId: string }) {
  const [weights, setWeights] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [weightKg, setWeightKg] = useState('');
  const [weightNotes, setWeightNotes] = useState('');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryContent, setEntryContent] = useState('');
  const [entryType, setEntryType] = useState('note');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setIsLoading(true);
    setError(null);
    Promise.all([patientsApi.listWeights(patientId), patientsApi.listEvolution(patientId)])
      .then(([weightsRes, entriesRes]: any[]) => {
        setWeights(Array.isArray(weightsRes.data) ? weightsRes.data : []);
        setEntries(Array.isArray(entriesRes.data) ? entriesRes.data : []);
        setIsLoading(false);
      })
      .catch((err: any) => {
        setError(err);
        setIsLoading(false);
      });
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  const addWeight = async () => {
    const kg = Number(weightKg);
    if (!kg || kg <= 0) return;
    setSaving(true);
    try {
      await patientsApi.createWeight(patientId, {
        weightKg: kg,
        notes: weightNotes || undefined,
      });
      setWeightKg('');
      setWeightNotes('');
      load();
    } catch {
      // silencioso
    } finally {
      setSaving(false);
    }
  };

  const addEntry = async () => {
    if (!entryContent.trim()) return;
    setSaving(true);
    try {
      await patientsApi.createEvolution(patientId, {
        type: entryType,
        title: entryTitle || undefined,
        content: entryContent,
      });
      setEntryTitle('');
      setEntryContent('');
      load();
    } catch {
      // silencioso
    } finally {
      setSaving(false);
    }
  };

  const removeWeight = async (weightId: string) => {
    try {
      await patientsApi.deleteWeight(weightId);
      load();
    } catch {
      // silencioso
    }
  };

  const removeEntry = async (entryId: string) => {
    try {
      await patientsApi.deleteEvolution(entryId);
      load();
    } catch {
      // silencioso
    }
  };

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar evolução"
        message={(error as any)?.message || 'Não foi possível carregar.'}
        onRetry={load}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Peso */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Peso</CardTitle>
          <CardDescription>Acompanhamento de peso corporal</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="number"
              min="0"
              step="0.1"
              className={`${inputCls} sm:max-w-[140px]`}
              placeholder="kg"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Observação (opcional)"
              value={weightNotes}
              onChange={(e) => setWeightNotes(e.target.value)}
            />
            <Button variant="gradient" size="sm" onClick={addWeight} disabled={saving || !weightKg}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Registrar
            </Button>
          </div>

          {isLoading ? (
            <Skeleton variant="text" className="w-1/2" />
          ) : weights.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum registro de peso.</p>
          ) : (
            <ul className="space-y-2 max-h-72 overflow-y-auto">
              {weights.map((w: any, i: number) => {
                // Variação vs. registro anterior (lista em ordem decrescente):
                // ≥2 kg em ≤24 h = destaque para a nutricionista perceber.
                const prev = weights[i + 1];
                const delta = prev ? Math.round((w.weightKg - prev.weightKg) * 10) / 10 : null;
                const hours = prev
                  ? Math.round(((new Date(w.measuredAt).getTime() - new Date(prev.measuredAt).getTime()) / 3_600_000) * 10) / 10
                  : null;
                const bigDelta = delta !== null && hours !== null && Math.abs(delta) >= 2 && hours <= 24;
                return (
                  <li
                    key={w.id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
                      bigDelta ? 'bg-amber-500/10 border border-amber-500/40' : 'bg-muted/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{w.weightKg} kg</p>
                      {w.notes && <p className="text-xs text-muted-foreground">{w.notes}</p>}
                      {bigDelta && (
                        <p className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          Variação de {delta! > 0 ? '+' : '−'}{Math.abs(delta!).toLocaleString('pt-BR')} kg em {hours!.toLocaleString('pt-BR')} h
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-muted-foreground text-xs">
                        {formatDate(w.measuredAt)} ·{' '}
                        {new Date(w.measuredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeWeight(w.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Evolução */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Evolução</CardTitle>
          <CardDescription>Notas, medidas e consultas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="grid grid-cols-[140px_1fr] gap-2">
              <select
                className={inputCls}
                value={entryType}
                onChange={(e) => setEntryType(e.target.value)}
              >
                <option value="note">Nota</option>
                <option value="measurement">Medida</option>
                <option value="appointment">Consulta</option>
              </select>
              <input
                className={inputCls}
                placeholder="Título (opcional)"
                value={entryTitle}
                onChange={(e) => setEntryTitle(e.target.value)}
              />
            </div>
            <textarea
              rows={2}
              className={inputCls}
              placeholder="Registro da evolução..."
              value={entryContent}
              onChange={(e) => setEntryContent(e.target.value)}
            />
            <div className="flex justify-end">
              <Button variant="gradient" size="sm" onClick={addEntry} disabled={saving || !entryContent.trim()}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Registrar
              </Button>
            </div>
          </div>

          {isLoading ? (
            <Skeleton variant="text" className="w-1/2" />
          ) : entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum registro de evolução.</p>
          ) : (
            <ul className="space-y-2 max-h-72 overflow-y-auto">
              {entries.map((entry: any) => (
                <li key={entry.id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {entry.title && <p className="font-semibold text-foreground">{entry.title}</p>}
                      <p className="text-foreground whitespace-pre-wrap">{entry.content}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Badge variant="secondary" className="text-[10px]">
                        {entry.type === 'note' ? 'Nota' : entry.type === 'measurement' ? 'Medida' : 'Consulta'}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => removeEntry(entry.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatDate(entry.recordedAt)} ·{' '}
                    {new Date(entry.recordedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
