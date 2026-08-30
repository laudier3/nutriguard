"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useNavigationLoading } from "@/stores/navigation-store";
import { shouldTrackLink } from "@/lib/navigation";

/**
 * Loading de tela cheia com o ícone do site no centro.
 *
 * Dispara APENAS em navegação entre páginas — clique em Link interno
 * ou NavLink (via NavigationProvider) — e completa quando:
 * 1. a rota muda (pathname/searchParams) e os requests da API terminam;
 * 2. os requests em voo zeram;
 * 3. nada aconteceu depois do tempo de fallback.
 *
 * Botões de salvar, diálogos etc. NÃO disparam o overlay (ficam com
 * o TopLoader). Fica visível por no mínimo ~350ms pra não "piscar"
 * em navegações instantâneas, com fade-out suave ao completar.
 */

const MIN_VISIBLE_MS = 350; // tempo mínimo visível — evita piscar
const FALLBACK_MS = 700; // se nada aconteceu (sem navegação, sem request), completa
const SAFETY_MS = 8000; // trava de segurança: nunca fica preso
const FADE_OUT_MS = 200; // duração do fade-out

export function PageLoading() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isLoading: storeLoading } = useNavigationLoading();
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  const startedRef = useRef(false);
  const startTimeRef = useRef(0);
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
    clearTimers();

    // Respeita o tempo mínimo visível antes de sumir
    const elapsed = Date.now() - startTimeRef.current;
    const wait = Math.max(0, MIN_VISIBLE_MS - elapsed);

    later(() => {
      setFading(true);
      later(() => {
        setVisible(false);
        setFading(false);
      }, FADE_OUT_MS);
    }, wait);
  }, [later, clearTimers]);

  const start = useCallback(() => {
    if (startedRef.current) return; // já está rodando
    clearTimers(); // limpa timers pendentes de um ciclo anterior
    startedRef.current = true;
    startTimeRef.current = Date.now();
    setFading(false);
    setVisible(true);

    // Trava de segurança: nunca fica preso
    later(complete, SAFETY_MS);

    // Fallback: se nada aconteceu (sem navegação, sem request em voo),
    // completa logo depois do tempo mínimo — cobre clique em link da
    // própria página, navegação cancelada, etc.
    later(() => {
      if (startedRef.current && fetchesRef.current === 0) complete();
    }, FALLBACK_MS);
  }, [later, clearTimers, complete]);

  // Gatilho 1: clique em link interno (capture phase, pega Link do Next
  // e <a> comuns — ignora elementos com data-no-loading)
  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest("[data-no-loading]")) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (anchor && shouldTrackLink(anchor)) start();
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
    return () => clearTimers();
  }, [clearTimers]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando página"
      className={`fixed inset-0 z-[9990] flex items-center justify-center bg-background/70 backdrop-blur-sm animate-fade-in transition-opacity duration-200 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          {/* Anel girando ao redor do ícone */}
          <div className="absolute -inset-3 rounded-full border-2 border-transparent border-t-primary border-r-primary/30 animate-spin" />
          <img
            src="/icon.svg"
            alt="NutriGuards"
            width={56}
            height={56}
            className="w-14 h-14 rounded-xl shadow-lg animate-pulse-glow"
          />
        </div>
        <p className="text-sm font-medium text-muted-foreground">
          Carregando...
        </p>
      </div>
    </div>
  );
}
