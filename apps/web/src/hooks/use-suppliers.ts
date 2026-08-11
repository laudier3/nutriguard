'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { suppliersApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useSuppliers(params?: any) {
  return useQuery({
    queryKey: ['suppliers', params],
    queryFn: async () => {
      const { data } = await suppliersApi.getAll(params);
      return data;
    },
  });
}

export function useSupplier(id: string) {
  return useQuery({
    queryKey: ['suppliers', id],
    queryFn: async () => {
      const { data } = await suppliersApi.getById(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: any) => { const { data } = await suppliersApi.create(body); return data; },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['suppliers'] }); toast.success('Fornecedor criado!'); },
    onError: (error: any) => { toast.error(error?.response?.data?.message || 'Erro ao criar fornecedor'); },
  });
}

export function useUpdateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: any) => { const { data } = await suppliersApi.update(id, body); return data; },
    onSuccess: (_: any, v: any) => { queryClient.invalidateQueries({ queryKey: ['suppliers'] }); queryClient.invalidateQueries({ queryKey: ['suppliers', v.id] }); toast.success('Fornecedor atualizado!'); },
    onError: (error: any) => { toast.error(error?.response?.data?.message || 'Erro ao atualizar fornecedor'); },
  });
}

export function useDeleteSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await suppliersApi.delete(id); },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['suppliers'] }); toast.success('Fornecedor removido!'); },
    onError: (error: any) => { toast.error(error?.response?.data?.message || 'Erro ao remover fornecedor'); },
  });
}
