// حفظ مؤقت للوارد لو النت فصل (Offline Queue) باستخدام IndexedDB

const OQ_DB = 'elawdy-offline-q';
const OQ_STORE = 'voice_queue';

function oqOpen() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(OQ_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(OQ_STORE)) {
        req.result.createObjectStore(OQ_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export async function oqAdd(item) {
  const db = await oqOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction(OQ_STORE, 'readwrite');
    tx.objectStore(OQ_STORE).add({ ...item, createdAt: Date.now() });
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function oqAll() {
  const db = await oqOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction(OQ_STORE, 'readonly');
    const req = tx.objectStore(OQ_STORE).getAll();
    req.onsuccess = () => res(req.result || []);
    req.onerror = () => rej(req.error);
  });
}

export async function oqDel(id) {
  const db = await oqOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction(OQ_STORE, 'readwrite');
    tx.objectStore(OQ_STORE).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
