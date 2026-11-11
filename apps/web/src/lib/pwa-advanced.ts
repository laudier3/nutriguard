// Integração avançada de recursos PWA (Missão C)
// ---------------------------------------------------------------
// Todas as funções fazem feature detection e degradam silenciosamente
// quando o recurso não existe no navegador — nenhuma implementação falsa.
//
// Segurança (regras da missão):
// - NENHUM token, senha ou dado sensível é armazenado aqui.
// - O arquivo recebido via File Handler é APENAS pré-visualizado
//   localmente (Blob em memória + objectURL) — nunca enviado ao servidor.
// - O conteúdo recebido via protocolo web+nutriguards é apenas EXIBIDO
//   como texto (React escapa) — nunca executado, nunca usado em requisições.
// - Sync/Periodic Sync revalidam apenas recursos públicos do app shell;
//   o service worker não conhece credenciais e não pode "furar" o login.

type AnyServiceWorkerRegistration = ServiceWorkerRegistration & {
  sync?: { register(tag: string): Promise<void> };
  periodicSync?: {
    register(tag: string, options: { minInterval: number }): Promise<void>;
  };
};

// ── Background Sync ─────────────────────────────────────────────────────
// Registra uma sincronização one-shot para quando a conectividade voltar.
// O sw.js responde à tag 'nutriguards-revalidate' revalidando o app shell.
export async function registerBackgroundSync(
  tag: string,
  registration?: ServiceWorkerRegistration,
): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg =
      registration ?? (await navigator.serviceWorker.ready);
    if (!('sync' in reg)) return false;
    await (reg as AnyServiceWorkerRegistration).sync!.register(tag);
    return true;
  } catch {
    return false;
  }
}

// ── Periodic Background Sync ────────────────────────────────────────────
// Atualização periódica (exige permissão do usuário — recusas são
// respeitadas e reportadas, nunca contornadas).
export type PeriodicSyncResult = 'registered' | 'unsupported' | 'denied' | 'error';

export async function registerPeriodicSync(
  options: { tag: string; minInterval: number },
  registration?: ServiceWorkerRegistration,
): Promise<PeriodicSyncResult> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported';
  try {
    const reg = registration ?? (await navigator.serviceWorker.ready);
    if (!('periodicSync' in reg)) return 'unsupported';
    const status = await navigator.permissions.query({
      name: 'periodic-background-sync' as PermissionName,
    });
    if (status.state === 'denied') return 'denied';
    await (reg as AnyServiceWorkerRegistration).periodicSync!.register(options.tag, {
      minInterval: options.minInterval,
    });
    return 'registered';
  } catch (err) {
    return (err as Error)?.name === 'NotAllowedError' ? 'denied' : 'error';
  }
}

// ── Window Controls Overlay ─────────────────────────────────────────────
// Em PWAs desktop (Chromium) com a barra de título sobreposta, marca o
// <html> com a classe 'wco' — o CSS reserva env(titlebar-area-height).
// Retorna a função de limpeza.
export function setupWindowControlsOverlay(): () => void {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return () => {};
  const wco = (navigator as unknown as { windowControlsOverlay?: EventTarget & { visible?: boolean } })
    .windowControlsOverlay;
  if (!wco || !('addEventListener' in wco)) return () => {};
  const apply = () => document.documentElement.classList.toggle('wco', !!wco.visible);
  apply();
  wco.addEventListener('geometrychange', apply);
  return () => wco.removeEventListener('geometrychange', apply);
}

// ── File Handlers (Launch Queue) ────────────────────────────────────────
// Quando o sistema operacional abre um PDF com o app instalado, o arquivo
// fica APENAS em memória (Blob) e a página /file-handler faz a
// pré-visualização local. Nenhum upload automático — o arquivo nunca
// toca o servidor sem uma ação explícita do usuário.
const MAX_PREVIEW_BYTES = 50 * 1024 * 1024; // 50 MB — preview local

export interface PendingLaunchFile {
  name: string;
  size: number;
  type: string;
  blob: Blob;
}

let pendingLaunchFile: PendingLaunchFile | null = null;

export function getPendingLaunchFile(): PendingLaunchFile | null {
  return pendingLaunchFile;
}

export function clearPendingLaunchFile(): void {
  pendingLaunchFile = null;
}

export function setupLaunchQueue(): void {
  if (typeof window === 'undefined') return;
  const launchQueue = (window as unknown as { launchQueue?: { setConsumer: (cb: (p: { files?: File[] }) => void) => void } })
    .launchQueue;
  if (!launchQueue || typeof launchQueue.setConsumer !== 'function') return;
  launchQueue.setConsumer((launchParams) => {
    const file = launchParams?.files?.[0];
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf || file.size > MAX_PREVIEW_BYTES) return;
    pendingLaunchFile = { name: file.name, size: file.size, type: file.type, blob: file };
    window.location.assign('/file-handler');
  });
}

// ── Protocol Handler ────────────────────────────────────────────────────
// Links web+nutriguards:... chegam em /?via-protocol=<conteúdo>.
// O conteúdo é retornado como TEXTO (máx. 500 caracteres) apenas para
// exibição; o parâmetro é removido da URL para não re-disparar.
export function getProtocolTarget(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const target = params.get('via-protocol');
  if (!target) return null;
  const text = target.slice(0, 500);
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('via-protocol');
    window.history.replaceState(null, '', url.pathname + url.search);
  } catch {
    // URL inválida: mantém como está — apenas exibe o texto
  }
  return text;
}

// ── Note Taking (ChromeOS) ──────────────────────────────────────────────
// Em ChromeOS o app pode participar do fluxo "nova nota" do sistema.
// Sem suporte (ou fora do ChromeOS), o chamador usa o fallback: link
// direto para /quick-note.
export function supportsNewNote(): boolean {
  return typeof navigator !== 'undefined' && typeof (navigator as unknown as { newNote?: unknown }).newNote === 'function';
}

export async function openSystemNewNote(): Promise<boolean> {
  if (!supportsNewNote()) return false;
  try {
    await (navigator as unknown as { newNote: () => Promise<void> }).newNote();
    return true;
  } catch {
    return false;
  }
}

// ── Share Target ────────────────────────────────────────────────────────
// O texto compartilhado pelo sistema chega em /share-target; é guardado
// em sessionStorage (vive só na sessão, sem tokens) e o chat o consome
// como pré-preenchimento — o envio só acontece quando o USUÁRIO tocar
// em enviar.
export const SHARE_TARGET_KEY = 'share_target_pending';

export function stashSharedText(text: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.sessionStorage.setItem(SHARE_TARGET_KEY, text.slice(0, 5000));
    return true;
  } catch {
    return false;
  }
}

export function consumeSharedText(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const text = window.sessionStorage.getItem(SHARE_TARGET_KEY);
    if (!text) return null;
    window.sessionStorage.removeItem(SHARE_TARGET_KEY);
    return text;
  } catch {
    return null;
  }
}
