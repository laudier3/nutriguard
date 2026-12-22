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

  const refreshPending = async () => {
    try {
      setPending(await queueLength());
    } catch {
      setPending(0);
    }
  };

  const flush = async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      const result: SyncResult = await flushOfflineQueue(token);
      await refreshPending();
      if (result.sent > 0) {
        toast.success(
          result.skippedConflicts > 0
            ? `Tudo sincronizado (${result.sent} item(ns)${result.skippedConflicts > 0 ? `, ${result.skippedConflicts} versão mais recente mantida` : ""}).`
            : "Tudo sincronizado",
          { id: "offline-sync" },
        );
        window.dispatchEvent(new CustomEvent("ng:offline-synced"));
      }
    } finally {
      flushingRef.current = false;
    }
  };

  useEffect(() => {
    refreshPending();

    const onOnline = () => {
      setIsOnline(true);
      flush();
    };
    const onOffline = () => setIsOnline(false);

    // SW: Background Sync pediu o flush (conectividade voltou)
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "SYNC_REQUESTED" || event.data?.type === "SYNC_COMPLETED") {
        setIsOnline(true);
        flush();
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
    };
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
