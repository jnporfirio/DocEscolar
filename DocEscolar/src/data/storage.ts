
import { SchoolDatabase } from '../types/school';
import {
  CURRENT_DB_VERSION,
  EMPTY_SCHOOL_DATA,
  MIRROR_STORAGE_KEY,
  findInvalidYears,
  normalizeDatabaseWithWarnings,
  readSyncMirrorRaw,
  type InvalidYearInfo,
} from './initialData';

const IDB_NAME = 'DocEscolarDB';
const IDB_VERSION = 1;
const STORE_NAME = 'database';
const RECORD_KEY = 'main';

let cachedDBPromise: Promise<IDBDatabase> | null = null;

export type LoadDatabaseResult =
  | {
      ok: true;
      data: SchoolDatabase;
      warnings: string[];
      lastSavedAt: string | null;
    }
  | {
      ok: false;
      error: string;
    }
  | {
      ok: false;
      error: string;
      /** Stored data contains years outside 2027–2040 and must NOT be remapped silently. */
      invalidYears: InvalidYearInfo;
      /** The raw stored data, kept untouched so the UI can ask before remapping. */
      pendingRaw: Partial<SchoolDatabase>;
    };

/**
 * Applies the invalid-year remap ONLY after the user explicitly confirmed it
 * in the UI. Used by the confirmation screen; never called on plain load.
 */
