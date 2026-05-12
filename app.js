// db.js - Adaptador IndexedDB minimal
const DB_NAME = 'inventario_sanitario';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_LOGS = 'logs';

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_ITEMS)) {
                db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(STORE_LOGS)) {
                const logs = db.createObjectStore(STORE_LOGS, { autoIncrement: true });
                logs.createIndex('byDate', 'timestamp', { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function putItem(item) {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction([STORE_ITEMS, STORE_LOGS], 'readwrite');
        tx.objectStore(STORE_ITEMS).put(item);
        tx.objectStore(STORE_LOGS).add({
            action: 'putItem',
            itemId: item.id,
            timestamp: new Date().toISOString(),
            meta: item
        });
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
    });
}

async function getItem(id) {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(STORE_ITEMS, 'readonly');
        const req = tx.objectStore(STORE_ITEMS).get(id);
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
    });
}

async function listItems() {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(STORE_ITEMS, 'readonly');
        const store = tx.objectStore(STORE_ITEMS);
        const items = [];
        store.openCursor().onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
                items.push(cursor.value);
                cursor.continue();
            } else {
                res(items);
            }
        };
        tx.onerror = () => rej(tx.error);
    });
}

async function addLog(action, details = {}) {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(STORE_LOGS, 'readwrite');
        tx.objectStore(STORE_LOGS).add({
            action,
            details,
            timestamp: new Date().toISOString()
        });
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
    });
}

async function listLogs(limit = 100) {
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(STORE_LOGS, 'readonly');
        const store = tx.objectStore(STORE_LOGS);
        const index = store.index ? store.index('byDate') : null;
        const logs = [];
        const req = (index || store).openCursor(null, 'prev');
        req.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor && logs.length < limit) {
                logs.push(cursor.value);
                cursor.continue();
            } else {
                res(logs);
            }
        };
        req.onerror = () => rej(req.error);
    });
}

async function exportAll() {
    const items = await listItems();
    const logs = await listLogs(10000);
    return JSON.stringify({ items, logs }, null, 2);
}

async function importAll(jsonString, overwrite = false) {
    const data = JSON.parse(jsonString);
    const db = await openDB();
    return new Promise((res, rej) => {
        const tx = db.transaction([STORE_ITEMS, STORE_LOGS], 'readwrite');
        if (overwrite) {
            tx.objectStore(STORE_ITEMS).clear();
            tx.objectStore(STORE_LOGS).clear();
        }
        (data.items || []).forEach(it => tx.objectStore(STORE_ITEMS).put(it));
        (data.logs || []).forEach(l => tx.objectStore(STORE_LOGS).add(l));
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
    });
}

export { putItem, getItem, listItems, addLog, listLogs, exportAll, importAll };
import { putItem, listItems, addLog, exportAll, importAll } from './db.js';

// Ejemplo: añadir/editar item desde formulario
async function onSaveItem(formData) {
    const item = {
        id: formData.id || crypto.randomUUID(),
        name: formData.name,
        quantity: Number(formData.quantity) || 0,
        location: formData.location || '',
        updatedAt: new Date().toISOString()
    };
    await putItem(item);
    await addLog('save_item', { id: item.id, name: item.name });
    await refreshList();
}

// Mostrar lista
async function refreshList() {
    const items = await listItems();
    // renderiza items en tu DOM
}

// Exportar
async function onExport() {
    const json = await exportAll();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventario_export_${new Date().toISOString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

// Importar (archivo input)
async function onImport(file) {
    const text = await file.text();
    await importAll(text, true); // true = sobrescribir
    await addLog('import_data', { filename: file.name });
    await refreshList();
}

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js').catch(console.error);
}

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js')
        .then(reg => console.log('SW registrado', reg.scope))
        .catch(err => console.error('SW error', err));
}