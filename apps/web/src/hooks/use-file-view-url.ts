'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/**
 * Resolve a URL de visualização de um arquivo do armazenamento.
 *
 * O bucket é privado e `<img>`/`<a>` não enviam o header de autorização,
 * então a URL assinada é buscada pela API autenticada
 * (`GET /upload/view-url`) antes de renderizar.
 *
 * Valores legados que já são URLs completas (http/https) são usados
 * diretamente.
 */
export function useFileViewUrl(keyOrUrl?: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!keyOrUrl) {
      setUrl(null);
      return;
    }

    if (keyOrUrl.startsWith('http://') || keyOrUrl.startsWith('https://')) {
      setUrl(keyOrUrl);
      return;
    }

    let cancelled = false;
    api
      .get('/upload/view-url', { params: { key: keyOrUrl } })
      .then((res) => {
        if (!cancelled) setUrl(res.data?.url ?? null);
      })
      .catch(() => {
        // Sem permissão ou arquivo ausente → sem imagem (sem crash)
        if (!cancelled) setUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [keyOrUrl]);

  return url;
}