export function confirmInvalidYearLoad(raw: Partial<SchoolDatabase>): LoadDatabaseResult {
  try {
    const normalized = normalizeDatabaseWithWarnings(raw);
    return {
      ok: true,
      data: normalized.db,
      warnings: normalized.warnings,
      lastSavedAt: normalized.db.savedAt ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Falha ao validar dados salvos: ${err.message}`
          : 'Falha ao validar dados salvos. Nenhum registro foi apagado.',
    };
  }
}

export interface SaveDatabaseOptions {
  /** Must be true ONLY when the user explicitly confirmed emptying the entire database */
  allowEmptyOverwrite?: boolean;
}

function isValidDbShape(val: unknown): val is Partial<SchoolDatabase> {
  if (!val || typeof val !== 'object') return false;
  const rec = val as Record<string, unknown>;
  return Array.isArray(rec.classes) && Array.isArray(rec.students);
}

function hasAnyData(db: Pick<SchoolDatabase, 'classes' | 'students'> | Partial<SchoolDatabase>): boolean {
  const cLen = Array.isArray(db.classes) ? db.classes.length : 0;
  const sLen = Array.isArray(db.students) ? db.students.length : 0;
  return cLen > 0 || sLen > 0;
}

function openDB(): Promise<IDBDatabase> {
  if (cachedDBPromise) return cachedDBPromise;

  cachedDBPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDBPromise = null;
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        cachedDBPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      cachedDBPromise = null;
      reject(request.error ?? new Error('Falha ao abrir o banco local (IndexedDB).'));
    };
  });

  return cachedDBPromise;
}

async function readIdbRecord(idb: IDBDatabase): Promise<unknown> {
  return new Promise<unknown>((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao ler dados do IndexedDB.'));
  });
}

/**
 * Synchronous localStorage mirror written on every save so closing the tab immediately
 * after an edit never loses the last change.
 */
export function writeSyncMirror(data: SchoolDatabase): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(MIRROR_STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Não foi possível gravar o espelho síncrono no localStorage.',
    };
  }
}

/**
 * Apaga TODOS os registros salvos neste computador (Bug 4 — ao fechar o
 * .exe, nada pode ficar guardado): apaga o banco IndexedDB, o espelho
 * síncrono do localStorage e os caches do navegador. Nunca joga erro:
 * se alguma parte falhar, as outras ainda são tentadas.
 *
 * ATENÇÃO: quem chama precisa primeiro deixar o salvamento automático
 * quieto (não pode haver gravação pendente depois da limpeza) — no App,
 * isso é feito esperando a fila de salvamento e marcando o banco como
 * não pronto antes de chamar esta função.
 */
export async function clearAllLocalData(): Promise<void> {
  try {
    localStorage.removeItem(MIRROR_STORAGE_KEY);
  } catch {
    // Sem acesso ao localStorage: segue para o resto.
  }
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('docescolar')) keys.push(key);
    }
    keys.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignora e segue.
      }
    });
  } catch {
    // Sem acesso ao localStorage: segue para o resto.
  }

  // Fecha a conexão aberta (se houver) e apaga o banco IndexedDB.
  try {
    const idb = await openDB();
    idb.close();
    cachedDBPromise = null;
  } catch {
    cachedDBPromise = null;
  }
  await new Promise<void>((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve();
    const req = indexedDB.deleteDatabase(IDB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });

  // Apaga os caches do navegador (inclui o cache do PWA, se houver).
  try {
    if (typeof caches !== 'undefined') {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name).catch(() => false)));
    }
  } catch {
    // Sem acesso aos caches: segue.
  }
}

/**
 * Safely loads the school database from IndexedDB (comparing with synchronous mirror if newer).
 * NEVER erases existing data on version mismatch or IndexedDB failure — returns `{ ok: false }`
 * so the UI displays an error screen with "Tentar novamente" and locks saving until load succeeds.
 */
export async function loadDatabaseAsync(): Promise<LoadDatabaseResult> {
  let idbRecord: unknown = undefined;
  let idbAvailable = true;

  try {
    const idb = await openDB();
    idbRecord = await readIdbRecord(idb);
  } catch (err) {
    idbAvailable = false;
    const message =
      err instanceof Error
        ? err.message
        : 'Não foi possível acessar o banco local (IndexedDB).';
    return {
      ok: false,
      error: `Erro ao carregar o banco de dados local: ${message}. Nenhum dado foi apagado ou sobrescrito. Clique em "Tentar novamente".`,
    };
  }

  // If IndexedDB returned something, validate it strictly — NEVER overwrite corrupt data with empty DB!
  if (idbRecord !== undefined && idbRecord !== null) {
    if (!isValidDbShape(idbRecord)) {
      return {
        ok: false,
        error:
          'Os dados encontrados no banco local estão corrompidos ou incompletos. Para proteger seus registros, o salvamento foi bloqueado e nada foi apagado.',
      };
    }

    const storedVersion = typeof idbRecord.version === 'number' ? idbRecord.version : 1;
    if (storedVersion > CURRENT_DB_VERSION) {
      return {
        ok: false,
        error: `O banco salvo pertence a uma versão mais recente do DocEscolar (v${storedVersion}, atual v${CURRENT_DB_VERSION}). Atualize o aplicativo antes de continuar; nenhum dado foi alterado.`,
      };
    }

    // Check if synchronous localStorage mirror has a newer valid write (e.g., tab closed mid-save)
    let chosenRaw: Partial<SchoolDatabase> = idbRecord;
    const warnings: string[] = [];

    const mirror = readSyncMirrorRaw();
    if (mirror && isValidDbShape(mirror.raw)) {
      const mirrorVer = typeof mirror.raw.version === 'number' ? mirror.raw.version : 1;
      const mirrorSavedAt = typeof mirror.raw.savedAt === 'string' ? mirror.raw.savedAt : '';
      const idbSavedAt = typeof idbRecord.savedAt === 'string' ? idbRecord.savedAt : '';
      if (
        mirrorVer <= CURRENT_DB_VERSION &&
        mirrorSavedAt &&
        (!idbSavedAt || mirrorSavedAt > idbSavedAt) &&
        (hasAnyData(mirror.raw) || !hasAnyData(idbRecord))
      ) {
        chosenRaw = mirror.raw;
        warnings.push(
          'A última alteração foi recuperada automaticamente do espelho de segurança local.'
        );
      }
    }

    try {
      // Invalid years must NEVER be remapped silently on load: ask first.
      const invalidYears = findInvalidYears(chosenRaw);
      if (invalidYears) {
        return {
          ok: false,
          error: `Ano inválido no arquivo. Anos aceitos: 2027 a 2040. (Encontrado: ${invalidYears.found.join(', ')})`,
          invalidYears,
          pendingRaw: chosenRaw,
        };
      }
      const normalized = normalizeDatabaseWithWarnings(chosenRaw);
      if (storedVersion !== CURRENT_DB_VERSION) {
        normalized.warnings.unshift(
          `Banco migrado com segurança da versão v${storedVersion} para v${CURRENT_DB_VERSION} mantendo todas as turmas e alunos.`
        );
      }
      return {
        ok: true,
        data: normalized.db,
        warnings: [...warnings, ...normalized.warnings],
        lastSavedAt: normalized.db.savedAt ?? null,
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Falha ao validar dados salvos: ${err.message}`
            : 'Falha ao validar dados salvos. Nenhum registro foi apagado.',
      };
    }
  }

  // IndexedDB is genuinely empty (first open): check synchronous mirror / legacy localStorage keys
  if (idbAvailable) {
    const mirror = readSyncMirrorRaw();
    if (mirror) {
      const mirrorVer = typeof mirror.raw.version === 'number' ? mirror.raw.version : 1;
      if (mirrorVer > CURRENT_DB_VERSION) {
        return {
          ok: false,
          error: `O backup local pertence a uma versão mais recente (v${mirrorVer}). Atualize o aplicativo antes de continuar.`,
        };
      }
      try {
        // Invalid years must NEVER be remapped silently on load: ask first.
        const invalidYears = findInvalidYears(mirror.raw);
        if (invalidYears) {
          return {
            ok: false,
            error: `Ano inválido no arquivo. Anos aceitos: 2027 a 2040. (Encontrado: ${invalidYears.found.join(', ')})`,
            invalidYears,
            pendingRaw: mirror.raw,
          };
        }
        const normalized = normalizeDatabaseWithWarnings(mirror.raw);
        return {
          ok: true,
          data: normalized.db,
          warnings: normalized.warnings,
          lastSavedAt: normalized.db.savedAt ?? null,
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? `Erro ao recuperar dados do armazenamento local: ${err.message}`
              : 'Erro ao recuperar dados do armazenamento local.',
        };
      }
    }
  }

  return {
    ok: true,
    data: EMPTY_SCHOOL_DATA,
    warnings: [],
    lastSavedAt: null,
  };
}

