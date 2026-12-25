'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { api, authApi } from '@/lib/api';
import { companiesApi } from '@/lib/api-services';
import { clearOfflineQueue } from '@/lib/offline-queue';
import { fireSignupEvents } from '@/lib/ga';
import type { PlanFeatures } from '@/lib/access-control';

export interface UserPlan {
  id: string;
  name: string;
  slug: string;
  plan: string;
  features: PlanFeatures;
  /** Trial sem cartão: fim do teste de 14 dias (banner "faltam X dias"). */
  trialEndsAt?: string | null;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  companyId: string | null;
  avatar?: string;
  phone?: string;
  whatsapp?: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  plan?: UserPlan;
  /** Trial encerrado sem assinatura (tela de assinatura no banner). */
  trialExpired?: boolean;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  requiresTwoFactor: boolean;
  twoFactorUserId: string | null;
  tempToken: string | null;
}

export interface ActiveSessionInfo {
  id: string;
  device: string;
  location: string | null;
  lastActiveAt: string;
  createdAt: string;
}

export interface LoginResult {
  requiresTwoFactor: boolean;
  userId?: string;
  /** Limite de sessões atingido — a tela de login mostra a lista e o
   *  botão de encerrar (senha já validada). Nunca exige upgrade. */
  sessionLimitReached?: boolean;
  sessions?: ActiveSessionInfo[];
  resolveToken?: string;
  limit?: number;
  message?: string;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<LoginResult>;
  loginWithGoogle: (credential: string) => Promise<LoginResult>;
  register: (data: { email: string; name: string; password: string; companyName?: string; ref?: string; acceptTerms?: boolean }) => Promise<void>;
  logout: () => Promise<void>;
  completeTwoFactor: (userId: string, token: string, tempToken?: string) => Promise<LoginResult>;
  resolveSessionLogin: (resolveToken: string, sessionIds: string[]) => Promise<LoginResult>;
  refreshUser: () => Promise<void>;
  switchCompany: (companyId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isLoading: true,
    isAuthenticated: false,
    requiresTwoFactor: false,
    twoFactorUserId: null,
    tempToken: null,
  });

  // Check session on mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        const token = localStorage.getItem('access_token');
        if (!token) {
          setState((prev) => ({ ...prev, isLoading: false }));
          return;
        }

        // Try to get user from stored data
        const storedUser = localStorage.getItem('user_data');
        if (storedUser) {
          try {
            const user = JSON.parse(storedUser) as User;
            setState({
              user,
              isLoading: false,
              isAuthenticated: true,
              requiresTwoFactor: false,
              twoFactorUserId: null,
              tempToken: null,
            });
            // Sincroniza em background o usuário real do servidor
            // (plano/empresa podem ter mudado desde o último login —
            // ex.: checkout/upgrade concluído em outra aba)
            authApi.getMe()
              .then(({ data }) => {
                if (data) {
                  localStorage.setItem('user_data', JSON.stringify(data));
                  setState((prev) => ({ ...prev, user: data }));
                }
              })
              .catch(() => {
                // Silently fail — keep stored user
              });
            return;
          } catch {
            // Invalid stored data
          }
        }
      } catch {
        // Silently fail
      } finally {
        setState((prev) => ({ ...prev, isLoading: false }));
      }
    };

    checkSession();
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const { data } = await authApi.login({ email, password });

    if (data.requiresTwoFactor) {
      setState({
        user: null,
        isLoading: false,
        isAuthenticated: false,
        requiresTwoFactor: true,
        twoFactorUserId: data.userId,
        tempToken: data.tempToken,
      });
      return { requiresTwoFactor: true, userId: data.userId };
    }

    // Limite de sessões: devolve a lista para a tela de login (senha já
    // validada) — a usuária escolhe qual sessão encerrar e entra.
    if (data.sessionLimitReached) {
      return {
        requiresTwoFactor: false,
        sessionLimitReached: true,
        sessions: data.sessions,
        resolveToken: data.resolveToken,
        limit: data.limit,
        message: data.message,
      };
    }

    // O refresh token vai em cookie httpOnly (path /api/v1/auth) — não fica
    // acessível a JavaScript; só access_token e dados do usuário no localStorage.
    localStorage.setItem('access_token', data.accessToken);
    localStorage.setItem('user_data', JSON.stringify(data.user));

    setState({
      user: data.user,
      isLoading: false,
      isAuthenticated: true,
      requiresTwoFactor: false,
      twoFactorUserId: null,
      tempToken: null,
    });

    return { requiresTwoFactor: false };
  }, []);

  /** Encerra as sessões escolhidas na tela de login e entra (com o token
   *  de resolução emitido após a senha correta). */
  const resolveSessionLogin = useCallback(
    async (resolveToken: string, sessionIds: string[]): Promise<LoginResult> => {
      const { data } = await authApi.resolveSessions({ token: resolveToken, sessionIds });

      if (data.requiresTwoFactor) {
        return { requiresTwoFactor: true, userId: data.userId };
      }

      // O mesmo caminho do login normal — pode voltar sessionLimitReached de
      // novo se a contagem mudar no meio do caminho
      if (data.sessionLimitReached) {
        return {
          requiresTwoFactor: false,
          sessionLimitReached: true,
          sessions: data.sessions,
          resolveToken: data.resolveToken,
          limit: data.limit,
          message: data.message,
        };
      }

      localStorage.setItem('access_token', data.accessToken);
      localStorage.setItem('user_data', JSON.stringify(data.user));

      setState({
        user: data.user,
        isLoading: false,
        isAuthenticated: true,
        requiresTwoFactor: false,
        twoFactorUserId: null,
        tempToken: null,
      });

      return { requiresTwoFactor: false };
    },
    [],
  );

  const loginWithGoogle = useCallback(async (credential: string): Promise<LoginResult> => {
    const { data } = await authApi.googleLogin(credential);

    if (data.requiresTwoFactor) {
      setState({
        user: null,
        isLoading: false,
        isAuthenticated: false,
        requiresTwoFactor: true,
        twoFactorUserId: data.userId,
        tempToken: data.tempToken,
      });
      return { requiresTwoFactor: true, userId: data.userId };
    }

    localStorage.setItem('access_token', data.accessToken);
    localStorage.setItem('user_data', JSON.stringify(data.user));

    // Conversão de cadastro (24/12/2026): cadastro SOCIAL que criou a conta
    // agora (o backend marca created:true) — dispara uma única vez por conta
    // (sign_up no GA4 + conversão do Google Ads).
    if (data.created === true) {
      fireSignupEvents(data.user?.id || data.user?.email);
    }

    setState({
      user: data.user,
      isLoading: false,
      isAuthenticated: true,
      requiresTwoFactor: false,
      twoFactorUserId: null,
      tempToken: null,
    });

    return { requiresTwoFactor: false };
  }, []);

  const register = useCallback(async (registerData: {
    email: string;
    name: string;
    password: string;
    companyName?: string;
    ref?: string;
    acceptTerms?: boolean;
  }) => {
    const { data } = await authApi.register(registerData);
    setState((prev) => ({ ...prev, isLoading: false }));
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Logout even if API fails
    } finally {
      // remove também o refresh_token legado de contas antigas
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_data');
      // Offline: apaga do aparelho as páginas autenticadas e os GETs de API
      // em cache do service worker + a fila de itens pendentes (pertencem à
      // sessão anterior e nunca devem sincronizar com a próxima conta).
      if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_USER_CACHE' });
        navigator.serviceWorker.ready
          .then((reg) => reg.active?.postMessage({ type: 'CLEAR_USER_CACHE' }))
          .catch(() => {});
      }
      void clearOfflineQueue();
      setState({
        user: null,
        isLoading: false,
        isAuthenticated: false,
        requiresTwoFactor: false,
        twoFactorUserId: null,
        tempToken: null,
      });
    }
  }, []);

  const completeTwoFactor = useCallback(async (userId: string, token: string, tempToken?: string): Promise<LoginResult> => {
    // Fluxo em página (login/Google credential): o tempToken está no estado.
    // Fluxo de redirect do Google: a tela de login passa o tempToken do
    // sessionStorage explicitamente (o estado não sobrevive ao redirect).
    const effectiveTempToken = tempToken ?? state.tempToken;
    const { data } = await authApi.completeTwoFactorLogin(userId, token, effectiveTempToken ?? '');

    // Limite de sessões também pode ser atingido após o 2FA — a usuária
    // encerra uma sessão na própria tela de login (senha+2FA já validados).
    if (data.sessionLimitReached) {
      return {
        requiresTwoFactor: false,
        sessionLimitReached: true,
        sessions: data.sessions,
        resolveToken: data.resolveToken,
        limit: data.limit,
        message: data.message,
      };
    }

    localStorage.setItem('access_token', data.accessToken);
    localStorage.setItem('user_data', JSON.stringify(data.user));

    setState({
      user: data.user,
      isLoading: false,
      isAuthenticated: true,
      requiresTwoFactor: false,
      twoFactorUserId: null,
      tempToken: null,
    });

    return { requiresTwoFactor: false };
  }, [state.tempToken]);

  // Listen for silent token refresh updates
  useEffect(() => {
    const onUserRefreshed = (e: Event) => {
      const fresh = (e as CustomEvent).detail;
      if (!fresh) return;
      setState((prev) => ({ ...prev, user: fresh }));
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('auth:user-refreshed', onUserRefreshed);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('auth:user-refreshed', onUserRefreshed);
      }
    };
  }, []);

  const refreshUser = useCallback(async () => {
    if (!state.user?.id) return;
    try {
      const { data } = await authApi.getMe();
      if (data) {
        localStorage.setItem('user_data', JSON.stringify(data));
        setState((prev) => ({ ...prev, user: data }));
      }
    } catch {
      // Silently fail — keep existing user state
    }
  }, [state.user?.id]);

  const switchCompany = useCallback(async (companyId: string) => {
    const { data } = await companiesApi.switch(companyId);
    localStorage.setItem('access_token', data.accessToken);
    localStorage.setItem('user_data', JSON.stringify(data.user));
    setState((prev) => ({ ...prev, user: data.user }));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        loginWithGoogle,
        register,
        logout,
        completeTwoFactor,
        resolveSessionLogin,
        refreshUser,
        switchCompany,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
