'use client';

// Captura o beforeinstallprompt (Chrome/Edge) e guarda no singleton de
// instalação. Quando o app é instalável, mostra UM toast discreto por
// sessão em telas de toque pequenas — sem pop-ups repetidos e sem forçar
// a instalação. O usuário também encontra a opção no menu do perfil.

import { useEffect } from 'react';
import { toast } from 'sonner';
import {
  setDeferredPrompt,
  promptInstall,
  isStandalone,
  type BeforeInstallPromptEvent,
} from '@/lib/pwa-install';

const SESSION_FLAG = 'nutriguards-install-toast-shown';

export function PwaInstallRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Já instalado (standalone) — não há nada a instalar
    if (isStandalone()) return;

    const onBeforeInstall = (event: Event) => {
      // Impede o mini-diálogo automático do Chrome para controlarmos a UX
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);

      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      const isSmall = window.innerWidth < 1024;
      const alreadyShown = sessionStorage.getItem(SESSION_FLAG);

      if (isTouch && isSmall && !alreadyShown) {
        sessionStorage.setItem(SESSION_FLAG, '1');
        toast('Instale o NutriGuards no seu celular', {
          description: 'Acesso rápido em tela cheia, direto da tela inicial.',
          duration: 15000,
          action: {
            label: 'Instalar',
            onClick: () => {
              promptInstall().catch(() => {});
            },
          },
        });
      }
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      toast.success('NutriGuards instalado!', { id: 'nutriguards-installed' });
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return null;
}
