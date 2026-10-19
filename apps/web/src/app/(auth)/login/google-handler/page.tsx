'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Página-ponte do login com Google. O callback da API redireciona para cá com
// os tokens no FRAGMENTO da URL (#payload=...), que nunca é enviado a servidor
// nenhum (nem logs). Aqui os tokens vão para o localStorage (mesmas chaves do
// AuthProvider) e seguimos para o dashboard.
// Com 2FA habilitado, guarda {userId, tempToken} em sessionStorage e volta
// para /login, que exibe o formulário de código.

const TWO_FA_KEY = 'pending_google_2fa';

/** Decodifica base64url (o callback da API usa Buffer.toString('base64url')). */
function base64UrlDecode(input: string): string {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64.padEnd(Math.ceil(b64.length / 4) * 4, '=');
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export default function GoogleHandlerPage() {
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const fail = () => router.replace('/login?google=error');

    // Conta com 2FA: repassa para o formulário de código da tela de login
    if (params.get('requiresTwoFactor') === '1') {
      const userId = params.get('userId') || '';
      const tempToken = params.get('tempToken') || '';
      if (!userId) {
        fail();
        return;
      }
      try {
        sessionStorage.setItem(TWO_FA_KEY, JSON.stringify({ userId, tempToken }));
      } catch {
        // sessionStorage indisponível — sem o userId o 2FA não pode prosseguir
        fail();
        return;
      }
      router.replace('/login');
      return;
    }

    const payloadB64 = params.get('payload');
    if (!payloadB64) {
      fail();
      return;
    }

    try {
      const data = JSON.parse(base64UrlDecode(payloadB64));
      if (!data?.accessToken || !data?.refreshToken || !data?.user?.id) {
        fail();
        return;
      }
      // Mesmas chaves usadas pelo AuthProvider em checkSession/login.
      // O refresh token já chegou em cookie httpOnly (setado pelo callback da
      // API antes do redirect) — aqui só o access token e os dados do usuário.
      localStorage.setItem('access_token', data.accessToken);
      localStorage.setItem('user_data', JSON.stringify(data.user));
      router.replace('/dashboard');
    } catch {
      fail();
    }
  }, [router]);

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-background">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      <p className="text-sm text-muted-foreground">Entrando com Google…</p>
    </div>
  );
}
