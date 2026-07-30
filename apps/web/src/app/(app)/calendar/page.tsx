'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Plus, Clock, MapPin,
  SearchCheck, Users, GraduationCap, CalendarDays,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const months = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Events mock
const events = [
  { date: '2026-07-28', title: 'Inspeção - Sabor & Arte', type: 'inspection', time: '09:00', location: 'Rua das Flores, 123' },
  { date: '2026-07-28', title: 'Reunião - Prefeitura', type: 'meeting', time: '14:00' },
  { date: '2026-07-29', title: 'Inspeção - Pão Dourado', type: 'inspection', time: '10:30', location: 'Av. Principal, 456' },
  { date: '2026-07-30', title: 'Treinamento BPF', type: 'training', time: '08:00' },
  { date: '2026-07-30', title: 'Visita - Bom Preço', type: 'visit', time: '14:00', location: 'Rua do Comércio, 789' },
  { date: '2026-07-31', title: 'Inspeção - Carnes Nobres', type: 'inspection', time: '09:00', location: 'Av. Brasil, 100' },
  { date: '2026-08-01', title: 'Relatório Mensal', type: 'report', time: 'Todo dia' },
];

const eventTypeStyles: Record<string, { icon: any; color: string; bg: string }> = {
  inspection: { icon: SearchCheck, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  meeting: { icon: Users, color: 'text-violet-500', bg: 'bg-violet-500/10' },
  training: { icon: GraduationCap, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  visit: { icon: MapPin, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  report: { icon: CalendarDays, color: 'text-rose-500', bg: 'bg-rose-500/10' },
};

export default function CalendarPage() {
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();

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
  };

  const getDateString = (day: number) => {
    return `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  const getEventsForDate = (dateStr: string) => {
    return events.filter((e) => e.date === dateStr);
  };

  const selectedDateEvents = selectedDate ? getEventsForDate(selectedDate) : [];
  const todayStr = getDateString(today.getDate());

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Agenda</h1>
          <p className="text-muted-foreground mt-1">Gerencie seus compromissos e inspeções</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={goToToday}>Hoje</Button>
          <Button variant="gradient" size="sm">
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
                  const dayEvents = getEventsForDate(dateStr);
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
                      {dayEvents.length > 0 && (
                        <div className="flex gap-0.5 mt-0.5">
                          {dayEvents.slice(0, 3).map((_, i) => (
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
              {selectedDateEvents.length === 0 ? (
                <div className="text-center py-8">
                  <CalendarDays className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {selectedDate ? 'Nenhum evento neste dia' : 'Selecione uma data'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedDateEvents.map((event, i) => {
                    const style = eventTypeStyles[event.type] || eventTypeStyles.report;
                    const Icon = style.icon;
                    return (
                      <div key={i} className="p-3 rounded-lg bg-muted/50 space-y-2">
                        <div className="flex items-start gap-2">
                          <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0', style.bg)}>
                            <Icon className={cn('h-4 w-4', style.color)} />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">{event.title}</p>
                            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" /> {event.time}
                              </span>
                              {event.location && (
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3" /> {event.location}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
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
              {events.slice(0, 5).map((event, i) => {
                const style = eventTypeStyles[event.type] || eventTypeStyles.report;
                const Icon = style.icon;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0', style.bg)}>
                      <Icon className={cn('h-4 w-4', style.color)} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{event.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(event.date + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} · {event.time}
                      </p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
