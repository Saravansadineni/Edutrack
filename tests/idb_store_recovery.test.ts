import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DB_NAME,
  DB_VERSION,
  STORE_FILES,
  REQUIRED_OBJECT_STORES,
  openDatabase,
  hasFileAttachment,
  saveFileAttachment,
  getFileAttachment,
  deleteFileAttachment,
  checkMissingFileRecords,
} from '../src/services/storageService.ts';

// In-memory IndexedDB mock that accurately implements IDB open, upgrade, transaction, and error handling
class MockIDBObjectStore {
  name: string;
  data: Map<string, any> = new Map();

  constructor(name: string) {
    this.name = name;
  }

  put(value: any) {
    this.data.set(value.id, value);
    const req: any = { result: value.id, onsuccess: null, onerror: null };
    queueMicrotask(() => req.onsuccess && req.onsuccess({ target: req }));
    return req;
  }

  get(key: string) {
    const res = this.data.get(key);
    const req: any = { result: res, onsuccess: null, onerror: null };
    queueMicrotask(() => req.onsuccess && req.onsuccess({ target: req }));
    return req;
  }

  count(key?: string) {
    const count = key ? (this.data.has(key) ? 1 : 0) : this.data.size;
    const req: any = { result: count, onsuccess: null, onerror: null };
    queueMicrotask(() => req.onsuccess && req.onsuccess({ target: req }));
    return req;
  }

  delete(key: string) {
    this.data.delete(key);
    const req: any = { result: undefined, onsuccess: null, onerror: null };
    queueMicrotask(() => req.onsuccess && req.onsuccess({ target: req }));
    return req;
  }
}

class MockIDBTransaction {
  db: MockIDBDatabase;
  storeNames: string[];
  mode: string;
  oncomplete: ((ev: any) => void) | null = null;
  onerror: ((ev: any) => void) | null = null;
  onabort: ((ev: any) => void) | null = null;

  constructor(db: MockIDBDatabase, storeNames: string[], mode: string) {
    this.db = db;
    this.storeNames = storeNames;
    this.mode = mode;
    queueMicrotask(() => {
      if (this.oncomplete) {
        this.oncomplete({ target: this });
      }
    });
  }

  objectStore(name: string) {
    const store = this.db.stores.get(name);
    if (!store) {
      throw new DOMException(
        `Failed to execute 'transaction' on 'IDBDatabase': One of the specified object stores was not found.`,
        'NotFoundError'
      );
    }
    return store;
  }
}

class MockIDBDatabase {
  name: string;
  version: number;
  stores: Map<string, MockIDBObjectStore> = new Map();
  onversionchange: ((ev: any) => void) | null = null;
  onclose: ((ev: any) => void) | null = null;

  constructor(name: string, version: number) {
    this.name = name;
    this.version = version;
  }

  get objectStoreNames(): any {
    const names = Array.from(this.stores.keys());
    return {
      contains: (n: string) => names.includes(n),
      length: names.length,
      item: (i: number) => names[i],
      [Symbol.iterator]: () => names[Symbol.iterator](),
    };
  }

  createObjectStore(name: string, _options?: any) {
    if (this.stores.has(name)) {
      throw new DOMException(`Object store ${name} already exists`, 'ConstraintError');
    }
    const store = new MockIDBObjectStore(name);
    this.stores.set(name, store);
    return store;
  }

  transaction(storeNames: string | string[], mode = 'readonly') {
    const list = Array.isArray(storeNames) ? storeNames : [storeNames];
    for (const s of list) {
      if (!this.stores.has(s)) {
        throw new DOMException(
          `Failed to execute 'transaction' on 'IDBDatabase': One of the specified object stores was not found.`,
          'NotFoundError'
        );
      }
    }
    return new MockIDBTransaction(this, list, mode);
  }

  close() {
    if (this.onclose) this.onclose({ target: this });
  }
}

class MockIDBFactory {
  databases: Map<string, MockIDBDatabase> = new Map();

  open(name: string, version?: number) {
    const req: any = {
      result: null,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };

    queueMicrotask(() => {
      let db = this.databases.get(name);
      const targetVersion = version || 1;
      const oldVersion = db ? db.version : 0;

      if (!db) {
        db = new MockIDBDatabase(name, targetVersion);
        this.databases.set(name, db);
      }

      req.result = db;

      if (targetVersion > oldVersion) {
        db.version = targetVersion;
        if (req.onupgradeneeded) {
          req.onupgradeneeded({
            target: req,
            oldVersion,
            newVersion: targetVersion,
          });
        }
      }

      if (req.onsuccess) {
        req.onsuccess({ target: req });
      }
    });

    return req;
  }
}

