import { cn } from '@/lib/utils';
import { type ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, children, className }: PageHeaderProps) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4', className)}>
      <div className="min-w-0">
        <h1 className="text-3xl font-bold text-foreground break-words">{title}</h1>
        {description && <p className="text-muted-foreground mt-1 break-words">{description}</p>}
      </div>
      {/* flex-wrap: em telas pequenas os botões de ação quebram para a linha
          seguinte em vez de estourar a largura da tela (nada é escondido) */}
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}
