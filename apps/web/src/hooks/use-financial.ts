'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financialApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useFinancialTransactions(params?: any) {
  return useQuery({
    queryKey: ['financial', 'transactions', params],
    queryFn: async () => {
      const { data } = await financialApi.getAll(params);
      return data?.data || data || [];
    },
  });
}

export function useCashFlow() {
  return useQuery({
    queryKey: ['financial', 'cashFlow'],
    queryFn: async () => {
      const { data } = await financialApi.getCashFlow();
      return data;
    },
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await financialApi.create(body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financial'] });
      toast.success('Transação criada com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao criar transação');
    },
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...body }: any) => {
      const { data } = await financialApi.update(id, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financial'] });
      toast.success('Transação atualizada!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar transação');
    },
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await financialApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financial'] });
      toast.success('Transação excluída!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao excluir transação');
    },
  });
}
