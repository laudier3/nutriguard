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

export interface ContactPayload {
  name: string;
  role?: string;
  email?: string;
  phone?: string;
  isPrimary?: boolean;
}

export interface QueuedItem {
  id: string;
  method: string;
  path: string;
  body: any;
  capturedAt: number;
  /** Criação de cliente offline: contatos para cadastrar após o sync do
   *  cliente (precisam do id retornado pela API). */
  contacts?: ContactPayload[];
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

export function enqueueOffline(method: string, path: string, body: any, contacts?: ContactPayload[]): Promise<void> {
  const item: QueuedItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    method,
    path,
    body,
    capturedAt: Date.now(),
    ...(contacts && contacts.length > 0 ? { contacts } : {}),
  };
  return withStore("readwrite", (store) => {
    store.put(item);
  });
}

/** Criação de cliente offline: o cliente + contatos entram na fila juntos. */
export function enqueueOfflineClient(clientBody: any, contacts: ContactPayload[] = []): Promise<void> {
  return enqueueOffline("POST", "/api/v1/clients", clientBody, contacts);
}

/** Limpa a fila inteira (chamado no logout — itens pendentes pertencem à
 *  sessão anterior e nunca devem sincronizar com outra conta). */
export async function clearOfflineQueue(): Promise<void> {
  try {
    await withStore("readwrite", (store) => {
      return new Promise<void>((resolve, reject) => {
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    });
  } catch {
    // fila vazia ou IndexedDB indisponível: nada a fazer
  }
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
        // Criação de cliente com contatos: cadastra os contatos usando o id
        // retornado. Se o sinal cair no meio, cada contato pendente vira um
        // item próprio da fila (o cliente em si já foi enviado — nunca
        // reenvia o cliente, senão duplicaria).
        if (item.path === "/api/v1/clients" && item.method === "POST" && item.contacts?.length) {
          await syncClientContacts(item.contacts, res, token);
        }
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

/** Cadastra os contatos de um cliente recém-sincronizado. Falhas de rede
 *  viram itens individuais na fila (com o id definitivo do cliente). */
async function syncClientContacts(
  contacts: ContactPayload[],
  clientResponse: Response,
  token: string | null,
): Promise<void> {
  let clientId: string | null = null;
  try {
    const data = await clientResponse.clone().json();
    clientId = data?.id ?? null;
  } catch {
    clientId = null;
  }
  if (!clientId) return; // resposta sem id: contatos ficam de fora (raro)

  for (const contact of contacts) {
    try {
      const res = await fetch(`${API_BASE}/api/v1/clients/${clientId}/contacts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(contact),
        credentials: "include",
      });
      if (!res.ok && res.status < 500) {
        // 4xx: contato inválido — descarta (não reenvia para sempre)
        continue;
      }
      if (!res.ok) {
        // 5xx: reenvia o contato sozinho na próxima rodada
        await enqueueOffline("POST", `/api/v1/clients/${clientId}/contacts`, contact);
      }
    } catch {
      // Sem rede: o contato entra na fila com o id definitivo
      await enqueueOffline("POST", `/api/v1/clients/${clientId}/contacts`, contact);
    }
  }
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
