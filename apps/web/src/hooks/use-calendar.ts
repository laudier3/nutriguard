'use client';

import { useQuery } from '@tanstack/react-query';
import { inspectionsApi } from '@/lib/api-services';

export interface CalendarInspection {
  id: string;
  title: string;
  description?: string | null;
  scheduledAt: string;
  status: string;
  locationAddress?: string | null;
  client?: { id: string; name: string } | null;
  checklist?: { id: string; name: string } | null;
}

/** Inspeções agendadas no intervalo [from, to) para a agenda */
export function useCalendar(from: string, to: string) {
  return useQuery({
    queryKey: ['inspections', 'calendar', from, to],
    queryFn: async () => {
      const { data } = await inspectionsApi.calendar({ from, to });
      return data as CalendarInspection[];
    },
  });
}
