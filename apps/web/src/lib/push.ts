// Helpers de Web Push (VAPID) — inscrição/remoção do dispositivo no
// navegador via API (endpoints /api/v1/push/*). A chave pública VAPID
// vem do backend; nada de segredo vive no cliente.

import { api } from './api';

export type PushEnableResult = 'enabled' | 'denied' | 'unsupported' | 'error';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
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

/** Inscrição atual do dispositivo (null = não inscrito/sem suporte). */
export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.ready;
    return await registration.pushManager.getSubscription();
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
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';

    const registration = await navigator.serviceWorker.ready;
    // Garante que o worker MAIS NOVO está ativo antes de inscrever (evita
    // inscrições presas em versão antiga do SW após um deploy)
    try {
      await registration.update();
    } catch {
      // segue com o worker atual
    }

    const { data } = await api.get('/push/vapid-public-key', { timeout: 10000 });
    if (!data?.publicKey) return 'error';

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(data.publicKey),
    });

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
