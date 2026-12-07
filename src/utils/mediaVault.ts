import { LocalMediaAsset } from '../types/prompter';

const DB_NAME = 'teleprompter_media_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

interface StoredAssetRecord extends LocalMediaAsset {
  blob: Blob;
}

const objectUrlCache = new Map<string, string>();

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function detectMediaKindFromFile(file: File): 'image' | 'video' | 'pdf' {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/.test(name)) return 'video';
  return 'image';
}

export async function saveMediaAsset(file: File): Promise<LocalMediaAsset> {
  const db = await openVaultDb();
  const id = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const kind = detectMediaKindFromFile(file);
  const record: StoredAssetRecord = {
    id,
    name: file.name,
    mimeType: file.type || (kind === 'pdf' ? 'application/pdf' : `${kind}/*`),
    size: file.size,
    kind,
    createdAt: Date.now(),
    blob: file,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const url = URL.createObjectURL(file);
  objectUrlCache.set(id, url);

  return {
    id: record.id,
    name: record.name,
    mimeType: record.mimeType,
    size: record.size,
    kind: record.kind,
    createdAt: record.createdAt,
  };
}

export async function listMediaAssets(): Promise<LocalMediaAsset[]> {
  try {
    const db = await openVaultDb();
    return await new Promise<LocalMediaAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredAssetRecord[]) || [];
        resolve(
          rows
            .map(({ blob: _blob, ...meta }) => meta)
            .sort((a, b) => b.createdAt - a.createdAt)
        );
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getAssetObjectUrl(id: string): Promise<string | null> {
  if (objectUrlCache.has(id)) {
    return objectUrlCache.get(id) || null;
  }
  try {
    const db = await openVaultDb();
    const record = await new Promise<StoredAssetRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredAssetRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record?.blob) return null;
    const url = URL.createObjectURL(record.blob);
    objectUrlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const cached = objectUrlCache.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    objectUrlCache.delete(id);
  }
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
