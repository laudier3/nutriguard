'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface MonthlyInspections {
  /** Bucket no formato YYYY-MM */
  month: string;
  completed: number;
  scheduled: number;
}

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
  monthly?: MonthlyInspections[];
  /** Item 8: distribuição real de scores (buckets) e PDFs gerados (item 6). */
  scoreDistribution?: { name: string; value: number }[];
  reportsGenerated?: number;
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
