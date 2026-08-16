"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useNavigationLoading } from "@/stores/navigation-store";

/**
 * Barra de loading fininha no topo da página.
 *
 * Dispara ao clicar em QUALQUER botão ou link interno — seja Link,
 * router.push, botão de salvar/deletar, etc. — e completa quando:
 * 1. a rota muda (pathname/searchParams) e os requests da API terminam;
 * 2. os requests em voo zeram (ex: terminar de salvar um formulário);
 * 3. nada aconteceu depois do tempo de fallback (ex: abrir um diálogo).
 *
 * A barra fica visível por no mínimo ~500ms pra não "piscar"
 * em ações instantâneas. Inspirada no NProgress: barra de ~3px
 * com efeito "trickle" que acelera no início e desacelera antes
 * de completar.
 *
 * Exceções (não mostram loading):
 * - elementos com atributo data-no-loading (toggles de UI, hamburger, tema...)
 * - links externos, âncoras (#), mailto/tel, download e target="_blank"
 * - gatilhos de dropdown/select (aria-haspopup) e itens de menu/tab
 */

const MIN_VISIBLE_MS = 500; // tempo mínimo visível — evita piscar
const FALLBACK_MS = 650; // se nada aconteceu (sem navegação, sem request), completa
const SAFETY_MS = 8000; // trava de segurança: nunca fica presa
const TRICKLE_MAX = 90; // a animação "trickle" nunca passa de 90%

const shouldTrackLink = (anchor: HTMLAnchorElement) => {
  const href = anchor.getAttribute("href") || "";
  if (!href || href.startsWith("#")) return false;
  if (
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("//")
  )
    return false;
  if (href.startsWith("mailto:") || href.startsWith("tel:")) return false;
  if (anchor.hasAttribute("download")) return false;
  if (anchor.target === "_blank") return false;
  return true;
};

export function TopLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isLoading: storeLoading } = useNavigationLoading();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  const startedRef = useRef(false);
  const startTimeRef = useRef(0);
  const animFrameRef = useRef(0);
  const fetchesRef = useRef(0); // requests axios em voo
  const prevPathRef = useRef(pathname);
  const prevSearchRef = useRef(searchParams);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timersRef.current.push(t);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  const complete = useCallback(() => {
    if (!startedRef.current) return;
    startedRef.current = false;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
    clearTimers();

    // Respeita o tempo mínimo visível antes de sumir
    const elapsed = Date.now() - startTimeRef.current;
    const wait = Math.max(0, MIN_VISIBLE_MS - elapsed);

    later(() => {
      setProgress(100);
      later(() => {
        setVisible(false);
        setProgress(0);
      }, 250);
    }, wait);
  }, [later, clearTimers]);

  const start = useCallback(() => {
    if (startedRef.current) return; // já está rodando
    clearTimers(); // limpa timers pendentes de um ciclo anterior
    startedRef.current = true;
    startTimeRef.current = Date.now();
    setVisible(true);
    setProgress(0);

    const animate = () => {
      if (!startedRef.current) return;
      const elapsed = Date.now() - startTimeRef.current;
      // Curva logarítmica: rápido no início (~25% em 200ms), desacelera até 90%
      const pct = Math.min(TRICKLE_MAX, 95 * (1 - Math.exp(-elapsed / 700)));
      setProgress(pct);

      if (pct < TRICKLE_MAX) {
        animFrameRef.current = requestAnimationFrame(animate);
      }
    };
    animFrameRef.current = requestAnimationFrame(animate);

    // Trava de segurança: nunca fica presa
    later(complete, SAFETY_MS);

    // Fallback: se nada aconteceu (sem navegação, sem request em voo),
    // completa logo depois do tempo mínimo — cobre abrir diálogo, toggle, etc.
    later(() => {
      if (startedRef.current && fetchesRef.current === 0) complete();
    }, FALLBACK_MS);
  }, [later, clearTimers, complete]);

  // Gatilho 1: clique em qualquer botão ou link interno (capture phase,
  // pega Link, router.push em onClick, submits, etc.)
  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest("[data-no-loading]")) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (anchor) {
        if (shouldTrackLink(anchor)) start();
        return;
      }

      const button = target.closest('button, [role="button"]');
      if (!button) return;
      // Dropdowns, selects, tabs e afins não carregam página
      if (
        button.closest(
          '[aria-haspopup], [role="menu"], [role="listbox"], [role="tablist"]',
        )
      )
        return;
      if (button.getAttribute("aria-disabled") === "true") return;
      if (button instanceof HTMLButtonElement && button.disabled) return;

      start();
    };

    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
  }, [start]);

  // Gatilho 2: NavigationProvider (NavLink antecipa o clique)
  useEffect(() => {
    if (storeLoading && !startedRef.current) start();
  }, [storeLoading, start]);

  // Completa quando a rota muda — se houver requests em voo, espera
  // eles terminarem (o listener de fetching-end completa depois)
  const settle = useCallback(() => {
    later(() => {
      if (fetchesRef.current === 0) complete();
    }, 150);
  }, [later, complete]);

  useEffect(() => {
    if (pathname !== prevPathRef.current) {
      prevPathRef.current = pathname;
      settle();
    }
  }, [pathname, settle]);

  // searchParams também pode mudar sem pathname (ex: ?tab=X, ?page=2)
  useEffect(() => {
    if (searchParams !== prevSearchRef.current) {
      prevSearchRef.current = searchParams;
      settle();
    }
  }, [searchParams, settle]);

  // Requests da API: completa quando o último request em voo terminar
  useEffect(() => {
    const onFetchingStart = () => {
      fetchesRef.current += 1;
    };
    const onFetchingEnd = () => {
      fetchesRef.current = Math.max(0, fetchesRef.current - 1);
      if (fetchesRef.current === 0) complete();
    };

    window.addEventListener("ng:fetching-start", onFetchingStart);
    window.addEventListener("ng:fetching-end", onFetchingEnd);
    return () => {
      window.removeEventListener("ng:fetching-start", onFetchingStart);
      window.removeEventListener("ng:fetching-end", onFetchingEnd);
    };
  }, [complete]);

  // Cleanup ao desmontar
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      clearTimers();
    };
  }, [clearTimers]);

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
          transition:
            progress === 100 ? "width 200ms ease-out" : "width 80ms linear",
          boxShadow: "0 0 10px rgba(16, 185, 129, 0.6)",
        }}
      />
      {/* Brilho animado sobre a barra */}
      {progress < 100 && (
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            style={{
              left: `${progress}%`,
              transition: "left 80ms linear",
            }}
          />
        </div>
      )}
    </div>
  );
}
