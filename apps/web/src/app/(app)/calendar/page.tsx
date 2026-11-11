'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Plus, Clock, MapPin,
  SearchCheck, CalendarDays,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useCalendar, type CalendarInspection } from '@/hooks/use-calendar';
import { useEvents, type CalendarEvent } from '@/hooks/use-events';
import { EventFormDialog, eventTypeStyle } from '@/components/shared/event-form-dialog';

const months = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Data local -> 'YYYY-MM-DD' (mesma chave usada pelas células do grid) */
function toDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

type AgendaEntry = (
  | { kind: 'inspection'; id: string; startAt: string; inspection: CalendarInspection }
  | { kind: 'event'; id: string; startAt: string; event: CalendarEvent }
);

export default function CalendarPage() {
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();

  const todayStr = toDateKey(today);

  // Uma janela só cobre o mês exibido + os próximos 30 dias (agenda lateral)
  const monthStart = new Date(currentYear, currentMonth, 1);
  const monthEnd = new Date(currentYear, currentMonth + 1, 1);
  const upcomingEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);
  const fetchFrom = monthStart < today ? monthStart : today;
  const fetchTo = monthEnd > upcomingEnd ? monthEnd : upcomingEnd;

  const { data: inspections = [], isLoading: inspectionsLoading } = useCalendar(
    toDateKey(fetchFrom),
    toDateKey(fetchTo),
  );
  const { data: events = [], isLoading: eventsLoading } = useEvents(
    toDateKey(fetchFrom),
    toDateKey(fetchTo),
  );
  const isLoading = inspectionsLoading || eventsLoading;

  // Lista unificada de inspeções + eventos, ordenada por início
  const agenda: AgendaEntry[] = [
    ...inspections.map((inspection) => ({
      kind: 'inspection' as const,
      id: `insp-${inspection.id}`,
      startAt: inspection.scheduledAt,
      inspection,
    })),
    ...events.map((event) => ({
      kind: 'event' as const,
      id: `event-${event.id}`,
      startAt: event.startAt,
      event,
    })),
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const goToToday = () => {
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    setSelectedDate(null);
  };

  const getDateString = (day: number) => {
    return `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  const getEntriesForDate = (dateStr: string) => {
    return agenda.filter((entry) => toDateKey(new Date(entry.startAt)) === dateStr);
  };

  const openNewEvent = () => {
    setEditingEvent(null);
    setDialogOpen(true);
  };

  const openEditEvent = (event: CalendarEvent) => {
    setEditingEvent(event);
    setDialogOpen(true);
  };

  // Sem data selecionada, a coluna mostra o dia de hoje
  const selectedDateEntries = getEntriesForDate(selectedDate ?? todayStr);
  const upcomingEntries = agenda
    .filter((entry) => toDateKey(new Date(entry.startAt)) > todayStr)
    .slice(0, 5);

  const EntryRow = ({ entry }: { entry: AgendaEntry }) => {
    if (entry.kind === 'event') {
      const event = entry.event;
      const style = eventTypeStyle(event.type);
      const Icon = style.icon;
      return (
        <button
          onClick={() => openEditEvent(event)}
          className="w-full text-left p-3 rounded-lg bg-muted/50 space-y-2 hover:bg-muted transition-colors"
        >
          <div className="flex items-start gap-2">
            <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0', style.bg)}>
              <Icon className={cn('h-4 w-4', style.color)} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{event.title}</p>
              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {event.allDay ? 'Dia inteiro' : formatTime(event.startAt)}
                </span>
                {event.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {event.location}
                  </span>
                )}
              </div>
            </div>
          </div>
        </button>
      );
    }

    const inspection = entry.inspection;
    return (
      <Link
        href={`/inspections/${inspection.id}`}
        className="block p-3 rounded-lg bg-muted/50 space-y-2 hover:bg-muted transition-colors"
      >
        <div className="flex items-start gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0 bg-blue-500/10">
            <SearchCheck className="h-4 w-4 text-blue-500" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{inspection.title}</p>
            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" /> {formatTime(inspection.scheduledAt)}
              </span>
              {inspection.locationAddress && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {inspection.locationAddress}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-foreground">Agenda</h1>
          <p className="text-muted-foreground mt-1">Gerencie seus compromissos e inspeções</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button variant="outline" size="sm" onClick={goToToday}>Hoje</Button>
          <Button variant="gradient" size="sm" onClick={openNewEvent}>
            <Plus className="h-4 w-4 mr-2" /> Novo Evento
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Calendar grid */}
        <div className="lg:col-span-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={prevMonth}>
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <CardTitle className="text-lg">
                  {months[currentMonth]} de {currentYear}
                </CardTitle>
                <Button variant="ghost" size="icon" onClick={nextMonth}>
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {/* Week day headers */}
              <div className="grid grid-cols-7 mb-2">
                {weekDays.map((day) => (
                  <div key={day} className="text-center text-xs font-semibold text-muted-foreground py-2">
                    {day}
                  </div>
                ))}
              </div>

              {/* Days grid */}
              <div className="grid grid-cols-7 gap-1">
                {/* Empty cells for offset */}
                {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                  <div key={`empty-${i}`} className="aspect-square" />
                ))}

                {/* Day cells */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const dateStr = getDateString(day);
                  const dayEntries = getEntriesForDate(dateStr);
                  const isToday = dateStr === todayStr;
                  const isSelected = dateStr === selectedDate;

                  return (
                    <button
                      key={day}
                      onClick={() => setSelectedDate(dateStr)}
                      className={cn(
                        'aspect-square flex flex-col items-center justify-center rounded-lg text-sm transition-all duration-200 relative',
                        isToday && 'bg-primary/10 font-bold text-primary',
                        isSelected && 'bg-primary text-primary-foreground shadow-lg',
                        !isToday && !isSelected && 'hover:bg-muted',
                      )}
                    >
                      <span className={cn(isToday && !isSelected && 'text-primary')}>{day}</span>
                      {dayEntries.length > 0 && (
                        <div className="flex gap-0.5 mt-0.5">
                          {dayEntries.slice(0, 3).map((_, i) => (
                            <div
                              key={i}
                              className={cn(
                                'w-1 h-1 rounded-full',
                                isSelected ? 'bg-white' : 'bg-primary',
                              )}
                            />
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Events sidebar */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {selectedDate
                  ? new Date(selectedDate + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
                  : 'Eventos do Dia'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <Skeleton key={i} variant="text" className="h-16" />
                  ))}
                </div>
              ) : selectedDateEntries.length === 0 ? (
                <div className="text-center py-8">
                  <CalendarDays className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {selectedDate ? 'Nenhum evento ou inspeção neste dia' : 'Nenhum evento ou inspeção hoje'}
                  </p>
                  <Button variant="link" size="sm" className="mt-2" onClick={openNewEvent}>
                    Criar evento
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedDateEntries.map((entry) => (
                    <EntryRow key={entry.id} entry={entry} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Upcoming events list */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">Próximos Eventos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} variant="text" className="h-10" />
                  ))}
                </div>
              ) : upcomingEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">Nada agendado nos próximos 30 dias</p>
              ) : (
                upcomingEntries.map((entry) => {
                  if (entry.kind === 'event') {
                    const event = entry.event;
                    const style = eventTypeStyle(event.type);
                    const Icon = style.icon;
                    return (
                      <button
                        key={entry.id}
                        onClick={() => openEditEvent(event)}
                        className="w-full flex items-center gap-3 text-left hover:bg-muted/50 rounded-lg p-1 -m-1 transition-colors"
                      >
                        <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0', style.bg)}>
                          <Icon className={cn('h-4 w-4', style.color)} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{event.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(event.startAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} · {event.allDay ? 'Dia inteiro' : formatTime(event.startAt)}
                          </p>
                        </div>
                      </button>
                    );
                  }
                  const inspection = entry.inspection;
                  return (
                    <Link
                      key={entry.id}
                      href={`/inspections/${inspection.id}`}
                      className="flex items-center gap-3 hover:bg-muted/50 rounded-lg p-1 -m-1 transition-colors"
                    >
                      <div className="flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0 bg-blue-500/10">
                        <SearchCheck className="h-4 w-4 text-blue-500" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{inspection.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(inspection.scheduledAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} · {formatTime(inspection.scheduledAt)}
                        </p>
                      </div>
                    </Link>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <EventFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        event={editingEvent}
        initialDate={selectedDate ? `${selectedDate}T09:00` : null}
      />
    </motion.div>
  );
}
