"use client";

/**
 * Rascunho local da inspeção (IndexedDB do aparelho).
 *
 * Reteste de 23/12: cada resposta/observação/foto precisa ser salva NA HORA,
 * sem depender de "Próxima seção" ou de conexão. Este módulo guarda o estado
 * completo das respostas por inspeção no aparelho:
 *
 *  - autosave com debounce a cada mudança (o usuário nunca perde resposta,
 *    nem recarregando a página nem fechando o app);
 *  - restauração no load (o servidor continua sendo a fonte oficial; o
 *    rascunho local só vence quando tem edição mais recente que o servidor);
 *  - limpeza por pergunta após o servidor confirmar o envio (submitAnswers
 *    com sucesso) — o que já foi sincronizado não fica duplicado no draft.
 *
 * Nada aqui sai do aparelho: a fila de ENVIO é outra coisa (offline-queue.ts).
 */

const DB_NAME = "nutriguards-drafts";
const STORE = "drafts";

export interface DraftAnswer {
  questionId: string;
  sectionId: string;
  value: any;
  answered: boolean;
  notes: string;
  photos: string[];
  /** Momento da última edição local — usado para decidir quem vence no merge */
  savedAt: number;
}

export interface InspectionDraft {
  inspectionId: string;
  answers: Record<string, DraftAnswer>;
  savedAt: number;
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
        db.createObjectStore(STORE, { keyPath: "inspectionId" });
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

/** Salva o rascunho completo da inspeção (chamado com debounce). */
export async function saveInspectionDraft(
  inspectionId: string,
  answers: Record<string, DraftAnswer>,
): Promise<void> {
  try {
    const draft: InspectionDraft = { inspectionId, answers, savedAt: Date.now() };
    await withStore("readwrite", (store) => store.put(draft));
  } catch {
    // aparelho sem IndexedDB: segue sem rascunho
  }
}

/** Carrega o rascunho da inspeção (null = nunca salvo neste aparelho). */
export async function loadInspectionDraft(inspectionId: string): Promise<InspectionDraft | null> {
  try {
    return await withStore("readonly", (store) => {
      return new Promise<InspectionDraft | null>((resolve) => {
        const req = store.get(inspectionId);
        req.onsuccess = () => resolve((req.result as InspectionDraft) ?? null);
        req.onerror = () => resolve(null);
      });
    });
  } catch {
    return null;
  }
}

/** Remove SOMENTE as perguntas confirmadas pelo servidor. */
export async function removeInspectionDraftQuestions(
  inspectionId: string,
  questionIds: string[],
): Promise<void> {
  if (questionIds.length === 0) return;
  try {
    await withStore("readwrite", (store) => {
      return new Promise<void>((resolve, reject) => {
        const req = store.get(inspectionId);
        req.onsuccess = () => {
          const draft = req.result as InspectionDraft | undefined;
          if (!draft) { resolve(); return; }
          for (const qid of questionIds) delete draft.answers[qid];
          if (Object.keys(draft.answers).length === 0) {
            const del = store.delete(inspectionId);
            del.onsuccess = () => resolve();
            del.onerror = () => reject(del.error);
          } else {
            const put = store.put(draft);
            put.onsuccess = () => resolve();
            put.onerror = () => reject(put.error);
          }
        };
        req.onerror = () => reject(req.error);
      });
    });
  } catch {
    // nada a fazer
  }
}

/** Apaga o rascunho inteiro (inspeção concluída/cancelada). */
export async function clearInspectionDraft(inspectionId: string): Promise<void> {
  try {
    await withStore("readwrite", (store) => {
      return new Promise<void>((resolve, reject) => {
        const req = store.delete(inspectionId);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    });
  } catch {
    // nada a fazer
  }
}
