'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { inventoryApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useInventory(params?: any) {
  return useQuery({
    queryKey: ['inventory', params],
    queryFn: async () => { const { data } = await inventoryApi.getAll(params); return data; },
  });
}

export function useInventoryItem(id: string) {
  return useQuery({
    queryKey: ['inventory', id],
    queryFn: async () => { const { data } = await inventoryApi.getById(id); return data; },
    enabled: !!id,
  });
}

export function useCreateInventoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: any) => { const { data } = await inventoryApi.create(body); return data; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); toast.success('Item criado!'); },
    onError: (e: any) => { toast.error(e?.response?.data?.message || 'Erro ao criar item'); },
  });
}

export function useUpdateInventoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: any) => { const { data } = await inventoryApi.update(id, body); return data; },
    onSuccess: (_: any, v: any) => { qc.invalidateQueries({ queryKey: ['inventory'] }); qc.invalidateQueries({ queryKey: ['inventory', v.id] }); toast.success('Item atualizado!'); },
    onError: (e: any) => { toast.error(e?.response?.data?.message || 'Erro ao atualizar'); },
  });
}

export function useDeleteInventoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await inventoryApi.delete(id); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); toast.success('Item removido!'); },
    onError: (e: any) => { toast.error(e?.response?.data?.message || 'Erro ao remover'); },
  });
}
