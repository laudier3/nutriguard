'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface DashboardStats {
  totalClients?: number;
  clientsGrowth?: number;
  thisMonth?: number;
  completionRate?: number;
  avgScore?: number;
  total?: number;
  completed?: number;
  pending?: number;
  revenue?: number;
  expenses?: number;
}

interface DashboardData {
  stats: DashboardStats | null;
  recentInspections: any[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useDashboard(): DashboardData {
  const { data: statsData, isLoading: statsLoading, error: statsError } = useQuery({
    queryKey: ['inspections', 'stats'],
    queryFn: async () => {
      const { data } = await api.get('/inspections/stats');
      return data;
    },
  });

  const { data: inspectionsData, isLoading: inspLoading, error: inspError, refetch } = useQuery({
    queryKey: ['inspections', 'recent'],
    queryFn: async () => {
      const { data } = await api.get('/inspections', { params: { limit: 5 } });
      return data?.data || [];
    },
  });

  return {
    stats: statsData || null,
    recentInspections: inspectionsData || [],
    isLoading: statsLoading || inspLoading,
    error: (statsError || inspError) as Error | null,
    refetch,
  };
}
