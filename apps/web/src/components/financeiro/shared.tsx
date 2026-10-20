'use client';

/**
 * Helpers de exibição do Meu Financeiro — rótulos, cores e datas em pt-BR.
 */

import { cn } from '@/lib/utils';

export const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  APPROVED: 'Aprovado',
  AUTHORIZED: 'Autorizado',
  IN_PROCESS: 'Em processamento',
  IN_MEDIATION: 'Em mediação',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado',
  REFUNDED: 'Reembolsado',
  CHARGED_BACK: 'Estornado',
  TRIALING: 'Período de teste',
  ACTIVE: 'Ativa',
  PAST_DUE: 'Em atraso',
  EXPIRED: 'Expirada',
};

export const STATUS_STYLES: Record<string, string> = {
  PENDING: 'bg-warning/10 text-warning border-warning/30',
  APPROVED: 'bg-success/10 text-success border-success/30',
  AUTHORIZED: 'bg-info/10 text-info border-info/30',
  IN_PROCESS: 'bg-info/10 text-info border-info/30',
  IN_MEDIATION: 'bg-warning/10 text-warning border-warning/30',
  REJECTED: 'bg-destructive/10 text-destructive border-destructive/30',
  CANCELLED: 'bg-muted text-muted-foreground border-border',
  REFUNDED: 'bg-primary/10 text-primary border-primary/30',
  CHARGED_BACK: 'bg-destructive/10 text-destructive border-destructive/30',
  TRIALING: 'bg-info/10 text-info border-info/30',
  ACTIVE: 'bg-success/10 text-success border-success/30',
  PAST_DUE: 'bg-destructive/10 text-destructive border-destructive/30',
  EXPIRED: 'bg-muted text-muted-foreground border-border',
};

export const METHOD_LABELS: Record<string, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão',
  BOLETO: 'Boleto',
  CASH: 'Dinheiro',
  TRANSFER: 'Transferência',
  OTHER: 'Outro',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        STATUS_STYLES[status] ?? 'bg-muted text-muted-foreground border-border',
        className,
      )}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function methodLabel(method: string | null | undefined): string {
  return METHOD_LABELS[method ?? ''] ?? method ?? '—';
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(date));
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}
