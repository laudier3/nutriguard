'use client';

import { useState } from 'react';
import { MessageSquareHeart } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { cn } from '@/lib/utils';
import { FeedbackFormDialog } from './feedback-form-dialog';

/**
 * Widget flutuante de feedback — botão fixo no canto inferior ESQUERDO
 * (o chat ocupa o direito) que abre o formulário sem sair da página.
 * Exclusivo do administrador do SaaS (SUPER_ADMIN): clientes enviam
 * apenas a avaliação do ReviewPrompt, pacientes (CLIENT) não veem nada.
 */
export function FeedbackWidget() {
  const { user, isLoading } = useAuth();
  const [open, setOpen] = useState(false);

  const visible = !!user && user.role === 'SUPER_ADMIN';

  if (isLoading || !visible) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Enviar feedback"
        onClick={() => setOpen(true)}
        className={cn(
          'fixed bottom-6 left-6 z-[60] flex h-12 items-center gap-2 rounded-full gradient-brand px-4 text-white shadow-lg transition-all duration-200 hover:shadow-xl hover:brightness-110 active:scale-95',
          open && 'opacity-0 pointer-events-none',
        )}
      >
        <MessageSquareHeart className="h-5 w-5" />
        <span className="text-sm font-semibold">Feedback</span>
      </button>

      <FeedbackFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
