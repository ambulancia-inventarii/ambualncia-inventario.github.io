// db.js - IndexedDB simple (sin librerías)
const DB_NAME = 'inventario_sanitario';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_LOGS = 'logs';

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = e => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_ITEMS)) {
                db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(STORE_LOGS)) {
                const s = db.createObjectStore(STORE_LOGS, { autoIncrement: true });
                s.createIndex('byDate', 'timestamp', { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function listItems() {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(STORE_ITEMS, 'readonly');
        const store = tx.objectStore(STORE_ITEMS);
        const out = [];
        store.openCursor().onsuccess = e => {
            const cur = e.target.result;
            if (cur) { out.push(cur.value);
                cur.continue(); } else res(out);
        };
        tx.onerror = () => rej(tx.error);
    });
}

async function listLogs(limit = 10000) {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(STORE_LOGS, 'readonly');
        const store = tx.objectStore(STORE_LOGS);
        const idx = store.index ? store.index('byDate') : null;
        const out = [];
        const req = (idx || store).openCursor(null, 'prev');
        req.onsuccess = e => {
            const cur = e.target.result;
            if (cur && out.length < limit) { out.push(cur.value);
                cur.continue(); } else res(out);
        };
        req.onerror = () => rej(req.error);
    });
}

async function exportAllToBlob() {
    const items = await listItems();
    const logs = await listLogs();
    const json = JSON.stringify({ items, logs }, null, 2);
    return new Blob([json], { type: 'application/json' });
}

async function importFromJsonString(jsonString, overwrite = false) {
    const data = JSON.parse(jsonString);
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction([STORE_ITEMS, STORE_LOGS], 'readwrite');
        if (overwrite) { tx.objectStore(STORE_ITEMS).clear();
            tx.objectStore(STORE_LOGS).clear(); }
        (data.items || []).forEach(it => tx.objectStore(STORE_ITEMS).put(it));
        (data.logs || []).forEach(l => tx.objectStore(STORE_LOGS).add(l));
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
    });
}