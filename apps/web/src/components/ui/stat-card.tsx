import { cn } from '@/lib/utils';
import { type LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon: LucideIcon;
  trend?: { value: string; positive: boolean };
  variant?: 'default' | 'success' | 'warning' | 'destructive' | 'info';
  className?: string;
}

const variantStyles = {
  default: { iconBg: 'bg-primary/10', iconColor: 'text-primary', trend: 'text-success' },
  success: { iconBg: 'bg-success/10', iconColor: 'text-success', trend: 'text-success' },
  warning: { iconBg: 'bg-warning/10', iconColor: 'text-warning', trend: 'text-warning' },
  destructive: { iconBg: 'bg-destructive/10', iconColor: 'text-destructive', trend: 'text-destructive' },
  info: { iconBg: 'bg-info/10', iconColor: 'text-info', trend: 'text-info' },
};

export function StatCard({ label, value, description, icon: Icon, trend, variant = 'default', className }: StatCardProps) {
  const styles = variantStyles[variant];

  return (
    <div className={cn('rounded-xl border border-border bg-card p-6 hover:shadow-md transition-all duration-200', className)}>
      <div className="flex items-center justify-between mb-4">
        <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl', styles.iconBg)}>
          <Icon className={cn('h-6 w-6', styles.iconColor)} />
        </div>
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
