'use client';

// Registra o service worker (/sw.js) apenas em produção — em dev o cache do
// SW atrapalharia o hot reload. O push do portal depende do SW registrado.

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;

    const register = () => {
      // updateViaCache 'none': o navegador busca o sw.js novo direto na rede
      // em cada checagem de atualização (não fica preso em cache HTTP).
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
        // Sem SW = sem PWA/push; o app segue funcionando normalmente
      });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  return null;
}
