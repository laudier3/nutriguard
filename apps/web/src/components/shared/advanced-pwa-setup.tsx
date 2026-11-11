'use client';

// Configuração dos recursos avançados de PWA (Missão C) no cliente:
// - Window Controls Overlay (classe 'wco' no <html>)
// - Launch Queue (File Handlers — preview local de PDF, sem upload)
// - Protocol handler (exibe o conteúdo recebido; nunca executa)
// - Registro de Background Sync e Periodic Background Sync
//
// Cada recurso tem feature detection própria e falha silenciosamente
// em navegadores sem suporte — o app continua funcionando normal.

import { useEffect } from 'react';
import { toast } from 'sonner';
import {
  setupWindowControlsOverlay,
  setupLaunchQueue,
  getProtocolTarget,
  registerBackgroundSync,
  registerPeriodicSync,
} from '@/lib/pwa-advanced';

const PERIODIC_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24h — atualização suave do app shell

export function AdvancedPwaSetup() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const cleanups: Array<() => void> = [];

    // Window Controls Overlay (desktop instalado, Chromium)
    cleanups.push(setupWindowControlsOverlay());

    // File Handlers (abrir PDF com o app instalado)
    setupLaunchQueue();

    // Protocol handler: apenas exibe, nunca executa
    const protocolTarget = getProtocolTarget();
    if (protocolTarget) {
      toast('Link de protocolo recebido', {
        description: protocolTarget,
        duration: 8000,
      });
    }

    // Background Sync + Periodic Sync depois que o SW estiver ativo
    void navigator.serviceWorker.ready
      .then((reg) => {
        void registerBackgroundSync('nutriguards-revalidate', reg);
        void registerPeriodicSync(
          { tag: 'nutriguards-refresh', minInterval: PERIODIC_MIN_INTERVAL_MS },
          reg,
        );
      })
      .catch(() => {
        // Sem SW (ou registro falhou): nada a sincronizar
      });

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, []);

  return null;
}
