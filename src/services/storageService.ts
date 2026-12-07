// IndexedDB file storage and safe localStorage utilities for Klas
// Prevents QuotaExceededError and UI thread hanging when storing large PDFs/documents

export const DB_NAME = 'klas_storage_db';
export const DB_VERSION = 2; // Incremented from 1 to trigger onupgradeneeded on existing installs
export const STORE_FILES = 'attached_files';
export const REQUIRED_OBJECT_STORES = [STORE_FILES];

let dbInstance: IDBDatabase | null = null;

/**
 * Open IndexedDB database ensuring all required stores exist.
 * If any store is missing on open, cleanly closes and reopens with higher version to auto-recover.
 */
export function openDatabase(targetVersion?: number): Promise<IDBDatabase> {
  if (dbInstance && !targetVersion) {
    try {
      // Verify all required object stores exist in current instance
      const missingStore = REQUIRED_OBJECT_STORES.find(
        (storeName) => !dbInstance?.objectStoreNames.contains(storeName)
      );
      if (!missingStore) {
        dbInstance.transaction(STORE_FILES, 'readonly');
        return Promise.resolve(dbInstance);
      }
      // A required store was missing, invalidate and proceed to recovery
      dbInstance.close();
      dbInstance = null;
    } catch {
      dbInstance = null;
    }
  }

  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported on this device'));
      return;
    }

    const versionToUse = targetVersion || DB_VERSION;
    const request = indexedDB.open(DB_NAME, versionToUse);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      // Step 2: Ensure EVERY store is created if it doesn't exist
      REQUIRED_OBJECT_STORES.forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      });
    };

    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Step 3: Check that all required stores exist.
      // If one is missing, recover by closing the database and reopening it with a higher version.
      const hasAllStores = REQUIRED_OBJECT_STORES.every((storeName) =>
        db.objectStoreNames.contains(storeName)
      );

      if (!hasAllStores) {
        const nextVersion = db.version + 1;
        db.close();
        if (dbInstance === db) dbInstance = null;
        console.warn(`[EduTrack Storage] Missing required object store. Reopening with version ${nextVersion}...`);
        openDatabase(nextVersion).then(resolve).catch(reject);
        return;
      }

      dbInstance = db;
      dbInstance.onversionchange = () => {
        dbInstance?.close();
        dbInstance = null;
      };
      dbInstance.onclose = () => {
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

/**
 * Verify whether an attachment with the given ID exists in storage.
 */
export async function hasFileAttachment(id: string): Promise<boolean> {
  if (!id) return false;
  if (typeof localStorage !== 'undefined' && localStorage.getItem(`klas_file_${id}`)) {
    return true;
  }
  try {
    const db = await openDatabase();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          resolve(false);
          return;
        }
        const tx = db.transaction(STORE_FILES, 'readonly');
        const store = tx.objectStore(STORE_FILES);
        const request = store.count(id);
        request.onsuccess = () => resolve(request.result > 0);
        request.onerror = () => resolve(false);
      } catch (txErr) {
        console.warn('[EduTrack Storage] Transaction error in hasFileAttachment:', txErr);
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

/**
 * Save a large base64 file data URL asynchronously in IndexedDB.
 * This frees localStorage to remain featherlight and prevents main thread UI freezes.
 */
export async function saveFileAttachment(id: string, dataUrl: string): Promise<boolean> {
  if (!id || !dataUrl) {
    console.warn('[EduTrack Storage] saveFileAttachment called with invalid id or dataUrl');
    return false;
  }
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      try {
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          throw new Error(`Object store "${STORE_FILES}" not found`);
        }
        const tx = db.transaction(STORE_FILES, 'readwrite');
        const store = tx.objectStore(STORE_FILES);
        const blob = dataUrlToBlob(dataUrl);
        store.put({
          id,
          dataUrl,
          blob,
          mimeType: blob.type || 'application/pdf',
          savedAt: Date.now(),
        });

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(new Error('Transaction aborted'));
      } catch (txErr) {
        reject(txErr);
      }
    });
  } catch (err) {
    console.warn('[EduTrack Storage] Could not persist attachment to IndexedDB:', err);
    // Fallback: If payload is small enough (< 1MB), store in localStorage backup key
    if (dataUrl.length < 1000000) {
      try {
        localStorage.setItem(`klas_file_${id}`, dataUrl);
        return true;
      } catch (_) {}
    }
    return false;
  }
}

/**
 * Retrieve an attachment from IndexedDB by its ID.
 * Returns null if the store or record is missing, without throwing or crashing.
 */
