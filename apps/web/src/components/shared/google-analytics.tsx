'use client';

// Rastreia as navegações client-side do Next.js (SPA) no Google Analytics 4.
//
// A tag do <head> (layout raiz) só executa uma vez por carregamento de
// página; quando o usuário navega entre rotas sem reload, nenhum pageview
// novo seria enviado. Este componente escuta a rota ativa (usePathname) e
// envia um gtag('config') com o caminho novo a cada mudança.
//
// O primeiro render é ignorado de propósito: o pageview inicial já foi
// enviado pelo gtag('config') do próprio snippet no <head> — enviar de novo
// aqui duplicaria a métrica.

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

import { GA_MEASUREMENT_ID } from '@/lib/ga';

export function GoogleAnalytics() {
  const pathname = usePathname();
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (typeof window.gtag !== 'function') return;

    // location já reflete a rota nova quando o effect roda; a query string
    // importa para distinguir páginas como /sheets?file=123
    window.gtag('config', GA_MEASUREMENT_ID, {
      page_path: window.location.pathname + window.location.search,
    });
  }, [pathname]);

  return null;
}
