'use client';

import { useEffect, useState, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useNavigationLoading } from '@/stores/navigation-store';

/**
 * Barra de loading fininha no topo da página.
 * Dispara automaticamente em qualquer navegação entre rotas —
 * seja por Link, router.push, ou botão "Novo".
 *
 * Inspirada no NProgress: barra de ~3px com efeito "trickle"
 * que acelera no início e desacelera antes de completar.
 *
 * Dois gatilhos:
 * 1. Mudança de pathname (cobre router.push, botões "Novo", etc.)
 * 2. NavigationProvider.startLoading (cobre NavLink, que antecipa o clique)
 */
export function TopLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isLoading: storeLoading } = useNavigationLoading();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const animFrameRef = useRef<number>(0);
  const startedRef = useRef(false);
  const prevPathRef = useRef(pathname);

  // Gatilho 1: NavigationProvider (NavLink antecipa o clique)
  useEffect(() => {
    if (storeLoading && !startedRef.current) {
      start();
    }
  }, [storeLoading]);

  // Gatilho 2: pathname mudou (cobre router.push e qualquer navegação)
  useEffect(() => {
    if (pathname !== prevPathRef.current) {
      prevPathRef.current = pathname;
      start();
    }
  }, [pathname]);

  // searchParams também pode mudar sem pathname (ex: ?tab=X)
  useEffect(() => {
    if (startedRef.current) {
      complete();
    }
  }, [searchParams]);

  // Auto-completa quando a rota estabiliza (novo conteúdo renderizado)
  useEffect(() => {
    if (startedRef.current) {
      const t = setTimeout(() => complete(), 150);
      return () => clearTimeout(t);
    }
  }, [pathname]);

  const start = () => {
    startedRef.current = true;
    setVisible(true);
    setProgress(0);

    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      // Curva logarítmica: rápido no início (~25% em 200ms), desacelera até 90%
      const pct = Math.min(90, 95 * (1 - Math.exp(-elapsed / 700)));
      setProgress(pct);

      if (startedRef.current && pct < 90) {
        animFrameRef.current = requestAnimationFrame(animate);
      }
    };
    animFrameRef.current = requestAnimationFrame(animate);

    // Safety: esconde após 20s se não completar
    const safetyTimer = setTimeout(() => {
      if (startedRef.current) complete();
    }, 20000);

    return () => clearTimeout(safetyTimer);
  };

  const complete = () => {
    if (!startedRef.current) return;
    startedRef.current = false;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }

    setProgress(100);
    const t = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 250);

    return () => clearTimeout(t);
  };

  // Cleanup ao desmontar
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(progress)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="fixed top-0 left-0 right-0 z-[9999] pointer-events-none"
    >
      <div
        className="h-[3px] bg-gradient-to-r from-primary via-emerald-400 to-primary"
        style={{
          width: `${progress}%`,
          transition: progress === 100 ? 'width 200ms ease-out' : 'width 80ms linear',
          boxShadow: '0 0 10px rgba(16, 185, 129, 0.6)',
        }}
      />
      {/* Brilho animado sobre a barra */}
      {progress < 100 && (
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            style={{
              left: `${progress}%`,
              transition: 'left 80ms linear',
            }}
          />
        </div>
      )}
    </div>
  );
}
