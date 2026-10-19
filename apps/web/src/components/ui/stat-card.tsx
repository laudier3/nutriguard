'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon: LucideIcon;
  trend?: { value: string; positive: boolean };
  variant?: 'default' | 'success' | 'warning' | 'destructive' | 'info';
  className?: string;
  /** Celular: mostra só o ícone; tocar estende o conteúdo */
  collapsible?: boolean;
}

const variantStyles = {
  default: { iconBg: 'bg-primary/10', iconColor: 'text-primary', trend: 'text-success' },
  success: { iconBg: 'bg-success/10', iconColor: 'text-success', trend: 'text-success' },
  warning: { iconBg: 'bg-warning/10', iconColor: 'text-warning', trend: 'text-warning' },
  destructive: { iconBg: 'bg-destructive/10', iconColor: 'text-destructive', trend: 'text-destructive' },
  info: { iconBg: 'bg-info/10', iconColor: 'text-info', trend: 'text-info' },
};

export function StatCard({
  label,
  value,
  description,
  icon: Icon,
  trend,
  variant = 'default',
  className,
  collapsible = false,
}: StatCardProps) {
  const [expanded, setExpanded] = useState(false);
  const styles = variantStyles[variant];

  const chip = (
    <span className={cn('flex items-center justify-center w-12 h-12 rounded-xl', styles.iconBg)}>
      <Icon className={cn('h-6 w-6', styles.iconColor)} />
    </span>
  );

  const detalhes = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-3xl font-bold text-foreground">{value}</p>
        {trend && (
          <span className={cn('flex items-center gap-1 text-sm font-medium', trend.positive ? 'text-success' : 'text-destructive')}>
            {trend.value}
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground mt-1">{label}</p>
      {description && <p className="text-xs text-muted-foreground mt-2">{description}</p>}
    </>
  );

  if (!collapsible) {
    return (
      <div className={cn('rounded-xl border border-border bg-card p-6 hover:shadow-md transition-all duration-200', className)}>
        <div className="flex items-center justify-between mb-4">
          {chip}
          {trend && (
            <span className={cn('flex items-center gap-1 text-sm font-medium', trend.positive ? 'text-success' : 'text-destructive')}>
              {trend.value}
            </span>
          )}
        </div>
        <p className="text-3xl font-bold text-foreground">{value}</p>
        <p className="text-sm text-muted-foreground mt-1">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-2">{description}</p>}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card transition-all duration-200',
        expanded && 'col-span-4 sm:col-span-1 xl:col-span-1',
        className,
      )}
    >
      {/* Celular: cabeçalho com só o ícone — tocar estende o conteúdo */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={`${label}: ${value}`}
        className="sm:hidden w-full flex items-center justify-center gap-1.5 p-2.5 rounded-xl hover:bg-muted/40 transition-colors"
      >
        {chip}
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
            expanded && 'rotate-180',
          )}
        />
      </button>

      {/* Conteúdo estendido (celular) */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="sm:hidden overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1">{detalhes}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop/tablet: conteúdo completo como antes */}
      <div className="hidden sm:block p-6 hover:shadow-md">
        <div className="flex items-center justify-between mb-4">
          {chip}
          {trend && (
            <span className={cn('flex items-center gap-1 text-sm font-medium', trend.positive ? 'text-success' : 'text-destructive')}>
              {trend.value}
            </span>
          )}
        </div>
        <p className="text-3xl font-bold text-foreground">{value}</p>
        <p className="text-sm text-muted-foreground mt-1">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-2">{description}</p>}
      </div>
    </div>
  );
}
