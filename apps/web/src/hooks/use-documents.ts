'use client';

import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { documentsApi } from '@/lib/api-services';
import { toast } from 'sonner';
import type { DocumentsResponse } from '@/lib/document-types';

export interface DocumentsParams {
  search?: string;
  type?: string;
  status?: string;
  category?: string;
  page?: number;
  limit?: number;
}

export function useDocuments(params?: DocumentsParams) {
  return useQuery<DocumentsResponse>({
    queryKey: ['documents', params],
    queryFn: async () => {
      const { data } = await documentsApi.getAll(params);
      return data;
    },
    placeholderData: keepPreviousData, // troca de aba/página sem flash de loading
  });
}

export function useCreateDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await documentsApi.create(body);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents'] }); // prefixo → invalida todas as variantes
      toast.success('Documento criado com sucesso!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao criar documento');
    },
  });
}
