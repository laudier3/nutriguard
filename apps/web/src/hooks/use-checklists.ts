'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { checklistsApi } from '@/lib/api-services';
import { toast } from 'sonner';

export function useChecklists(params?: any) {
  return useQuery({
    queryKey: ['checklists', params],
    queryFn: async () => {
      const { data } = await checklistsApi.getAll(params);
      return data;
    },
  });
}

export function useChecklist(id: string) {
  return useQuery({
    queryKey: ['checklists', id],
    queryFn: async () => {
      const { data } = await checklistsApi.getById(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateChecklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await checklistsApi.create(body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] });
      toast.success('Checklist criado com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao criar checklist');
    },
  });
}

export function useUpdateChecklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...body }: any) => {
      const { data } = await checklistsApi.update(id, body);
      return data;
    },
    onSuccess: (_: any, variables: any) => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] });
      queryClient.invalidateQueries({ queryKey: ['checklists', variables.id] });
      toast.success('Checklist atualizado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar checklist');
    },
  });
}

export function useDeleteChecklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await checklistsApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] });
      toast.success('Checklist excluído!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao excluir checklist');
    },
  });
}

export function useDuplicateChecklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await checklistsApi.duplicate(id);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] });
      toast.success('Checklist duplicado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao duplicar checklist');
    },
  });
}

export function usePublishChecklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await checklistsApi.publish(id);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] });
      toast.success('Checklist publicado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao publicar checklist');
    },
  });
}

export function useArchiveChecklist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await checklistsApi.archive(id);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] });
      toast.success('Checklist arquivado!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao arquivar checklist');
    },
  });
}

// ===================================================================
// SECTIONS
// ===================================================================

export function useAddSection(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await checklistsApi.addSection(checklistId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
      toast.success('Seção adicionada!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao adicionar seção');
    },
  });
}

export function useUpdateSection(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sectionId, ...body }: any) => {
      const { data } = await checklistsApi.updateSection(checklistId, sectionId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar seção');
    },
  });
}

export function useDeleteSection(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (sectionId: string) => {
      await checklistsApi.deleteSection(checklistId, sectionId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
      toast.success('Seção removida!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao remover seção');
    },
  });
}

// ===================================================================
// QUESTIONS
// ===================================================================

export function useAddQuestion(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sectionId, ...body }: any) => {
      const { data } = await checklistsApi.addQuestion(checklistId, sectionId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
      toast.success('Pergunta adicionada!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao adicionar pergunta');
    },
  });
}

export function useUpdateQuestion(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sectionId, questionId, ...body }: any) => {
      const { data } = await checklistsApi.updateQuestion(checklistId, sectionId, questionId, body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar pergunta');
    },
  });
}

export function useDeleteQuestion(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sectionId, questionId }: { sectionId: string; questionId: string }) => {
      await checklistsApi.deleteQuestion(checklistId, sectionId, questionId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
      toast.success('Pergunta removida!');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao remover pergunta');
    },
  });
}

export function useReorderQuestions(checklistId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sectionId, questionIds }: { sectionId: string; questionIds: string[] }) => {
      const { data } = await checklistsApi.reorderQuestions(checklistId, sectionId, { questionIds });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists', checklistId] });
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Erro ao reordenar perguntas');
    },
  });
}
