'use client';

// Rota de destino do Share Target (share_target no manifest).
// O sistema operacional abre esta página quando o usuário compartilha
// texto/link com o app instalado (método GET — sem arquivos; o envio
// automático de arquivos ao servidor é proibido pelas regras do projeto).
//
// Fluxo: o texto vai para sessionStorage (só na sessão, sem tokens) e a
// página redireciona para o dashboard — o chat abre com o texto
// pré-preenchido, e o envio só ocorre quando o USUÁRIO tocar em enviar.

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { stashSharedText } from '@/lib/pwa-advanced';

function ShareTargetInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const title = searchParams.get('title') ?? '';
    const text = searchParams.get('text') ?? '';
    const url = searchParams.get('url') ?? '';
    const composed = [title, text, url]
      .map((part) => part.trim())
      .filter(Boolean)
      .join('\n');

    if (composed) {
      stashSharedText(composed);
      router.replace('/dashboard');
    }
  }, [searchParams, router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">
        Abrindo o NutriGuards com o conteúdo compartilhado…
      </p>
    </main>
  );
}

export default function ShareTargetPage() {
  return (
    <Suspense fallback={null}>
      <ShareTargetInner />
    </Suspense>
  );
}
