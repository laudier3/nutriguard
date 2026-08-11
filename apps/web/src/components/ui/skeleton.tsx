import { cn } from '@/lib/utils';

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular' | 'card';
}

export function Skeleton({ className, variant = 'text', ...props }: SkeletonProps) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-md bg-muted',
        {
          'h-4 w-full': variant === 'text',
          'h-10 w-10 rounded-full': variant === 'circular',
          'h-24 w-full': variant === 'rectangular',
          'h-40 w-full rounded-xl': variant === 'card',
        },
        className,
      )}
      {...props}
    />
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-6 space-y-4', className)}>
      <Skeleton variant="text" className="w-2/3 h-5" />
      <Skeleton variant="text" className="w-1/2" />
      <Skeleton variant="rectangular" className="h-32" />
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      <Skeleton variant="text" className="h-10 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} variant="text" className="h-12 w-full" />
      ))}
    </div>
  );
}
