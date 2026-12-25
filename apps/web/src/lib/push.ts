// Helpers de Web Push (VAPID) — inscrição/remoção do dispositivo no
// navegador via API (endpoints /api/v1/push/*). A chave pública VAPID
// vem do backend; nada de segredo vive no cliente.

import { api } from './api';

export type PushEnableResult = 'enabled' | 'denied' | 'unsupported' | 'error';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

/** Toda espera por API/SW tem teto — a UI nunca fica presa em "Verificando…". */
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** Estado da permissão de notificação neste navegador (site settings). */
export function getPushPermissionState(): PushPermissionState {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission as PushPermissionState;
}

/** Converte chave VAPID base64url em Uint8Array (applicationServerKey). */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Inscrição atual do dispositivo (null = não inscrito/sem suporte/timeout).
 * `navigator.serviceWorker.ready` pode nunca resolver (SW não ativou) — por
 * isso o teto de 8s: sem ele a UI travava em "Verificando…" para sempre.
 */
export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await withTimeout(
      navigator.serviceWorker.ready.then((r) => r as ServiceWorkerRegistration | null),
      8000,
      null,
    );
    if (!registration) return null;
    return await withTimeout(registration.pushManager.getSubscription(), 4000, null);
  } catch {
    return null;
  }
}

/**
 * Pede permissão, inscreve o dispositivo e registra na API.
 * Retorna o desfecho para a UI reagir (denied/unsupported etc.).
 */
export async function enablePushNotifications(): Promise<PushEnableResult> {
  if (!isPushSupported()) return 'unsupported';

  try {
    const permission = await withTimeout(Notification.requestPermission(), 60000, 'denied');
    if (permission !== 'granted') return 'denied';

    const registration = await withTimeout(
      navigator.serviceWorker.ready.then((r) => r as ServiceWorkerRegistration | null),
      8000,
      null,
    );
    if (!registration) return 'error';

    // Garante que o worker MAIS NOVO está ativo antes de inscrever (evita
    // inscrições presas em versão antiga do SW após um deploy)
    try {
      await withTimeout(registration.update(), 8000, undefined);
    } catch {
      // segue com o worker atual
    }

    const { data } = await api.get('/push/vapid-public-key', { timeout: 10000 });
    if (!data?.publicKey) return 'error';

    const subscription = await withTimeout(
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.publicKey),
      }),
      15000,
      null,
    );
    if (!subscription) return 'error';

    const json = subscription.toJSON();
    await api.post('/push/subscriptions', {
      endpoint: json.endpoint,
      keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
    }, { timeout: 15000 });

    return 'enabled';
  } catch {
    return 'error';
  }
}

/** Remove a inscrição do dispositivo (browser + API). */
export async function disablePushNotifications(): Promise<boolean> {
  try {
    const subscription = await getCurrentPushSubscription();
    if (subscription) {
      await subscription.unsubscribe();
      await api.delete('/push/subscriptions', {
        params: { endpoint: subscription.endpoint },
      });
    }
    return true;
  } catch {
    return false;
  }
}
