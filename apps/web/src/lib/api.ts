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

    return Promise.reject(error);
  },
);

// Auth API
export const authApi = {
  register: (data: {
    email: string;
    name: string;
    password: string;
    companyName?: string;
    ref?: string;
  }) => api.post("/auth/register", data),

  login: (data: { email: string; password: string }) =>
    api.post("/auth/login", data),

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
