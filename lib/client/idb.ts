// A very small IndexedDB wrapper: one key-value store for the cached event,
// one store for the outbox, keyed by client_id.
const DB = "climbs";
const VERSION = 1;

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "client_id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => (dbp = null));
  }
  return dbp;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const kvGet = <T>(key: string) => run<T>("kv", "readonly", (s) => s.get(key) as IDBRequest<T>);
export const kvSet = (key: string, value: unknown) => run("kv", "readwrite", (s) => void s.put(value, key));
export const kvDel = (key: string) => run("kv", "readwrite", (s) => void s.delete(key));

export const outboxAll = <T>() => run<T[]>("outbox", "readonly", (s) => s.getAll() as IDBRequest<T[]>);
export const outboxPut = (item: unknown) => run("outbox", "readwrite", (s) => void s.put(item));
export const outboxDel = (clientId: string) => run("outbox", "readwrite", (s) => void s.delete(clientId));
