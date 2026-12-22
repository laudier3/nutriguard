"use client";

/**
 * Item 2 dos diferenciais — fila de respostas OFFLINE.
 *
 * Quando não há conexão, as respostas da inspeção (e a finalização) são
 * guardadas em IndexedDB NESTE aparelho e reenviadas automaticamente ao
 * voltar o sinal (evento 'online', Background Sync do service worker ou
 * na próxima abertura do app).
 *
 * Conflito: cada item guarda capturedAt; na sincronização, respostas cujo
 * updatedAt no servidor é MAIS RECENTE que a resposta local são puladas
 * (a versão mais recente por item vence — nunca apaga resposta) e o
 * ocorrido fica registrado no resultado.
 */

const DB_NAME = "nutriguards-offline";
const STORE = "queue";

export interface QueuedItem {
  id: string;
  method: string;
  path: string;
  body: any;
  capturedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("capturedAt", "capturedAt");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => Promise<T> | T): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    Promise.resolve(fn(store)).then(resolve).catch(reject);
    tx.oncomplete = () => db.close();
  });
}

export function enqueueOffline(method: string, path: string, body: any): Promise<void> {
  const item: QueuedItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    method,
    path,
    body,
    capturedAt: Date.now(),
  };
  return withStore("readwrite", (store) => {
    store.put(item);
  });
}

export async function queueLength(): Promise<number> {
  try {
    return await withStore("readonly", (store) => {
      return new Promise<number>((resolve) => {
        const count = store.count();
        count.onsuccess = () => resolve(count.result);
        count.onerror = () => resolve(0);
      });
    });
  } catch {
    return 0;
  }
}

export async function listQueue(): Promise<QueuedItem[]> {
  try {
    return await withStore("readonly", (store) => {
      return new Promise<QueuedItem[]>((resolve) => {
        const all = store.getAll();
        all.onsuccess = () => resolve((all.result ?? []).sort((a, b) => a.capturedAt - b.capturedAt));
        all.onerror = () => resolve([]);
      });
    });
  } catch {
    return [];
  }
}

function removeItem(id: string): Promise<void> {
  return withStore("readwrite", (store) => {
    store.delete(id);
  });
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export interface SyncResult {
  sent: number;
  skippedConflicts: number;
  failed: number;
  remaining: number;
}

/**
 * Reenvia a fila em ordem. Para respostas de inspeção, compara o
 * updatedAt do servidor com o capturedAt local: versão mais recente vence.
 */
export async function flushOfflineQueue(token: string | null): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, skippedConflicts: 0, failed: 0, remaining: 0 };
  const items = await listQueue();
  if (items.length === 0) return result;

  for (const item of items) {
    try {
      // Resposta de inspeção: verifica se o servidor tem versão mais nova
      if (item.path.match(/\/inspections\/[^/]+\/answers$/) && item.method === "POST") {
        const inspectionId = item.path.split("/")[4];
        const conflict = await answerIsOutdated(token, inspectionId, item);
        if (conflict) {
          await removeItem(item.id);
          result.skippedConflicts++;
          continue;
        }
      }

      const res = await fetch(`${API_BASE}${item.path}`, {
        method: item.method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(item.body),
        credentials: "include",
      });

      if (res.ok || res.status === 409) {
        await removeItem(item.id);
        result.sent++;
      } else if (res.status >= 400 && res.status < 500) {
        // Requisição inválida (não faz sentido reenviar) — descarta
        await removeItem(item.id);
        result.failed++;
      } else {
        // Sem rede ou erro do servidor: para o flush e mantém o item
        result.failed++;
        break;
      }
    } catch {
      // Offline: mantém o item e para
      result.failed++;
      break;
    }
  }

  result.remaining = await queueLength();
  return result;
}

/** true quando o servidor tem uma resposta mais recente que a fila local. */
async function answerIsOutdated(token: string | null, inspectionId: string, item: QueuedItem): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/inspections/${inspectionId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!res.ok) return false; // sem dados: deixa o upsert decidir
    const inspection = await res.json();
    const serverMap = inspection.answerMap ?? {};
    const questionId = item.body?.answers?.[0]?.questionId ?? item.body?.questionId;
    const serverAnswer = questionId ? serverMap[questionId] : null;
    if (!serverAnswer?.updatedAt) return false;
    return new Date(serverAnswer.updatedAt).getTime() > item.capturedAt;
  } catch {
    return false;
  }
}
