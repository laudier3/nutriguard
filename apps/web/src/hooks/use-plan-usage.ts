'use client';

import { useQuery } from '@tanstack/react-query';
import { subscriptionsApi } from '@/lib/api-services';

export interface PlanUsage {
  users?: { current: number; max: number | null };
  clients?: { current: number; max: number | null };
  checklists?: { current: number; max: number | null };
  inspections?: { current: number; max: number | null };
  recipes?: { current: number; max: number | null };
  companies?: { current: number; max: number | null };
  storage?: { current: number; max: number | null };
  plan?: { current: number; max: null; plan: { id: string; name: string; slug: string; plan: string; features: any } };
}

export function usePlanUsage() {
  return useQuery<PlanUsage>({
    queryKey: ['plan-usage'],
    queryFn: async () => {
      const { data } = await subscriptionsApi.getUsage();
      return data;
    },
    staleTime: 60_000, // 1 min cache
    refetchOnWindowFocus: true,
  });
}
