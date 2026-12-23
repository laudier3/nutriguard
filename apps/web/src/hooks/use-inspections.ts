'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { inspectionsApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useInspections(params?: any) {
  return useQuery({
    queryKey: ['inspections', params],
    queryFn: async () => {
      const { data } = await inspectionsApi.getAll(params);
      return data;
    },
  });
}

export function useInspection(id: string) {
  return useQuery({
    queryKey: ['inspections', id],
    queryFn: async () => {
      const { data } = await inspectionsApi.getById(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateInspection(options?: { suppressErrorToast?: boolean }) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await inspectionsApi.create(body);
      return data;
    },
    onSuccess: (_data: any, variables: any) => {
      queryClient.invalidateQueries({ queryKey: ['inspections'] });
      // Invalida cache do cliente para refletir nova inspeção na aba
      if (variables?.clientId) {
        queryClient.invalidateQueries({ queryKey: ['clients', variables.clientId] });
        queryClient.invalidateQueries({ queryKey: ['clients', variables.clientId, 'history'] });
      }
      toast.success('Inspeção criada com sucesso!');
    },
    onError: (error: any) => {
      // Página /inspections/new trata o erro (inclusive o fluxo offline
      // com toast próprio) quando suppressErrorToast está ativo.
      if (!options?.suppressErrorToast) {
        toast.error(error?.response?.data?.message || 'Erro ao criar inspeção');
      }
    },
  });
}

export function useUpdateInspection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...body }: any) => {
      const { data } = await inspectionsApi.update(id, body);
      return data;
    },
    onSuccess: (_: any, variables: any) => {
      queryClient.invalidateQueries({ queryKey: ['inspections'] });
      queryClient.invalidateQueries({ queryKey: ['inspections', variables.id] });
      // Invalida cache do cliente relacionado
      if (variables?.clientId) {
        queryClient.invalidateQueries({ queryKey: ['clients', variables.clientId] });
        queryClient.invalidateQueries({ queryKey: ['clients', variables.clientId, 'history'] });
      }
      toast.success('Inspeção atualizada com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar inspeção');
    },
  });
}

export function useDeleteInspection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await inspectionsApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inspections'] });
      // Força refresh de todas as páginas de cliente (pode ter inspeções)
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Inspeção excluída com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao excluir inspeção');
    },
  });
}

export function useCompleteInspection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await inspectionsApi.complete(id);
      return data;
    },
    onSuccess: (_: any, id: string) => {
      queryClient.invalidateQueries({ queryKey: ['inspections'] });
      queryClient.invalidateQueries({ queryKey: ['inspections', id] });
      queryClient.invalidateQueries({ queryKey: ['inspections', 'stats'] });
      // Força refresh das páginas de cliente (score pode ter mudado)
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Inspeção concluída!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao concluir inspeção');
    },
  });
}

export function useStartInspection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await inspectionsApi.start(id);
      return data;
    },
    onSuccess: (_: any, id: string) => {
      queryClient.invalidateQueries({ queryKey: ['inspections'] });
      queryClient.invalidateQueries({ queryKey: ['inspections', id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Inspeção iniciada!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao iniciar inspeção');
    },
  });
}
