const DB_NAME = 'niimbot-label-maker';
const STORES = ['fonts'];

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
	if (!dbPromise) {
		dbPromise = new Promise((resolve, reject) => {
			const req = indexedDB.open(DB_NAME, 1);
			req.onupgradeneeded = () => {
				for (const name of STORES) {
					if (!req.result.objectStoreNames.contains(name)) {
						req.result.createObjectStore(name, { keyPath: 'id' });
					}
				}
			};
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => reject(req.error);
		});
	}
	return dbPromise;
}

async function run<T>(
	store: string,
	mode: IDBTransactionMode,
	fn: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	const db = await open();
	return new Promise((resolve, reject) => {
		const req = fn(db.transaction(store, mode).objectStore(store));
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export const idbGetAll = <T>(store: string) =>
	run<T[]>(store, 'readonly', (s) => s.getAll());

export const idbPut = (store: string, value: unknown) =>
	run(store, 'readwrite', (s) => s.put(value));

export const idbDelete = (store: string, key: string) =>
	run(store, 'readwrite', (s) => s.delete(key));
