'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { authApi } from '@/lib/api';

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  companyId: string | null;
  avatar?: string;
  phone?: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  requiresTwoFactor: boolean;
  tempToken: string | null;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (data: { email: string; name: string; password: string; companyName?: string }) => Promise<void>;
  logout: () => Promise<void>;
  completeTwoFactor: (userId: string, token: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isLoading: true,
    isAuthenticated: false,
    requiresTwoFactor: false,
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
              tempToken: null,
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

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await authApi.login({ email, password });

    if (data.requiresTwoFactor) {
      setState({
        user: null,
        isLoading: false,
        isAuthenticated: false,
        requiresTwoFactor: true,
        tempToken: data.tempToken,
      });
      return;
    }

    localStorage.setItem('access_token', data.accessToken);
    localStorage.setItem('refresh_token', data.refreshToken);
    localStorage.setItem('user_data', JSON.stringify(data.user));

    setState({
      user: data.user,
      isLoading: false,
      isAuthenticated: true,
      requiresTwoFactor: false,
      tempToken: null,
    });
  }, []);

  const register = useCallback(async (registerData: {
    email: string;
    name: string;
    password: string;
    companyName?: string;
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
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_data');
      setState({
        user: null,
        isLoading: false,
        isAuthenticated: false,
        requiresTwoFactor: false,
        tempToken: null,
      });
    }
  }, []);

  const completeTwoFactor = useCallback(async (userId: string, token: string) => {
    const { data } = await authApi.completeTwoFactorLogin(userId, token);

    localStorage.setItem('access_token', data.accessToken);
    localStorage.setItem('refresh_token', data.refreshToken);
    localStorage.setItem('user_data', JSON.stringify(data.user));

    setState({
      user: data.user,
      isLoading: false,
      isAuthenticated: true,
      requiresTwoFactor: false,
      tempToken: null,
    });
  }, []);

  const refreshUser = useCallback(async () => {
    if (state.user) {
      const storedUser = localStorage.getItem('user_data');
      if (storedUser) {
        try {
          setState((prev) => ({ ...prev, user: JSON.parse(storedUser) }));
        } catch {
          // Invalid JSON
        }
      }
    }
  }, [state.user]);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        register,
        logout,
        completeTwoFactor,
        refreshUser,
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
