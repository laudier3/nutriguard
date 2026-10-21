/**
 * Labels, ícones e estilos do módulo de feedback — compartilhados entre
 * o widget, o portal, "Meus feedbacks" e o painel administrativo.
 */

import {
  Lightbulb, Bug, Frown, Heart, type LucideIcon,
} from 'lucide-react';

export const FEEDBACK_CATEGORY_LABELS: Record<string, string> = {
  SUGGESTION: 'Sugestão',
  BUG: 'Bug',
  COMPLAINT: 'Reclamação',
  PRAISE: 'Elogio',
};

export const FEEDBACK_CATEGORY_ICONS: Record<string, LucideIcon> = {
  SUGGESTION: Lightbulb,
  BUG: Bug,
  COMPLAINT: Frown,
  PRAISE: Heart,
};

export const FEEDBACK_PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};

export const FEEDBACK_STATUS_LABELS: Record<string, string> = {
  RECEIVED: 'Recebido',
  IN_ANALYSIS: 'Em análise',
  PLANNED: 'Planejado',
  IN_DEVELOPMENT: 'Em desenvolvimento',
  COMPLETED: 'Concluído',
  REJECTED: 'Recusado',
};

/** Variante do Badge (ui/badge.tsx) por status. */
export const FEEDBACK_STATUS_VARIANTS: Record<string, 'default' | 'secondary' | 'info' | 'warning' | 'success' | 'destructive'> = {
  RECEIVED: 'info',
  IN_ANALYSIS: 'warning',
  PLANNED: 'secondary',
  IN_DEVELOPMENT: 'default',
  COMPLETED: 'success',
  REJECTED: 'destructive',
};

/** Variante do Badge por prioridade. */
export const FEEDBACK_PRIORITY_VARIANTS: Record<string, 'secondary' | 'info' | 'warning' | 'destructive'> = {
  LOW: 'secondary',
  MEDIUM: 'info',
  HIGH: 'warning',
  URGENT: 'destructive',
};

export const FEEDBACK_STATUS_ORDER = [
  'RECEIVED',
  'IN_ANALYSIS',
  'PLANNED',
  'IN_DEVELOPMENT',
  'COMPLETED',
  'REJECTED',
];
