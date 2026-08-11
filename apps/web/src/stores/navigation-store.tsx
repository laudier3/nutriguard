'use client';

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';

interface NavigationContextType {
  isLoading: boolean;
  startLoading: () => void;
  stopLoading: () => void;
}

const NavigationContext = createContext<NavigationContextType>({
  isLoading: false,
  startLoading: () => {},
  stopLoading: () => {},
});

export function useNavigationLoading() {
  return useContext(NavigationContext);
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const loadingCount = useRef(0);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  const startLoading = useCallback(() => {
    clearAllTimers();
    loadingCount.current += 1;
    setIsLoading(true);
  }, [clearAllTimers]);

  const stopLoading = useCallback(() => {
    // Pequeno delay pra animação completar antes de esconder
    const timer = setTimeout(() => {
      loadingCount.current = Math.max(0, loadingCount.current - 1);
      if (loadingCount.current === 0) {
        setIsLoading(false);
      }
    }, 150);
    timersRef.current.push(timer);
  }, []);

  return (
    <NavigationContext.Provider value={{ isLoading, startLoading, stopLoading }}>
      {children}
    </NavigationContext.Provider>
  );
}
