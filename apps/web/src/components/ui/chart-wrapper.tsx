'use client';

import { cn } from '@/lib/utils';
import { type ReactNode } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './card';

interface ChartWrapperProps {
  title?: string;
  description?: string;
  className?: string;
  children: ReactNode;
  height?: number | string;
  action?: ReactNode;
  loading?: boolean;
}

export function ChartWrapper({
  title,
  description,
  className,
  children,
  height = 300,
  action,
  loading = false,
}: ChartWrapperProps) {
  if (loading) {
    return (
      <Card className={className}>
        {title && (
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <div className="h-5 w-32 bg-muted animate-pulse rounded" />
              {description && <div className="h-4 w-48 bg-muted animate-pulse rounded mt-1" />}
            </div>
          </CardHeader>
        )}
        <CardContent>
          <div className="bg-muted animate-pulse rounded-lg" style={{ height }} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      {(title || action) && (
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            {title && <CardTitle className="text-base">{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {action && <div>{action}</div>}
        </CardHeader>
      )}
      <CardContent>
        <div className={cn('w-full', title && 'mt-2')} style={{ height }}>
          {children}
        </div>
      </CardContent>
    </Card>
  );
}
