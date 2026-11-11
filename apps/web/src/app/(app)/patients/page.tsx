'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus, HeartPulse, Phone, Mail, Scale, KeyRound, Loader2, Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { patientsApi } from '@/lib/api-services';
import { getInitials, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

const genderLabels: Record<string, string> = {
  MALE: 'Masculino',
  FEMALE: 'Feminino',
  OTHER: 'Outro',
};

interface PatientForm {
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  birthDate: string;
  gender: string;
  heightCm: string;
  goalWeightKg: string;
  notes: string;
}

const emptyForm: PatientForm = {
  name: '',
  email: '',
  phone: '',
  whatsapp: '',
  birthDate: '',
  gender: '',
  heightCm: '',
  goalWeightKg: '',
  notes: '',
};

export default function PatientsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [patients, setPatients] = useState<any[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<PatientForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback((searchTerm?: string) => {
    setIsLoading(true);
    setError(null);
    patientsApi
      .getAll({ search: searchTerm || undefined, limit: 50 })
      .then(({ data }: any) => {
        setPatients(data?.data ?? []);
        setIsLoading(false);
      })
      .catch((err: any) => {
        setError(err);
        setIsLoading(false);
      });
  }, []);

  // Carrega a lista ao entrar na aba (antes só carregava ao buscar ou salvar)
  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (patient: any) => {
    setEditing(patient);
    setForm({
      name: patient.name || '',
      email: patient.email || '',
      phone: patient.phone || '',
      whatsapp: patient.whatsapp || '',
      birthDate: patient.birthDate ? String(patient.birthDate).slice(0, 10) : '',
      gender: patient.gender || '',
      heightCm: patient.heightCm != null ? String(patient.heightCm) : '',
      goalWeightKg: patient.goalWeightKg != null ? String(patient.goalWeightKg) : '',
      notes: patient.notes || '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  // Exclusão é soft no backend (isActive = false) — o paciente some da
  // lista, o acesso ao portal é bloqueado e o histórico é preservado.
  const removePatient = async () => {
    if (!confirmDelete || deleting) return;
    setDeleting(true);
    try {
      await patientsApi.delete(confirmDelete.id);
      toast.success('Paciente excluído com sucesso');
      setConfirmDelete(null);
      load(search);
    } catch {
      toast.error('Não foi possível excluir o paciente');
    } finally {
      setDeleting(false);
    }
  };

  const save = async () => {
    if (!form.name.trim()) {
      setFormError('Informe o nome do paciente.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const payload = {
      name: form.name,
      email: form.email || undefined,
      phone: form.phone || undefined,
      whatsapp: form.whatsapp || undefined,
      birthDate: form.birthDate || undefined,
      gender: form.gender || undefined,
      heightCm: form.heightCm ? Number(form.heightCm) : undefined,
      goalWeightKg: form.goalWeightKg ? Number(form.goalWeightKg) : undefined,
      notes: form.notes || undefined,
    };
    try {
      if (editing) {
        await patientsApi.update(editing.id, payload);
      } else {
        await patientsApi.create(payload);
      }
      setDialogOpen(false);
      load(search);
    } catch (err: any) {
      setFormError(err?.response?.data?.message || 'Não foi possível salvar o paciente.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50';

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Pacientes"
        description="Acompanhe seus pacientes: planos alimentares, água e evolução"
      >
        <Button variant="gradient" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Paciente
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="p-4">
          <FilterBar
            searchPlaceholder="Buscar por nome ou email..."
            searchValue={search}
            onSearchChange={(value) => {
              setSearch(value);
              load(value);
            }}
          />
        </CardContent>
      </Card>

      {error && !isLoading && (
        <ErrorState
          title="Erro ao carregar pacientes"
          message={(error as any)?.message || 'Não foi possível carregar a lista de pacientes.'}
          onRetry={() => load(search)}
        />
      )}

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <Skeleton variant="circular" className="w-12 h-12" />
                  <div className="flex-1 space-y-2">
                    <Skeleton variant="text" className="w-1/4" />
                    <Skeleton variant="text" className="w-1/3" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && patients && patients.length === 0 && (
        <EmptyState
          icon={HeartPulse}
          title="Nenhum paciente encontrado"
          description={search ? 'Tente alterar a busca.' : 'Comece cadastrando seu primeiro paciente.'}
          action={!search ? { label: 'Novo Paciente', onClick: openCreate } : undefined}
        />
      )}

      {!isLoading && patients && patients.length > 0 && (
        <div className="space-y-3">
          {patients.map((patient: any, index: number) => (
            <motion.div
              key={patient.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04 }}
            >
              <Card
                className="hover:shadow-md transition-all duration-200 cursor-pointer"
                onClick={() => router.push(`/patients/${patient.id}`)}
              >
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand text-white font-bold text-lg flex-shrink-0">
                      {getInitials(patient.name || '?')}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-foreground truncate">
                          {patient.name}
                        </h3>
                        <Badge variant="success">Ativo</Badge>
                        {patient.portalUserId && (
                          <Badge variant="outline">
                            <KeyRound className="h-3 w-3 mr-1" />
                            Portal
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-muted-foreground">
                        {patient.gender && (
                          <span>{genderLabels[patient.gender] || patient.gender}</span>
                        )}
                        {patient.birthDate && (
                          <span>{formatDate(patient.birthDate)}</span>
                        )}
                        {patient.heightCm != null && (
                          <span>{patient.heightCm} cm</span>
                        )}
                        {patient.goalWeightKg != null && (
                          <span className="flex items-center gap-1">
                            <Scale className="h-3.5 w-3.5" />
                            Meta: {patient.goalWeightKg} kg
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="hidden md:flex items-center gap-4 text-sm text-muted-foreground">
                      {patient.phone && (
                        <div className="flex items-center gap-1">
                          <Phone className="h-4 w-4" />
                          <span>{patient.phone}</span>
                        </div>
                      )}
                      {patient.email && (
                        <div className="flex items-center gap-1">
                          <Mail className="h-4 w-4" />
                          <span className="truncate max-w-[200px]">{patient.email}</span>
                        </div>
                      )}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEdit(patient);
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="flex-shrink-0 text-muted-foreground hover:text-destructive"
                      title="Excluir paciente"
                      aria-label={`Excluir paciente ${patient.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDelete(patient);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Excluir paciente"
        description={
          confirmDelete
            ? `"${confirmDelete.name}" será removido da sua lista de pacientes e o acesso ao portal (se existir) será bloqueado.`
            : ''
        }
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={removePatient}
        loading={deleting}
      />

      {/* Criar/editar paciente */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar paciente' : 'Novo paciente'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Atualize os dados do paciente.'
                : 'Cadastre o paciente para montar planos alimentares e acompanhar a evolução.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label required>Nome</Label>
              <input
                className={inputCls}
                placeholder="Nome completo"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Email</Label>
                <input
                  type="email"
                  className={inputCls}
                  placeholder="paciente@email.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <Label>Telefone</Label>
                <input
                  className={inputCls}
                  placeholder="(11) 99999-9999"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <Label>WhatsApp</Label>
                <input
                  className={inputCls}
                  placeholder="(11) 99999-9999"
                  value={form.whatsapp}
                  onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                />
              </div>
              <div>
                <Label>Data de nascimento</Label>
                <input
                  type="date"
                  className={inputCls}
                  value={form.birthDate}
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                />
              </div>
              <div>
                <Label>Sexo</Label>
                <Select
                  value={form.gender || 'none'}
                  onValueChange={(value) => setForm({ ...form, gender: value === 'none' ? '' : value })}
                >
                  <SelectTrigger className="mt-1 w-full">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Não informado</SelectItem>
                    <SelectItem value="FEMALE">Feminino</SelectItem>
                    <SelectItem value="MALE">Masculino</SelectItem>
                    <SelectItem value="OTHER">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Altura (cm)</Label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  className={inputCls}
                  placeholder="165"
                  value={form.heightCm}
                  onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                />
              </div>
              <div>
                <Label>Peso meta (kg)</Label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  className={inputCls}
                  placeholder="60"
                  value={form.goalWeightKg}
                  onChange={(e) => setForm({ ...form, goalWeightKg: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>Anotações (privadas do nutricionista)</Label>
              <textarea
                rows={3}
                className={inputCls}
                placeholder="Alergias, restrições, observações..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            {formError && (
              <p className="text-sm text-destructive">{formError}</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="gradient" onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing ? 'Salvar alterações' : 'Cadastrar paciente'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
