'use client';

import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { sheetsApi } from '@/lib/api-services';
import { toast } from 'sonner';
import type {
  SheetsResponse, SheetDetail, SheetTemplate, SheetShare, SheetVersionInfo,
  SheetMeta, SheetContent, SheetVerifyResult,
} from '@/lib/sheet-types';

// ─────────────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────────────

export interface SheetsParams {
  search?: string;
  category?: string;
  status?: string;
  templateId?: string;
  clientId?: string;
  referenceFrom?: string;
  referenceTo?: string;
  page?: number;
  limit?: number;
}

export function useSheets(params?: SheetsParams) {
  return useQuery<SheetsResponse>({
    queryKey: ['sheets', params],
    queryFn: async () => {
      const { data } = await sheetsApi.getAll(params);
      return data;
    },
    placeholderData: keepPreviousData,
  });
}

export function useSheetTemplates() {
  return useQuery<{ categories: { id: string; label: string }[]; templates: SheetTemplate[] }>({
    queryKey: ['sheets', 'templates'],
    queryFn: async () => {
      const { data } = await sheetsApi.getTemplates();
      return data;
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useSheet(id: string | undefined) {
  return useQuery<SheetDetail>({
    queryKey: ['sheets', id],
    queryFn: async () => {
      const { data } = await sheetsApi.getById(id!);
      return data;
    },
    enabled: !!id,
  });
}

/** Verificação pré-exportação: linhas esperadas × existentes + pendências. */
export function useVerifySheet(id: string | undefined) {
  return useQuery<SheetVerifyResult>({
    queryKey: ['sheets', id, 'verify'],
    queryFn: async () => {
      const { data } = await sheetsApi.verify(id!);
      return data;
    },
    enabled: !!id,
  });
}

export function useSheetVersions(id: string) {
  return useQuery<{ data: SheetVersionInfo[] }>({
    queryKey: ['sheets', id, 'versions'],
    queryFn: async () => {
      const { data } = await sheetsApi.getVersions(id);
      return data;
    },
  });
}

export function useSheetShares(id: string) {
  return useQuery<{ data: SheetShare[] }>({
    queryKey: ['sheets', id, 'shares'],
    queryFn: async () => {
      const { data } = await sheetsApi.listShares(id);
      return data;
    },
  });
}

// ─────────────────────────────────────────────────────────────────────
// Mutations
// ─────────────────────────────────────────────────────────────────────

function useSheetMutation<T>(
  fn: (args: T) => Promise<any>,
  id: string,
  successMessage?: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['sheets'] });
      if (successMessage) toast.success(successMessage);
      return result;
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro na operação');
    },
  });
}

export function useGenerateSheet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await sheetsApi.generate(body);
      return data as SheetDetail;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets'] });
      toast.success('Planilha gerada com sucesso!');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao gerar planilha');
    },
  });
}

/** Autosave: atualiza células sem criar versão. */
export function useUpdateSheetCells(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (updates: { address: string; value: unknown }[]) => {
      const { data } = await sheetsApi.updateCells(id, updates);
      return data as { content: SheetContent; meta: SheetMeta };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets', id] });
      qc.invalidateQueries({ queryKey: ['sheets'] });
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao salvar alterações');
    },
  });
}

/** Preenchimento automático: data do período, responsável e limites legais. */
export function useAutofillSheet(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await sheetsApi.autofill(id);
      return data as {
        content: SheetContent;
        meta: SheetMeta;
        filled: { address: string; value: unknown }[];
        skipped: { address: string; reason: string }[];
        pending: { address: string; reason: string }[];
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets', id] });
      qc.invalidateQueries({ queryKey: ['sheets'] });
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao preencher automaticamente');
    },
  });
}

/** Copiar linha anterior: propaga valores reais digitados para linhas vazias. */
export function useFillDownSheet(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (table: string) => {
      const { data } = await sheetsApi.fillDown(id, table);
      return data as {
        content: SheetContent;
        meta: SheetMeta;
        filled: { address: string; value: unknown }[];
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets', id] });
      qc.invalidateQueries({ queryKey: ['sheets'] });
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao copiar linha anterior');
    },
  });
}

export function useSaveSheet(id: string) {
  return useSheetMutation(
    (body: { changes?: string } | undefined) => sheetsApi.save(id, body ?? {}),
    id,
    'Planilha salva — nova versão registrada.',
  );
}

export function useAddRows(id: string) {
  return useSheetMutation(
    (args: { table: string; count?: number }) => sheetsApi.addRows(id, args.table, args.count ?? 1),
    id,
  );
}

export function useRemoveRow(id: string) {
  return useSheetMutation(
    (args: { table: string; rowIndex: number }) => sheetsApi.removeRow(id, args.table, args.rowIndex),
    id,
  );
}

export function useUpdateSheetMeta(id: string) {
  return useSheetMutation((body: any) => sheetsApi.updateMeta(id, body), id);
}

export function useCloseSheet(id: string) {
  return useSheetMutation(() => sheetsApi.close(id), id, 'Planilha encerrada e travada para edição.');
}

export function useReopenSheet(id: string) {
  return useSheetMutation(() => sheetsApi.reopen(id), id, 'Planilha reaberta.');
}

export function useArchiveSheet(id: string) {
  return useSheetMutation(() => sheetsApi.archive(id), id, 'Planilha arquivada.');
}

export function useDeleteSheet(id: string) {
  return useSheetMutation(
    () => sheetsApi.remove(id),
    id,
    'Planilha apagada definitivamente.',
  );
}

export function useDuplicateSheet(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: any) => {
      const { data } = await sheetsApi.duplicate(id, body);
      return data as SheetDetail;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets'] });
      toast.success('Planilha duplicada para o novo período.');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao duplicar');
    },
  });
}

export function useRestoreVersion(id: string) {
  return useSheetMutation(
    (version: number) => sheetsApi.restoreVersion(id, version),
    id,
    'Versão restaurada.',
  );
}

export function useCreateShare(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { role: 'VIEW' | 'EDIT'; expiresAt?: string }) => {
      const { data } = await sheetsApi.createShare(id, body);
      return data as SheetShare;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets', id, 'shares'] });
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao criar link');
    },
  });
}

export function useRevokeShare(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (shareId: string) => {
      const { data } = await sheetsApi.revokeShare(id, shareId);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sheets', id, 'shares'] });
      toast.success('Link revogado.');
    },
    onError: (e: any) => {
      toast.error(e?.response?.data?.message || 'Erro ao revogar link');
    },
  });
}

/** Exporta e baixa o arquivo no navegador. */
export async function downloadSheetExport(id: string, format: 'xlsx' | 'pdf' | 'csv') {
  const res = await sheetsApi.export(id, format);
  const blob = new Blob([res.data], { type: String(res.headers['content-type'] ?? 'application/octet-stream') });
  const disposition: string = res.headers['content-disposition'] ?? '';
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/);
  const filename = match ? decodeURIComponent(match[1]) : `planilha.${format}`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