export async function getFileAttachment(id: string): Promise<string | null> {
  if (!id) return null;
  try {
    const db = await openDatabase();
    return new Promise((resolve) => {
      try {
        const getFallback = () => (typeof localStorage !== 'undefined' ? localStorage.getItem(`klas_file_${id}`) : null);

        if (!db.objectStoreNames.contains(STORE_FILES)) {
          console.warn(`[EduTrack Storage] Object store "${STORE_FILES}" not found during getFileAttachment`);
          resolve(getFallback());
          return;
        }

        const tx = db.transaction(STORE_FILES, 'readonly');
        const store = tx.objectStore(STORE_FILES);
        const request = store.get(id);

        request.onsuccess = () => {
          if (request.result?.dataUrl) {
            resolve(request.result.dataUrl);
          } else {
            resolve(getFallback());
          }
        };
        request.onerror = () => {
          resolve(getFallback());
        };
      } catch (txErr) {
        console.warn('[EduTrack Storage] Safe transaction catch in getFileAttachment:', txErr);
        const fallback = typeof localStorage !== 'undefined' ? localStorage.getItem(`klas_file_${id}`) : null;
        resolve(fallback || null);
      }
    });
  } catch (err) {
    console.warn('[EduTrack Storage] Error fetching attachment from IndexedDB:', err);
    const fallback = typeof localStorage !== 'undefined' ? localStorage.getItem(`klas_file_${id}`) : null;
    return fallback || null;
  }
}

/**
 * Delete an attachment from IndexedDB when a note or question paper is deleted.
 */
export async function deleteFileAttachment(id: string): Promise<void> {
  if (!id) return;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`klas_file_${id}`);
    }
    const db = await openDatabase();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          resolve();
          return;
        }
        const tx = db.transaction(STORE_FILES, 'readwrite');
        const store = tx.objectStore(STORE_FILES);
        store.delete(id);

        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (txErr) {
        console.warn('[EduTrack Storage] Safe transaction catch in deleteFileAttachment:', txErr);
        resolve();
      }
    });
  } catch (err) {
    console.warn('[EduTrack Storage] Error deleting attachment from IndexedDB:', err);
  }
}

/**
 * Convert a base64 / data URL string to a standard Blob object with MIME type.
 */
export function dataUrlToBlob(dataUrl: string, defaultMime = 'application/pdf'): Blob {
  try {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0]?.match(/:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : defaultMime;
    const base64Data = parts[1] || parts[0];
    const byteCharacters = atob(base64Data);
    const byteNumbers = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    return new Blob([byteNumbers], { type: mimeType });
  } catch (err) {
    console.warn('[EduTrack Storage] Error converting dataUrl to Blob:', err);
    return new Blob([], { type: defaultMime });
  }
}

/**
 * Persistent Blob storage helper in IndexedDB (STORE_FILES).
 * Stores raw Blob / File binary directly to prevent browser memory/localStorage overflow.
 */
export async function saveFileBlobToDB(
  id: string,
  fileBlob: Blob | File,
  mimeType?: string
): Promise<boolean> {
  if (!id || !fileBlob) {
    console.warn('[EduTrack Storage] saveFileBlobToDB called with invalid id or blob');
    return false;
  }
  try {
    const db = await openDatabase();
    const resolvedMime = mimeType || fileBlob.type || 'application/pdf';

    return new Promise((resolve, reject) => {
      try {
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          throw new Error(`Object store "${STORE_FILES}" not found`);
        }
        const tx = db.transaction(STORE_FILES, 'readwrite');
        const store = tx.objectStore(STORE_FILES);
        store.put({
          id,
          blob: fileBlob,
          mimeType: resolvedMime,
          savedAt: Date.now(),
        });

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(new Error('Transaction aborted'));
      } catch (txErr) {
        reject(txErr);
      }
    });
  } catch (err) {
    console.warn('[EduTrack Storage] Could not persist blob to IndexedDB:', err);
    return false;
  }
}

/**
 * Retrieve raw Blob object from IndexedDB by ID.
 * Automatically converts legacy base64 data URLs or localStorage fallbacks to a Blob.
 */
export async function getFileBlobFromDB(
  id: string
): Promise<{ blob: Blob; mimeType: string } | null> {
  if (!id) return null;
  try {
    const db = await openDatabase();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          console.warn(`[EduTrack Storage] Object store "${STORE_FILES}" not found during getFileBlobFromDB`);
          resolve(getFallbackBlob(id));
          return;
        }

        const tx = db.transaction(STORE_FILES, 'readonly');
        const store = tx.objectStore(STORE_FILES);
        const request = store.get(id);

        request.onsuccess = () => {
          const res = request.result;
          if (res) {
            if (res.blob instanceof Blob) {
              const mime = res.mimeType || res.blob.type || 'application/pdf';
              resolve({ blob: res.blob, mimeType: mime });
              return;
            }
            if (res.dataUrl && typeof res.dataUrl === 'string') {
              const blob = dataUrlToBlob(res.dataUrl);
              resolve({ blob, mimeType: blob.type || 'application/pdf' });
              return;
            }
          }
          resolve(getFallbackBlob(id));
        };

        request.onerror = () => {
          resolve(getFallbackBlob(id));
        };
      } catch (txErr) {
        console.warn('[EduTrack Storage] Transaction error in getFileBlobFromDB:', txErr);
        resolve(getFallbackBlob(id));
      }
    });
  } catch (err) {
    console.warn('[EduTrack Storage] Error fetching blob from IndexedDB:', err);
    return getFallbackBlob(id);
  }
}

