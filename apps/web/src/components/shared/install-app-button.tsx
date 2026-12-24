'use client';

// Item "Instalar aplicativo" — usado no menu do usuário (header).
// - Android/desktop (Chrome/Edge): chama o prompt nativo de instalação;
// - iOS (Safari): mostra instruções de "Adicionar à Tela de Início";
// - App já instalado (standalone): não aparece.

import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  isStandalone,
  canInstall,
  promptInstall,
  subscribePwaInstall,
  type InstallResult,
} from '@/lib/pwa-install';

export function InstallAppButton({
  onAction,
  compact = false,
}: {
  onAction?: () => void;
  /** Variante para o header (pill) em vez do item de menu. */
  compact?: boolean;
}) {
  const [available, setAvailable] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);
  // Reteste 23/12 (item 1): instalado → mostra "App instalado" e não pede
  // de novo (em vez de simplesmente sumir).
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    let mounted = true;
    const check = () => {
      if (mounted) {
        setInstalled(isStandalone());
        setAvailable(canInstall());
      }
    };
    check();
    const unsubscribe = subscribePwaInstall(check);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handleInstall = async () => {
    onAction?.();
    let result: InstallResult;
    try {
      result = await promptInstall();
    } catch {
      return; // usuário fechou o prompt — nada a fazer
    }
    if (result === 'ios') setIosHelp(true);
  };

  if (installed) {
    return (
      <span
        title="O NutriGuards está instalado neste aparelho"
        className="flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
      >
        <CheckCircle2 className="h-3.5 w-3.5" /> App instalado
      </span>
    );
  }

  if (!available) return null;

  return (
    <>
      <button
        onClick={handleInstall}
        className={
          compact
            ? "flex items-center gap-1.5 rounded-full border border-border bg-background hover:bg-accent px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
            : "flex items-center gap-2 w-full rounded-lg px-3 py-2 text-sm text-foreground hover:bg-accent transition-colors"
        }
      >
        <Download className="h-3.5 w-3.5" /> Instalar aplicativo
      </button>
      {!compact && <div className="my-1 border-t border-border" />}

      {/* Instruções para iOS — Safari não tem beforeinstallprompt */}
      {iosHelp && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setIosHelp(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Como instalar no iPhone ou iPad"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Instalar no iPhone ou iPad
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  O Safari não oferece instalação automática — use o menu de
                  compartilhamento:
                </p>
              </div>
              <ol className="space-y-3 text-sm text-foreground">
                <li className="flex items-start gap-3">
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    1
                  </span>
                  Toque no botão
                  <Share className="mx-1 h-4 w-4 text-primary" aria-label="Compartilhar" />
                  na barra do Safari.
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    2
                  </span>
                  Escolha
                  <PlusSquare className="mx-1 h-4 w-4 text-primary" aria-label="Adicionar" />
                  <span className="font-medium">“Adicionar à Tela de Início”</span>.
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    3
                  </span>
                  Toque em <span className="font-medium">“Adicionar”</span> — o
                  NutriGuards abre em tela cheia como um app.
                </li>
              </ol>
              <Button className="w-full touch-target" onClick={() => setIosHelp(false)}>
                Entendi
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
