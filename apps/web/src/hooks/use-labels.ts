'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { labelsApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useLabels(params?: any) {
  return useQuery({
    queryKey: ['labels', params],
    queryFn: async () => {
      const { data } = await labelsApi.getAll(params);
      return data;
    },
  });
}

export function useLabel(id: string) {
  return useQuery({
    queryKey: ['labels', id],
    queryFn: async () => {
      const { data } = await labelsApi.getById(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await labelsApi.create(body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      toast.success('Rótulo criado com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao criar rótulo');
    },
  });
}

export function useUpdateLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...body }: any) => {
      const { data } = await labelsApi.update(id, body);
      return data;
    },
    onSuccess: (_: any, variables: any) => {
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      queryClient.invalidateQueries({ queryKey: ['labels', variables.id] });
      toast.success('Rótulo atualizado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar rótulo');
    },
  });
}

export function useDeleteLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await labelsApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      toast.success('Rótulo removido!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao remover rótulo');
    },
  });
}
