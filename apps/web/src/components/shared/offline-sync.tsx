"use client";

import { useEffect, useRef, useState } from "react";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { flushOfflineQueue, queueLength, type SyncResult } from "@/lib/offline-queue";

/**
 * Item 2 dos diferenciais — sincronização offline.
 *  - banner "Você está offline — as respostas estão salvas neste aparelho"
 *  - ao voltar o sinal (evento online, Background Sync do SW ou montagem),
 *    esvazia a fila e confirma "Tudo sincronizado";
 *  - dispara window 'ng:offline-synced' para as telas recarregarem
 *    (ex.: gerar o relatório pendente).
 */
export function OfflineSync() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [pending, setPending] = useState(0);
  const flushingRef = useRef(false);

  // Reteste 23/12 (item 3): publica o estado COMPLETO para o header —
  // Online / Offline / Sincronizando / Tudo sincronizado / Erro + retry.
  const publishState = (
    online: boolean,
    pendingCount: number,
    extra: { flushing?: boolean; status?: 'synced' | 'error' } = {},
  ) => {
    window.dispatchEvent(new CustomEvent("ng:offline-state", {
      detail: { online, pending: pendingCount, ...extra },
    }));
  };

  const refreshPending = async (online = true) => {
    let count = 0;
    try {
      count = await queueLength();
    } catch {
      count = 0;
    }
    setPending(count);
    publishState(online, count);
    return count;
  };

  const flush = async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    // Reteste 23/12 (item 2): o estado "Sincronizando…" fica visível por
    // pelo menos 800ms — antes, filas pequenas sincronizavam tão rápido
    // que o React nem chegava a renderizar o estado intermediário.
    const startedAt = Date.now();
    publishState(true, pending, { flushing: true });
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      const result: SyncResult = await flushOfflineQueue(token);
      const count = await refreshPending(true);
      const elapsed = Date.now() - startedAt;
      if (elapsed < 800) await new Promise((r) => setTimeout(r, 800 - elapsed));
      if (result.sent > 0) {
        toast.success(
          result.skippedConflicts > 0
            ? `Tudo sincronizado (${result.sent} item(ns)${result.skippedConflicts > 0 ? `, ${result.skippedConflicts} versão mais recente mantida` : ""}).`
            : "Tudo sincronizado",
          { id: "offline-sync" },
        );
        window.dispatchEvent(new CustomEvent("ng:offline-synced"));
        // estado "Tudo sincronizado" visível por alguns segundos no header
        publishState(true, count, { status: 'synced' });
        setTimeout(() => publishState(true, count), 5000);
      } else if (result.failed > 0 && navigator.onLine) {
        // Reteste 23/12 (item 3): falha de sincronização — erro em linguagem
        // simples com "Tentar de novo", sem perder a fila (ela permanece).
        publishState(true, count, { status: 'error' });
        toast.error('Não foi possível sincronizar agora. Suas respostas continuam salvas neste aparelho.', {
          id: 'offline-sync-error',
          duration: 10000,
          action: {
            label: 'Tentar de novo',
            onClick: () => { void flush(); },
          },
        });
      }
    } finally {
      flushingRef.current = false;
    }
  };

  useEffect(() => {
    const boot = async () => {
      await refreshPending(navigator.onLine);
    };
    void boot();

    const onOnline = () => {
      setIsOnline(true);
      publishState(true, pending, { flushing: true });
      flush();
    };
    const onOffline = () => {
      setIsOnline(false);
      publishState(false, pending);
    };
    const onRetry = () => {
      if (navigator.onLine) flush();
    };

    // SW: Background Sync pediu o flush (conectividade voltou)
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "SYNC_REQUESTED" || event.data?.type === "SYNC_COMPLETED") {
        setIsOnline(true);
        flush();
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("ng:retry-sync", onRetry);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("ng:retry-sync", onRetry);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isOnline && pending === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-sm border-b bg-blue-50 border-blue-200 text-blue-900">
      {!isOnline ? (
        <span className="flex items-center gap-2">
          <WifiOff className="h-4 w-4" />
          <strong>Você está offline</strong> — as respostas estão salvas neste aparelho
        </span>
      ) : (
        <span className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Sincronizando {pending} item(ns)…
        </span>
      )}
      {isOnline && pending === 0 && (
        <span className="flex items-center gap-2 text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Tudo sincronizado
        </span>
      )}
    </div>
  );
}