/**
 * Persists the school database immediately to both synchronous localStorage mirror and IndexedDB.
 * Refuses to overwrite a populated database with an empty one unless explicitly confirmed.
 * Throws on failure so the UI never swallows save errors silently.
 */
export async function saveDatabaseAsync(
  data: SchoolDatabase,
  options: SaveDatabaseOptions = {}
): Promise<SchoolDatabase> {
  const stamped: SchoolDatabase = {
    ...data,
    version: CURRENT_DB_VERSION,
    savedAt: new Date().toISOString(),
  };

  const idb = await openDB();

  // Safety guard: refuse overwriting a non-empty DB with an empty DB unless explicitly allowed
  if (!hasAnyData(stamped) && !options.allowEmptyOverwrite) {
    const existing = await readIdbRecord(idb);
    if (isValidDbShape(existing) && hasAnyData(existing)) {
      throw new Error(
        'Proteção de dados ativada: bloqueada tentativa de salvar um banco vazio por cima de um banco com alunos ou turmas.'
      );
    }
  }

  // Write synchronous mirror first so sudden tab close keeps the latest edit
  writeSyncMirror(stamped);

  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(stamped, RECORD_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao gravar dados no IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transação de salvamento abortada no IndexedDB.'));
  });

  return stamped;
}

