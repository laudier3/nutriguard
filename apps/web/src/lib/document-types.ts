import {
  ClipboardList, BookOpen, FileText, File, GraduationCap, FileCheck,
  type LucideIcon,
} from 'lucide-react';
import type { BadgeProps } from '@/components/ui/badge';

export type DocumentType = 'POP' | 'MANUAL' | 'RECORD' | 'TECHNICAL_SHEET' | 'TRAINING' | 'OTHER';

export const DOCUMENT_TYPES: DocumentType[] = ['POP', 'MANUAL', 'RECORD', 'TECHNICAL_SHEET', 'TRAINING', 'OTHER'];

export const docTypeStyles: Record<DocumentType, { icon: LucideIcon; label: string; color: string; bg: string }> = {
  POP: { icon: ClipboardList, label: 'POP', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  MANUAL: { icon: BookOpen, label: 'Manual', color: 'text-violet-500', bg: 'bg-violet-500/10' },
  RECORD: { icon: FileText, label: 'Registro', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  TECHNICAL_SHEET: { icon: File, label: 'Ficha Técnica', color: 'text-amber-500', bg: 'bg-amber-500/10' },
  TRAINING: { icon: GraduationCap, label: 'Treinamento', color: 'text-rose-500', bg: 'bg-rose-500/10' },
  OTHER: { icon: FileCheck, label: 'Outro', color: 'text-muted-foreground', bg: 'bg-muted' },
};

const DOCUMENT_STATUS_LABELS: Record<string, { label: string; variant: BadgeProps['variant'] }> = {
  active: { label: 'Ativo', variant: 'success' },
  draft: { label: 'Rascunho', variant: 'warning' },
  expiring: { label: 'Vencendo', variant: 'destructive' },
};

export function documentStatusBadge(status: string): { label: string; variant: BadgeProps['variant'] } {
  return DOCUMENT_STATUS_LABELS[status] ?? { label: status, variant: 'secondary' };
}

export interface DocumentListItem {
  id: string;
  title: string;
  type: DocumentType;
  description?: string | null;
  version: number;
  status: string;
  category?: string | null;
  validUntil?: string | null;
  updatedAt: string;
  createdBy?: { id: string; name: string } | null;
  versions: { id: string; version: number }[];
  _count: { versions: number; signatures: number };
}

export interface DocumentsResponse {
  data: DocumentListItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
