'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth, type LoginResult } from '@/stores/auth-store';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

// Tipagem mínima do Google Identity Services (não há @types oficial)
declare global {
  interface Window {
    google?: GoogleAccounts;
  }
}

interface GoogleAccounts {
  accounts: {
    id: {
      initialize: (config: Record<string, unknown>) => void;
      prompt: (momentListener?: (n: PromptMomentNotification) => void) => void;
    };
  };
}

interface PromptMomentNotification {
  isSkippedMoment: (reason?: string) => boolean;
  isDismissedMoment: (reason?: string) => boolean;
  getSkippedReason: () => string;
}

// Singleton no módulo: o <script> é injetado UMA vez por página.
// StrictMode monta/desmonta duas vezes; a promise dedup garante que a
// 2ª montagem reutilize a carga e apenas re-execute initialize() (idempotente).
let gisPromise: Promise<void> | null = null;
function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
  if (gisPromise) return gisPromise;
  gisPromise = new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${GIS_SRC}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('gis-load-failed'));
    document.head.appendChild(s);
  });
  return gisPromise;
}

export function GoogleLoginButton({ onSuccess }: { onSuccess: (result: LoginResult) => void }) {
  const { loginWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess; // evita re-inicializar o GIS quando o callback da página muda

  const handleCredential = useCallback(
    async (credential: string) => {
      setLoading(true);
      try {
        const result = await loginWithGoogle(credential);
        onSuccessRef.current(result);
      } catch (err: any) {
        const message = err?.response?.data?.message || 'Não foi possível entrar com o Google';
        toast.error(message);
      } finally {
        setLoading(false);
      }
    },
    [loginWithGoogle],
  );

  useEffect(() => {
    if (!clientId) return; // sem client id o botão nem renderiza
    loadGisScript()
      .then(() => {
        window.google?.accounts.id.initialize({
          client_id: clientId,
          callback: (resp: { credential?: string }) => {
            if (resp?.credential) void handleCredential(resp.credential);
          },
          cancel_on_tap_outside: false,
          // FedCM: o prompt funciona mesmo com cookies de terceiros bloqueados
          // (Chrome 123+, Safari recente); cai para o fluxo legado quando não suportado.
          use_fedcm_for_prompt: true,
        });
      })
      .catch(() => toast.error('Não foi possível carregar o login do Google'));
    // Sem cleanup: cancel() suprimiria o prompt pelo resto da vida da página
    // e remover o <script> quebraria re-inicializações em StrictMode.
  }, [handleCredential]);

  const handleClick = () => {
    setLoading(true);
    window.google?.accounts.id.prompt((notification) => {
      if (notification.isSkippedMoment()) {
        const reason = notification.getSkippedReason();
        setLoading(false);
        if (reason === 'opt_out_or_no_session' || reason === 'issuing_failed') {
          toast.error(
            'O Google bloqueou o popup. Verifique se o navegador está bloqueando cookies de terceiros e tente novamente.',
          );
        } else {
          toast.error('Não foi possível abrir o login do Google. Tente novamente.');
        }
      }
      // dismissed: usuário fechou o popup — o callback do credential decide o fim
    });
  };

  if (!clientId) return null;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className="flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-[#747775] bg-white text-sm font-medium text-[#1f1f1f] transition-colors hover:bg-[#f8f9fa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-70"
    >
      <GoogleGIcon />
      {loading ? 'Entrando...' : 'Entrar com Google'}
    </button>
  );
}

// Marca oficial "G" (4 cores), conforme diretrizes de branding do Google
function GoogleGIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
