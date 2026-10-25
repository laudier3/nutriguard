'use client';

import { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, CloudOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Tela amigável de "sem conexão" — aparece quando o dispositivo fica
 * offline e some sozinha quando a conexão volta. Nada é exibido a partir
 * de dados antigos do dispositivo: consultar e salvar exige conexão com o
 * servidor (que valida tudo), então esta tela só avisa e tranquiliza.
 */
export function OfflineScreen() {
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) setStillOffline(false);
    };
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const retry = () => {
    if (checking) return;
    setChecking(true);
    // Pequena pausa para o navegador atualizar o estado da conexão
    setTimeout(() => {
      if (navigator.onLine) {
        setOffline(false);
        setStillOffline(false);
      } else {
        setStillOffline(true);
      }
      setChecking(false);
    }, 800);
  };

  if (!offline) return null;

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
          Não se preocupe — seus dados continuam seguros no servidor. Para
          consultar ou salvar informações é preciso conexão: nada aqui é
          exibido a partir de dados antigos do dispositivo. Assim que a
          internet voltar, esta tela some sozinha e você continua de onde
          parou. ☁️
        </p>

        {stillOffline && (
          <p className="mt-3 text-sm font-medium text-amber-600 dark:text-amber-400">
            Ainda sem conexão... verifique o Wi-Fi ou os dados móveis. 🙏
          </p>
        )}

        <Button onClick={retry} disabled={checking} className="mt-6">
          {checking && <RefreshCw className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
          {checking ? 'Verificando...' : 'Tentar novamente'}
        </Button>
      </div>
    </div>
  );
}
