// ===================================================================
// pwa-install — estado global da instalação do PWA (beforeinstallprompt)
//
// O Chrome/Edge (Android e desktop) disparam o evento beforeinstallprompt
// quando o app é instalável. O evento é guardado aqui (módulo singleton)
// porque o prompt() só pode ser chamado a partir do evento original.
// O iOS Safari não dispara o evento — lá mostramos instruções de
// "Adicionar à Tela de Início".
//
// NUNCA forçamos a instalação: o usuário decide se quer instalar.
// ===================================================================

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallResult = 'installed' | 'dismissed' | 'unavailable' | 'ios';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function setDeferredPrompt(prompt: BeforeInstallPromptEvent | null) {
  deferredPrompt = prompt;
  emit();
}

export function getDeferredPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

/** Assina mudanças de disponibilidade da instalação (para re-render de botões). */
export function subscribePwaInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** App já está rodando instalado (standalone)? */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const displayMode = window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (navigator as unknown as { standalone?: boolean }).standalone === true;
  return displayMode || iosStandalone;
}

/** iOS (Safari) — não existe beforeinstallprompt; instalação via Compartilhar. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    // iPadOS 13+ se apresenta como Mac com suporte a toque
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/** Há algo que o botão "Instalar" pode fazer agora? */
export function canInstall(): boolean {
  if (isStandalone()) return false;
  if (isIOS()) return true; // instruções de instalação
  return deferredPrompt !== null;
}

/**
 * Dispara o prompt nativo de instalação (ou indica o caminho no iOS).
 * Deve ser chamado a partir de um gesto do usuário (clique/toque).
 */
export async function promptInstall(): Promise<InstallResult> {
  if (isStandalone()) return 'installed';
  if (!deferredPrompt) return isIOS() ? 'ios' : 'unavailable';

  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  emit();
  return choice.outcome === 'accepted' ? 'installed' : 'dismissed';
}
