'use client';

// Registra o service worker (/sw.js) apenas em produção — em dev o cache do
// SW atrapalharia o hot reload. O push do portal depende do SW registrado.
//
// Fluxo de atualização (PWA):
// 1. O navegador baixa o sw.js novo (updateViaCache: 'none' — sempre na rede);
// 2. Quando a nova versão fica 'installed' e há uma antiga controlando a
//    página, aparece um toast discreto "Nova versão disponível";
// 3. Se o usuário tocar em "Atualizar", enviamos SKIP_WAITING ao worker novo
//    e a página recarrega sozinha quando ele assume o controle
//    (controllerchange) — nunca interrompe o usuário no meio de uma tarefa.
// 4. Sem ação do usuário, a atualização vale na próxima abertura do app.

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1h

export function ServiceWorkerRegister() {
  const updateToastShown = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;

    let disposed = false;
    let registration: ServiceWorkerRegistration | null = null;
    let checkTimer: ReturnType<typeof setInterval> | null = null;

    const showUpdateToast = () => {
      if (updateToastShown.current) return;
      updateToastShown.current = true;
      toast('Nova versão disponível', {
        description: 'O NutriGuards foi atualizado. Aplique para continuar com a versão mais recente.',
        duration: Infinity,
        action: {
          label: 'Atualizar',
          onClick: () => {
            const waiting = registration?.waiting;
            if (waiting) {
              waiting.postMessage({ type: 'SKIP_WAITING' });
            } else {
              // Worker novo ainda instalando — tenta de novo em instantes
              setTimeout(() => registration?.waiting?.postMessage({ type: 'SKIP_WAITING' }), 500);
            }
          },
        },
      });
    };

    // Quando o worker novo assume o controle (após SKIP_WAITING), recarrega
    // uma única vez para rodar a versão nova.
    const onControllerChange = () => {
      if (disposed) return;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    const watchWorker = (worker: ServiceWorker | null) => {
      worker?.addEventListener('statechange', () => {
        // Só avisa se já existir um SW antigo controlando a página —
        // no primeiro registro de todos não há atualização a fazer.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateToast();
        }
      });
    };

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          if (disposed) return;
          registration = reg;
          watchWorker(reg.installing);
          reg.addEventListener('updatefound', () => watchWorker(reg.installing));
          // Versão nova já instalada e esperando (aba aberta antes do deploy)
          if (reg.waiting && navigator.serviceWorker.controller) showUpdateToast();
        })
        .catch(() => {
          // Sem SW = sem PWA/push; o app segue funcionando normalmente
        });

      // Checagem periódica de novas versões (navegador já checa por conta
      // própria; este intervalo reforça para abas que ficam dias abertas)
      checkTimer = setInterval(() => {
        registration?.update().catch(() => {});
      }, UPDATE_CHECK_INTERVAL_MS);
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      window.removeEventListener('load', register);
      if (checkTimer) clearInterval(checkTimer);
    };
  }, []);

  return null;
}
