'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  SearchCheck, Users, GraduationCap, MapPin, CalendarDays,
} from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useInspections } from '@/hooks/use-inspections';
import {
  useCreateEvent, useUpdateEvent, useDeleteEvent,
  type CalendarEvent,
} from '@/hooks/use-events';

const eventSchema = z.object({
  title: z.string().min(2, 'Título é obrigatório'),
  type: z.enum(['INSPECTION', 'MEETING', 'TRAINING', 'VISIT', 'REPORT']),
  startAt: z.string().min(1, 'Data de início é obrigatória'),
  endAt: z.string().optional().or(z.literal('')),
  location: z.string().optional(),
  description: z.string().optional(),
  allDay: z.boolean().optional(),
  inspectionId: z.string().optional().or(z.literal('')),
});

type EventForm = z.infer<typeof eventSchema>;

export const eventTypes = [
  { value: 'INSPECTION', label: 'Inspeção', icon: SearchCheck, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { value: 'MEETING', label: 'Reunião', icon: Users, color: 'text-violet-500', bg: 'bg-violet-500/10' },
  { value: 'TRAINING', label: 'Treinamento', icon: GraduationCap, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { value: 'VISIT', label: 'Visita', icon: MapPin, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  { value: 'REPORT', label: 'Relatório', icon: CalendarDays, color: 'text-rose-500', bg: 'bg-rose-500/10' },
] as const;

export function eventTypeStyle(type: string) {
  return eventTypes.find((t) => t.value === type) ?? eventTypes[1];
}

/** Date -> valor para <input type="datetime-local|date"> no fuso LOCAL */
function toInputValue(iso: string | null | undefined, allDay: boolean) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (allDay) return datePart;
  return `${datePart}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: CalendarEvent | null;
  /** Data pré-selecionada ao criar (clicou num dia do calendário) */
  initialDate?: string | null;
}

export function EventFormDialog({ open, onOpenChange, event, initialDate }: EventFormDialogProps) {
  const isEdit = !!event;
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const deleteEvent = useDeleteEvent();

  // Lista de inspeções para o vínculo opcional
  const { data: inspectionsData } = useInspections({ limit: 50, page: 1 });
  const inspections: any[] = (inspectionsData as any)?.data ?? [];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EventForm>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      title: '',
      type: 'MEETING',
      startAt: '',
      endAt: '',
      location: '',
      description: '',
      allDay: false,
      inspectionId: '',
    },
  });

  const allDay = watch('allDay');

  // Preenche o form ao abrir (criar com data inicial ou editar)
  useEffect(() => {
    if (!open) return;
    if (event) {
      reset({
        title: event.title,
        type: event.type,
        startAt: toInputValue(event.startAt, event.allDay),
        endAt: toInputValue(event.endAt, event.allDay),
        location: event.location ?? '',
        description: event.description ?? '',
        allDay: event.allDay,
        inspectionId: event.inspectionId ?? '',
      });
    } else {
      reset({
        title: '',
        type: 'MEETING',
        startAt: initialDate ?? '',
        endAt: '',
        location: '',
        description: '',
        allDay: false,
        inspectionId: '',
      });
    }
  }, [open, event, initialDate, reset]);

  const onSubmit = (values: EventForm) => {
    const body = {
      title: values.title,
      type: values.type,
      // Enviado como string local (datetime-local/date); a API interpreta no fuso local
      startAt: values.startAt,
      endAt: values.endAt || null,
      location: values.location || null,
      description: values.description || null,
      allDay: values.allDay ?? false,
      inspectionId: values.inspectionId || null,
    };
    if (isEdit && event) {
      updateEvent.mutate({ id: event.id, ...body }, { onSuccess: () => onOpenChange(false) });
    } else {
      createEvent.mutate(body, { onSuccess: () => onOpenChange(false) });
    }
  };

  const onDelete = () => {
    if (!event) return;
    deleteEvent.mutate(event.id, {
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        onOpenChange(false);
      },
    });
  };

  const submitting = createEvent.isPending || updateEvent.isPending;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Editar Evento' : 'Novo Evento'}</DialogTitle>
            <DialogDescription>
              {isEdit ? 'Altere os dados do evento.' : 'Adicione um compromisso à sua agenda.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Título"
              placeholder="Ex.: Reunião com fornecedor"
              error={errors.title?.message}
              {...register('title')}
            />

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Tipo</label>
              <Select value={watch('type')} onValueChange={(value) => setValue('type', value as any)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {eventTypes.map((t) => {
                    const Icon = t.icon;
                    return (
                      <SelectItem key={t.value} value={t.value}>
                        <span className="flex items-center gap-2">
                          <Icon className={`h-4 w-4 ${t.color}`} /> {t.label}
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label={allDay ? 'Data' : 'Início'}
                type={allDay ? 'date' : 'datetime-local'}
                error={errors.startAt?.message}
                {...register('startAt')}
              />
              <Input
                label={allDay ? 'Até (opcional)' : 'Fim (opcional)'}
                type={allDay ? 'date' : 'datetime-local'}
                error={errors.endAt?.message}
                {...register('endAt')}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                {...register('allDay')}
              />
              Dia inteiro
            </label>

            <Input
              label="Local"
              placeholder="Endereço ou local do evento"
              error={errors.location?.message}
              {...register('location')}
            />

            <Input
              label="Descrição"
              placeholder="Detalhes do evento (opcional)"
              error={errors.description?.message}
              {...register('description')}
            />

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Inspeção relacionada (opcional)</label>
              <Select
                value={watch('inspectionId') || undefined}
                onValueChange={(value) => setValue('inspectionId', value === 'none' ? '' : value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Nenhuma" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhuma</SelectItem>
                  {inspections.map((i: any) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="gap-2">
              {isEdit && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={submitting}
                >
                  Excluir
                </Button>
              )}
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={submitting}>
                  Cancelar
                </Button>
              </DialogClose>
              <Button type="submit" variant="gradient" disabled={submitting}>
                {submitting ? 'Salvando…' : isEdit ? 'Salvar' : 'Criar Evento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Excluir evento"
        description="Tem certeza que deseja excluir este evento? Esta ação não pode ser desfeita."
        variant="destructive"
        confirmLabel="Excluir"
        onConfirm={onDelete}
        loading={deleteEvent.isPending}
      />
    </>
  );
}
