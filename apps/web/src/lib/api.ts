import axios, { AxiosError, type AxiosRequestConfig } from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

// ── Contador de requests em voo (usado pelo TopLoader) ───────────────
let activeRequests = 0;

const notifyActivity = (active: boolean) => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new Event(active ? "ng:fetching-start" : "ng:fetching-end"),
    );
  }
};

const trackRequestStart = () => {
  activeRequests += 1;
  if (activeRequests === 1) notifyActivity(true);
};

const trackRequestEnd = () => {
  activeRequests = Math.max(0, activeRequests - 1);
  if (activeRequests === 0) notifyActivity(false);
};

// Request interceptor - add auth token
api.interceptors.request.use((config) => {
  trackRequestStart();
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Response interceptor - handle token refresh
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => {
    trackRequestEnd();
    return response;
  },
  async (error: AxiosError) => {
    trackRequestEnd();
    const originalRequest = error.config as AxiosRequestConfig & {
      _retry?: boolean;
    };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: (token: string) => {
              originalRequest.headers = {
                ...originalRequest.headers,
                Authorization: `Bearer ${token}`,
              };
              resolve(api(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // O refresh token vive em cookie httpOnly (setado pela API, path
        // /api/v1/auth) — com withCredentials o cookie viaja sozinho. O corpo
        // envia o valor legado do localStorage apenas como fallback para
        // contas antigas (o servidor prioriza o cookie).
        const legacyRefreshToken = localStorage.getItem("refresh_token");
        const { data } = await axios.post(
          `${API_URL}/api/v1/auth/refresh-token`,
          legacyRefreshToken ? { refreshToken: legacyRefreshToken } : {},
          { withCredentials: true },
        );

        const { accessToken, user: refreshedUser } = data;

        localStorage.setItem("access_token", accessToken);
        // Update cached user data with fresh plan features
        if (refreshedUser) {
          localStorage.setItem("user_data", JSON.stringify(refreshedUser));
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("auth:user-refreshed", { detail: refreshedUser }),
            );
          }
        }

        processQueue(null, accessToken);

        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${accessToken}`,
        };

        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        if (typeof window !== "undefined") {
          // remove também o refresh_token legado de contas antigas
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          window.location.href = "/login";
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // Item 18: reescreve mensagens técnicas do class-validator para pt-BR
    // amigável — os toasts que leem `err.response.data.message` já mostram
    // o texto traduzido sem mudar cada call site.
    if ((error.response?.data as any)?.message) {
      const raw = (error.response!.data as any).message;
      const translated = Array.isArray(raw)
        ? raw.map((m: unknown) =>
            typeof m === "string" ? translateWhitelistMessage(m) ?? m : m,
          )
        : typeof raw === "string"
          ? translateWhitelistMessage(raw) ?? raw
          : raw;
      if (translated !== raw) {
        (error.response as any).data = { ...(error.response as any).data, message: translated };
      }
    }

    return Promise.reject(error);
  },
);

// ── Mensagens de erro amigáveis em pt-BR (item 18) ─────────────────
// Traduz mensagens técnicas do class-validator/NestJS ("property status
// should not exist", "cell:veiculos_tab:0:fornecedor" etc.) para texto
// compreensível. Quando a API já responde em português, mantém o texto.

const GENERIC_ERROR = "Algo deu errado. Tente novamente em instantes.";

function translateWhitelistMessage(message: string): string | null {
  // class-validator: "property X should not exist"
  const m = message.match(/^property\s+(.+?)\s+should not exist$/i);
  if (m) return `O campo "${m[1]}" não é aceito nesta operação.`;
  // Erros aninhados: "cell:veiculos_tab:0:fornecedor" etc.
  const nested = message.match(/^(.+?):([a-z_]+(?:_tab)?):\d+:([a-z_]+)$/i);
  if (nested) return `Dado inválido no campo "${nested[3]}" (${nested[1]}:${nested[2]}).`;
  return null;
}

export function friendlyErrorMessage(error: unknown): string {
  const err = error as AxiosError<any>;
  const data = err?.response?.data;

  // Sem resposta do servidor
  if (!err?.response) {
    if (err?.code === "ECONNABORTED" || err?.message?.includes("timeout")) {
      return "A conexão demorou demais. Verifique sua internet e tente novamente.";
    }
    return "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.";
  }

  const status = err.response.status;
  const message = data?.message;

  if (Array.isArray(message)) {
    for (const item of message) {
      if (typeof item === "string") {
        const translated = translateWhitelistMessage(item);
        if (translated) return translated;
      }
    }
    const first = message.find((m) => typeof m === "string");
    if (first) return first;
  }

  if (typeof message === "string" && message) {
    const translated = translateWhitelistMessage(message);
    if (translated) return translated;
    return message;
  }

  if (status === 401) return "Sua sessão expirou. Faça login novamente.";
  if (status === 402) return "Este recurso não está disponível no seu plano atual.";
  if (status === 403) return "Você não tem permissão para realizar esta ação.";
  if (status === 404) return "Não encontramos o que você procurava.";
  if (status === 429) return "Muitas solicitações. Aguarde um instante e tente de novo.";
  if (status >= 500) return "Erro interno do servidor. Tente novamente em instantes.";
  return GENERIC_ERROR;
}

// Auth API
export const authApi = {
  register: (data: {
    email: string;
    name: string;
    password: string;
    companyName?: string;
    ref?: string;
    acceptTerms?: boolean;
  }) => api.post("/auth/register", data),

  login: (data: { email: string; password: string }) =>
    api.post("/auth/login", data),

  /** Encerra sessões escolhidas e entra (limite atingido no login). */
  resolveSessions: (data: { token: string; sessionIds: string[] }) =>
    api.post("/auth/sessions/resolve", data),

  googleLogin: (credential: string) =>
    api.post("/auth/google", { credential }),

  logout: () => api.post("/auth/logout"),

  refreshToken: (refreshToken: string) =>
    api.post("/auth/refresh-token", { refreshToken }),

  forgotPassword: (email: string) =>
    api.post("/auth/forgot-password", { email }),

  resetPassword: (token: string, password: string) =>
    api.post("/auth/reset-password", { token, password }),

  verifyEmail: (token: string) => api.post("/auth/verify-email", { token }),

  resendVerification: (email: string) =>
    api.post("/auth/resend-verification", { email }),

  getMe: () => api.get("/auth/me"),

  getSessions: () => api.get("/auth/sessions"),

  revokeSession: (id: string) => api.delete(`/auth/sessions/${id}`),

  revokeAllSessions: () => api.delete("/auth/sessions"),

  deleteAccount: (password?: string) =>
    api.delete("/auth/account", { data: { password } }),

  enable2FA: () => api.post("/auth/2fa/enable"),

  verify2FA: (token: string) => api.post("/auth/2fa/verify", { token }),

  disable2FA: () => api.post("/auth/2fa/disable"),

  completeTwoFactorLogin: (userId: string, token: string, tempToken: string) =>
    api.post("/auth/2fa/verify-login", { userId, token, tempToken }),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post("/auth/change-password", data),
};
