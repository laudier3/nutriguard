'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clientsApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useClients(params?: any) {
  return useQuery({
    queryKey: ['clients', params],
    queryFn: async () => {
      const { data } = await clientsApi.getAll(params);
      return data;
    },
  });
}

export function useClient(id: string) {
  return useQuery({
    queryKey: ['clients', id],
    queryFn: async () => {
      const { data } = await clientsApi.getById(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useClientStats() {
  return useQuery({
    queryKey: ['clients', 'stats'],
    queryFn: async () => {
      const { data } = await clientsApi.getStats();
      return data;
    },
  });
}

export function useCreateClient(options?: { suppressErrorToast?: boolean }) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await clientsApi.create(body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Cliente criado com sucesso!');
    },
    onError: (error: any) => {
      // Página /clients/new trata o erro (inclusive o fluxo offline com
      // toast próprio) quando suppressErrorToast está ativo.
      if (!options?.suppressErrorToast) {
        toast.error(error?.response?.data?.message || 'Erro ao criar cliente');
      }
    },
  });
}

export function useUpdateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...body }: any) => {
      const { data } = await clientsApi.update(id, body);
      return data;
    },
    onSuccess: (_: any, variables: any) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['clients', variables.id] });
      toast.success('Cliente atualizado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar cliente');
    },
  });
}

export function useDeleteClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await clientsApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Cliente excluído!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao excluir cliente');
    },
  });
}

// ===================================================================
// HISTORY & FILES
// ===================================================================

export function useClientHistory(id: string) {
  return useQuery({
    queryKey: ['clients', id, 'history'],
    queryFn: async () => {
      const { data } = await clientsApi.getHistory(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useClientActionPlans(id: string) {
  return useQuery({
    queryKey: ['clients', id, 'action-plans'],
    queryFn: async () => {
      const { data } = await clientsApi.getActionPlans(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useClientFiles(id: string) {
  return useQuery({
    queryKey: ['clients', id, 'files'],
    queryFn: async () => {
      const { data } = await clientsApi.getFiles(id);
      return data;
    },
    enabled: !!id,
  });
}

// ===================================================================
// CONTACTS MUTATIONS
// ===================================================================

export function useAddContact(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await clientsApi.addContact(clientId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId] });
      toast.success('Contato adicionado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao adicionar contato');
    },
  });
}

export function useUpdateContact(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ contactId, ...body }: any) => {
      const { data } = await clientsApi.updateContact(clientId, contactId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId] });
      toast.success('Contato atualizado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar contato');
    },
  });
}

export function useDeleteContact(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (contactId: string) => {
      await clientsApi.deleteContact(clientId, contactId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId] });
      toast.success('Contato removido!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao remover contato');
    },
  });
}

// ===================================================================
// FILES MUTATIONS
// ===================================================================

export function useAddFile(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await clientsApi.addFile(clientId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId, 'files'] });
      toast.success('Arquivo adicionado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao adicionar arquivo');
    },
  });
}

export function useDeleteFile(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (fileId: string) => {
      await clientsApi.deleteFile(clientId, fileId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId, 'files'] });
      toast.success('Arquivo removido!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao remover arquivo');
    },
  });
}

// ===================================================================
// CHECKLISTS
// ===================================================================

export function useClientChecklists(clientId: string) {
  return useQuery({
    queryKey: ['clients', clientId, 'checklists'],
    queryFn: async () => {
      const { data } = await clientsApi.getChecklists(clientId);
      return data;
    },
    enabled: !!clientId,
  });
}

export function useAssignChecklist(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (checklistId: string) => {
      const { data } = await clientsApi.assignChecklist(clientId, checklistId);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId] });
      queryClient.invalidateQueries({ queryKey: ['clients', clientId, 'checklists'] });
      toast.success('Checklist vinculado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao vincular checklist');
    },
  });
}

export function useRemoveChecklist(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (checklistId: string) => {
      await clientsApi.removeChecklist(clientId, checklistId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', clientId] });
      queryClient.invalidateQueries({ queryKey: ['clients', clientId, 'checklists'] });
      toast.success('Checklist desvinculado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao desvincular checklist');
    },
  });
}
