'use client';

import { useEffect, useRef, useState } from 'react';
import { WifiOff, RefreshCw, CloudOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Probe de conexão: QUALQUER resposta HTTP (mesmo 404/500) prova que o
// servidor está alcançável. HEAD + no-store mantém o tráfego mínimo e
// garante ida real à rede (nada de cache).
const PROBE_URL = '/manifest.webmanifest';
const PROBE_TIMEOUT = 5000;
const PROBE_INTERVAL = 15000;

/**
 * Tela amigável de "sem conexão" — aparece quando o dispositivo fica
 * offline e some sozinha quando a conexão volta.
 *
 * Detecção em duas camadas:
 * 1. Eventos online/offline do navegador (reação imediata no celular);
 * 2. Probe periódico real na rede — cobre os casos em que o navegador NÃO
 *    dispara o evento offline (DevTools em modo offline, desktop com cabo
 *    de rede, VPN, Wi-Fi que cai sem avisar) e confirma o 'online' com uma
 *    requisição real antes de esconder a tela.
 * Só mostra após 2 falhas seguidas de probe (não alarma em oscilação de
 * rede). Nada é exibido a partir de dados antigos do dispositivo: consultar
 * e salvar exige conexão com o servidor (que valida tudo).
 */
export function OfflineScreen() {
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);
  // Reteste 23/12 (item 7): o app FUNCIONA offline (inspeções, respostas,
  // fotos — tudo salvo neste aparelho e sincronizado depois). A tela não
  // pode bloquear o uso: ganha "Continuar offline" que a dispensa.
  const [dismissed, setDismissed] = useState(false);
  const probeRef = useRef<() => Promise<boolean>>(async () => true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let failures = 0;
    let probing = false;

    /** Retorna true se o servidor respondeu (online). */
    const probe = async (): Promise<boolean> => {
      if (probing) return true;
      probing = true;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT);
        await fetch(PROBE_URL, {
          method: 'HEAD',
          cache: 'no-store',
          signal: controller.signal,
        });
        clearTimeout(timer);
        failures = 0;
        setOffline(false);
        setStillOffline(false);
        setDismissed(false);
        return true;
      } catch {
        failures += 1;
        if (failures >= 2) setOffline(true);
        return false;
      } finally {
        probing = false;
      }
    };
    probeRef.current = probe;

    const goOffline = () => {
      // Evento do navegador é confiável: mostra na hora
      failures = 2;
      setOffline(true);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') probe();
    };

    // Estado inicial + eventos do navegador
    if (!navigator.onLine) goOffline();
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', probe); // 'online' é confirmado com probe real
    window.addEventListener('focus', probe);
    document.addEventListener('visibilitychange', onVisibility);

    // Probe periódico enquanto a aba está visível — garante que a tela
    // apareça mesmo sem evento do navegador e suma sozinha na reconexão.
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') probe();
    }, PROBE_INTERVAL);
    probe();

    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', probe);
      window.removeEventListener('focus', probe);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, []);

  const retry = async () => {
    if (checking) return;
    setChecking(true);
    const ok = await probeRef.current();
    if (!ok) {
      setOffline(true);
      setStillOffline(true);
    }
    setChecking(false);
  };

  if (!offline || dismissed) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label="Sem conexão com a internet"
    >
      <div className="w-full max-w-md text-center">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-muted">
          <CloudOff className="absolute h-10 w-10 text-muted-foreground/60" aria-hidden />
          <WifiOff className="h-12 w-12 animate-pulse text-primary" aria-hidden />
        </div>

        <h1 className="mt-6 text-2xl font-bold text-foreground">
          Ops, você está sem internet 😕
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Suas inspeções continuam funcionando sem internet: respostas,
          observações e fotos ficam salvas neste aparelho e sincronizam
          sozinhas quando a conexão voltar. ☁️
        </p>

        {stillOffline && (
          <p className="mt-3 text-sm font-medium text-amber-600 dark:text-amber-400">
            Ainda sem conexão... verifique o Wi-Fi ou os dados móveis. 🙏
          </p>
        )}

        <div className="mt-6 flex items-center justify-center gap-3">
          <Button variant="outline" onClick={() => setDismissed(true)}>
            Continuar offline
          </Button>
          <Button onClick={retry} disabled={checking}>
            {checking && <RefreshCw className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {checking ? 'Verificando...' : 'Tentar novamente'}
          </Button>
        </div>
      </div>
    </div>
  );
}
