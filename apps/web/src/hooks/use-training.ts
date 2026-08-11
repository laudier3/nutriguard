'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { trainingApi } from '@/lib/api-services';
import { toast } from 'sonner';

// Courses
export function useCourses(params?: any) {
  return useQuery({
    queryKey: ['training', 'courses', params],
    queryFn: async () => {
      const { data } = await trainingApi.getCourses(params);
      return data;
    },
  });
}

export function useCourse(id: string) {
  return useQuery({
    queryKey: ['training', 'courses', id],
    queryFn: async () => {
      const { data } = await trainingApi.getCourseById(id);
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await trainingApi.createCourse(body);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training', 'courses'] });
      toast.success('Curso criado com sucesso!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao criar curso');
    },
  });
}

export function useUpdateCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: any) => {
      const { data } = await trainingApi.updateCourse(id, body);
      return data;
    },
    onSuccess: (_: any, v: any) => {
      qc.invalidateQueries({ queryKey: ['training', 'courses'] });
      qc.invalidateQueries({ queryKey: ['training', 'courses', v.id] });
      toast.success('Curso atualizado!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao atualizar curso');
    },
  });
}

export function useDeleteCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await trainingApi.deleteCourse(id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training', 'courses'] });
      toast.success('Curso removido!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao remover curso');
    },
  });
}

export function usePublishCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await trainingApi.publishCourse(id);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training', 'courses'] });
      toast.success('Curso publicado!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao publicar curso');
    },
  });
}

// Enrollments
export function useEnrollments(params?: any) {
  return useQuery({
    queryKey: ['training', 'enrollments', params],
    queryFn: async () => {
      const { data } = await trainingApi.getEnrollments(params);
      return data;
    },
  });
}

export function useEnrollInCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ courseId, ...body }: any) => {
      const { data } = await trainingApi.enroll(courseId, body);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training', 'enrollments'] });
      toast.success('Inscrição realizada!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao se inscrever');
    },
  });
}

export function useUpdateProgress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ enrollmentId, ...body }: any) => {
      const { data } = await trainingApi.updateProgress(enrollmentId, body);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training', 'enrollments'] });
      toast.success('Progresso atualizado!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao atualizar progresso');
    },
  });
}

// Modules
export function useAddModule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ courseId, ...body }: any) => {
      const { data } = await trainingApi.addModule(courseId, body);
      return data;
    },
    onSuccess: (_: any, v: any) => {
      qc.invalidateQueries({ queryKey: ['training', 'courses', v.courseId] });
      toast.success('Módulo adicionado!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao adicionar módulo');
    },
  });
}

export function useUpdateModule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ courseId, moduleId, ...body }: any) => {
      const { data } = await trainingApi.updateModule(courseId, moduleId, body);
      return data;
    },
    onSuccess: (_: any, v: any) => {
      qc.invalidateQueries({ queryKey: ['training', 'courses', v.courseId] });
      toast.success('Módulo atualizado!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao atualizar módulo');
    },
  });
}

export function useDeleteModule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ courseId, moduleId }: any) => {
      await trainingApi.deleteModule(courseId, moduleId);
    },
    onSuccess: (_: any, v: any) => {
      qc.invalidateQueries({ queryKey: ['training', 'courses', v.courseId] });
      toast.success('Módulo removido!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao remover módulo');
    },
  });
}

// Certificates
export function useCertificates(params?: any) {
  return useQuery({
    queryKey: ['training', 'certificates', params],
    queryFn: async () => {
      const { data } = await trainingApi.getCertificates(params);
      return data;
    },
  });
}

export function useSubmitQuiz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ moduleId, ...body }: any) => {
      const { data } = await trainingApi.submitQuiz(moduleId, body);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training'] });
      toast.success('Quiz enviado!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao enviar quiz');
    },
  });
}