function getFallbackBlob(id: string): { blob: Blob; mimeType: string } | null {
  if (typeof localStorage === 'undefined') return null;
  const legacyDataUrl = localStorage.getItem(`klas_file_${id}`);
  if (legacyDataUrl && typeof legacyDataUrl === 'string') {
    const blob = dataUrlToBlob(legacyDataUrl);
    return { blob, mimeType: blob.type || 'application/pdf' };
  }
  return null;
}

/**
 * Delete a file blob from IndexedDB by ID.
 */
export async function deleteFileBlobFromDB(id: string): Promise<void> {
  return deleteFileAttachment(id);
}

/**
 * Step 6: Startup check that finds file records whose data is missing and marks them.
 * Inspects all notes and question papers, checks if their attachment exists,
 * and sets `isDataMissing: true` on records whose file cannot be found in memory, localStorage, or IndexedDB.
 */
export async function checkMissingFileRecords<T extends { id: string; fileDataUrl?: string; fileUrl?: string; content?: string; extractedText?: string; isDataMissing?: boolean }>(
  files: T[]
): Promise<{ updatedFiles: T[]; hasChanges: boolean; missingCount: number }> {
  if (!files || files.length === 0) {
    return { updatedFiles: files, hasChanges: false, missingCount: 0 };
  }

  let hasChanges = false;
  let missingCount = 0;

  const results = await Promise.all(
    files.map(async (file) => {
      // If file has in-memory data URL or text content, it's not missing
      const inMemoryUrl = file.fileDataUrl || file.fileUrl;
      if (inMemoryUrl && typeof inMemoryUrl === 'string' && inMemoryUrl.startsWith('data:')) {
        if (file.isDataMissing) {
          hasChanges = true;
          return { ...file, isDataMissing: false };
        }
        return file;
      }

      // Check whether data attachment exists in IndexedDB / localStorage fallback
      const exists = await hasFileAttachment(file.id);
      const isMissing = !exists && !file.content && !file.extractedText;

      if (isMissing) {
        missingCount++;
      }

      if (file.isDataMissing !== isMissing) {
        hasChanges = true;
        return { ...file, isDataMissing: isMissing };
      }

      return file;
    })
  );

  return {
    updatedFiles: results,
    hasChanges,
    missingCount,
  };
}

/**
 * Safe wrapper for localStorage.setItem that catches QuotaExceededError and prevents crashes.
 * Automatically strips large base64 data URLs for notes and question papers to keep localStorage tiny.
 */
export function safeLocalStorageSet(key: string, data: unknown): void {
  try {
    // Proactively sanitize notes and papers to keep localStorage light (<50KB)
    let payload = data;
    if (Array.isArray(data) && (key === 'klas_notes' || key === 'klas_papers')) {
      payload = data.map((item: Record<string, unknown>) => {
        if (item && (item.fileDataUrl || item.fileUrl)) {
          return {
            ...item,
            fileDataUrl: undefined,
            fileUrl: undefined,
            _storedInIndexedDB: true,
          };
        }
        return item;
      });
    }

    const serialized = JSON.stringify(payload);
    localStorage.setItem(key, serialized);
  } catch (err) {
    console.error('[EduTrack Storage] Storage error for key:', key, err);
    if (Array.isArray(data)) {
      try {
        const sanitized = data.map((item: Record<string, unknown>) => {
          if (item && (item.fileDataUrl || item.fileUrl)) {
            return {
              ...item,
              fileDataUrl: undefined,
              fileUrl: undefined,
              _storedInIndexedDB: true,
            };
          }
          return item;
        });
        localStorage.setItem(key, JSON.stringify(sanitized));
      } catch (innerErr) {
        console.error('[EduTrack Storage] Fallback serialization failed:', innerErr);
      }
    }
  }
}

/**
 * Clear all EduTrack app data from localStorage, Preferences, secure token store, and IndexedDB.
 * Preserves alarm settings (klas_settings) by default when preserveSettings = true.
 */
export function clearAllAppData(preserveSettings = true): void {
  const settingsBackup = preserveSettings ? localStorage.getItem('klas_settings') : null;

  // Remove all klas_ and edutrack_ prefixed keys (groups, study buddy, auth identity, files, passphrase, etc.)
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && (key.startsWith('klas_') || key.startsWith('edutrack_'))) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((k) => localStorage.removeItem(k));

  // Restore settings (never restoring apiKey if preserveSettings = false)
  if (settingsBackup) {
    localStorage.setItem('klas_settings', settingsBackup);
  }

  // Clear IndexedDB attached files store
  try {
    const req = indexedDB.open('klas_storage_db', 1);
    req.onsuccess = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (db.objectStoreNames.contains('attached_files')) {
        const tx = db.transaction('attached_files', 'readwrite');
        tx.objectStore('attached_files').clear();
      }
    };
  } catch (_) {
    // IndexedDB not available — skip silently
  }

  // Best-effort clear Capacitor Preferences & Android Keystore token storage
  if (typeof window !== 'undefined') {
    import('@capacitor/preferences')
      .then(({ Preferences }) => Preferences.clear())
      .catch(() => {});
    import('./secureStorageService')
      .then(({ secureStorage }) => secureStorage.clear())
      .catch(() => {});
  }
}