describe('IndexedDB Object Store Missing Recovery & File Integrity (BUG Fix)', () => {
  let mockFactory: MockIDBFactory;

  beforeEach(() => {
    mockFactory = new MockIDBFactory();
    (globalThis as any).indexedDB = mockFactory;
  });

  test('1. Bumping DB version and checking onupgradeneeded creates the missing store', async () => {
    // Simulate an existing broken DB from v1 that was created WITHOUT the "attached_files" store
    const legacyDb = new MockIDBDatabase(DB_NAME, 1);
    // Legacy DB contains no object stores!
    mockFactory.databases.set(DB_NAME, legacyDb);

    assert.equal(legacyDb.objectStoreNames.contains(STORE_FILES), false);

    // Calling openDatabase() opens with DB_VERSION (2) and automatically creates the store in onupgradeneeded
    const db = await openDatabase(2);
    assert.ok(db);
    assert.equal(db.objectStoreNames.contains(STORE_FILES), true);

    // Verifying transactions on the store succeed without throwing "One of the specified object stores was not found"
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    assert.ok(store);
  });

  test('2. Safe self-healing recovery if opened database lacks required stores', async () => {
    // Simulate a database at v2 that somehow missed the store (e.g. partial migration error)
    const brokenDb = new MockIDBDatabase(DB_NAME, 2);
    mockFactory.databases.set(DB_NAME, brokenDb);

    // When openDatabase runs, it detects missing store, closes, and reopens with version + 1
    const db = await openDatabase(2);
    assert.ok(db.version >= 3);
    assert.equal(db.objectStoreNames.contains(STORE_FILES), true);
  });

  test('3. File save, get, and delete transactions execute safely with data integrity', async () => {
    const fileId = 'test-file-abc-123';
    const sampleDataUrl = 'data:application/pdf;base64,JVBERi0xLjQKJcTl8uXr...';

    // Save attachment
    const saveSuccess = await saveFileAttachment(fileId, sampleDataUrl);
    assert.equal(saveSuccess, true);

    // Check presence
    const exists = await hasFileAttachment(fileId);
    assert.equal(exists, true);

    // Read attachment
    const fetched = await getFileAttachment(fileId);
    assert.equal(fetched, sampleDataUrl);

    // Delete attachment
    await deleteFileAttachment(fileId);
    const stillExists = await hasFileAttachment(fileId);
    assert.equal(stillExists, false);
  });

  test('4. Safe handling of missing store/records without throwing crashes', async () => {
    // If a non-existent file is requested, getFileAttachment returns null instead of throwing
    const nonExistent = await getFileAttachment('non_existent_key_999');
    assert.equal(nonExistent, null);

    const hasNone = await hasFileAttachment('non_existent_key_999');
    assert.equal(hasNone, false);
  });

  test('5. Startup check marks missing file records and avoids false positives for in-memory files', async () => {
    // Prepare 3 file records:
    // 1: Has in-memory data URL (valid)
    // 2: Has attachment in storage (valid)
    // 3: Has neither in-memory data nor stored file in IDB (missing data)
    const validStoredId = 'file_stored_ok';
    await saveFileAttachment(validStoredId, 'data:application/pdf;base64,validcontent');

    const sampleFiles = [
      {
        id: 'file_in_memory',
        title: 'Notes Ch 1',
        fileDataUrl: 'data:application/pdf;base64,inmemorydata',
        isDataMissing: true, // Should be cleared to false
      },
      {
        id: validStoredId,
        title: 'Notes Ch 2 (Stored)',
        isDataMissing: false,
      },
      {
        id: 'file_corrupt_orphan',
        title: 'Exam Paper 2024 (Orphaned metadata)',
        fileName: 'exam2024.pdf',
        isDataMissing: false, // Should be flagged as true
      },
    ];

    const audit = await checkMissingFileRecords(sampleFiles);
    assert.equal(audit.hasChanges, true);
    assert.equal(audit.missingCount, 1);

    const auditedMap = new Map(audit.updatedFiles.map((f) => [f.id, f]));
    assert.equal(auditedMap.get('file_in_memory')?.isDataMissing, false);
    assert.equal(auditedMap.get(validStoredId)?.isDataMissing, false);
    assert.equal(auditedMap.get('file_corrupt_orphan')?.isDataMissing, true);
  });
});
