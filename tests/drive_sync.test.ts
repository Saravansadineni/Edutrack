import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptPayload,
  decryptPayload,
  mergeAppData,
  setIsAdultConfirmed,
  getDriveSyncStatus,
  setAutoBackupWifi,
  getEffectiveWebClientId,
  setCustomWebClientId,
  resetCustomWebClientId,
  getEncryptionSeed,
  setCustomBackupPassphrase,
  isCustomPassphraseEnabled,
  diagnoseOAuthError,
} from '../src/services/driveSyncService.ts';

// In-memory mock for localStorage in Node environment
const mockStorage = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as any).localStorage = {
    getItem: (key: string) => mockStorage.get(key) || null,
    setItem: (key: string, val: string) => mockStorage.set(key, String(val)),
    removeItem: (key: string) => mockStorage.delete(key),
    clear: () => mockStorage.clear(),
  };
}

describe('Google Drive Sync & Safety Tests', () => {
  it('1. Encrypts and decrypts payload correctly using Web Crypto (AES-GCM-256)', async () => {
    const testData = {
      classes: [{ id: 'cls-1', title: 'Mathematics', courseCode: 'MAT101' }],
      notes: [{ id: 'not-1', title: 'Calculus Ch 1', content: 'Secret student notes' }],
      updatedAt: '2026-11-03T10:00:00Z',
    };
    const userSeed = 'google_user_123456789';

    // Encrypt
    const encryptedJson = await encryptPayload(testData, userSeed);
    const parsedEnvelope = JSON.parse(encryptedJson);

    // Verify envelope format
    assert.strictEqual(parsedEnvelope.encrypted, true);
    assert.ok(parsedEnvelope.ciphertext, 'Ciphertext must be present');
    assert.ok(parsedEnvelope.iv, 'IV must be present');
    assert.ok(parsedEnvelope.salt, 'Salt must be present');

    // Ensure raw plaintext is NOT found in ciphertext string
    assert.ok(!encryptedJson.includes('Secret student notes'), 'Plaintext must not be visible in raw envelope');

    // Decrypt
    const decrypted = await decryptPayload(encryptedJson, userSeed);
    assert.deepStrictEqual(decrypted, testData, 'Decrypted payload must match original data');
  });

  it('2. Merge safety: NEVER overwrites existing local data with empty cloud backup', () => {
    const localData = {
      classes: [{ id: 'cls-1', title: 'Physics', courseCode: 'PHY101' }],
      notes: [{ id: 'not-1', title: 'Newtonian Mechanics', content: 'F=ma' }],
    };
    const emptyCloudData = {
      classes: [],
      notes: [],
    };

    const merged = mergeAppData(localData, emptyCloudData);

    assert.strictEqual((merged.classes as any[]).length, 1);
    assert.strictEqual((merged.notes as any[]).length, 1);
    assert.strictEqual((merged.classes as any[])[0].title, 'Physics');
  });

  it('3. Merge resolution: Merges records by ID and newer updatedAt wins', () => {
    const localData = {
      assignments: [
        { id: 'asg-1', title: 'Chemistry Lab Report (Draft)', updatedAt: '2026-11-01T12:00:00Z' },
        { id: 'asg-2', title: 'Math Problem Set 1', updatedAt: '2026-11-01T12:00:00Z' },
      ],
    };
    const cloudData = {
      assignments: [
        { id: 'asg-1', title: 'Chemistry Lab Report (Final)', updatedAt: '2026-11-02T15:00:00Z' },
        { id: 'asg-3', title: 'History Essay', updatedAt: '2026-11-02T16:00:00Z' },
      ],
    };

    const merged = mergeAppData(localData, cloudData);
    const assignments = merged.assignments as any[];

    assert.strictEqual(assignments.length, 3);
    const asg1 = assignments.find((a) => a.id === 'asg-1');
    assert.strictEqual(asg1.title, 'Chemistry Lab Report (Final)', 'Newer cloud update must win');

    const asg2 = assignments.find((a) => a.id === 'asg-2');
    assert.strictEqual(asg2.title, 'Math Problem Set 1', 'Local only item must be preserved');

    const asg3 = assignments.find((a) => a.id === 'asg-3');
    assert.strictEqual(asg3.title, 'History Essay', 'Cloud only item must be included');
  });

  it('4. 18+ Confirmation flag and settings storage behavior', () => {
    setIsAdultConfirmed(false);
    assert.strictEqual(getDriveSyncStatus().isAdultConfirmed, false);

    setIsAdultConfirmed(true);
    assert.strictEqual(getDriveSyncStatus().isAdultConfirmed, true);

    setAutoBackupWifi(true);
    assert.strictEqual(getDriveSyncStatus().autoBackupWifi, true);

    setAutoBackupWifi(false);
    assert.strictEqual(getDriveSyncStatus().autoBackupWifi, false);
  });

  describe('Tombstone & Deletion Conflict Resolution Tests', () => {
    it('5. Deleted locally -> stays deleted after merge', () => {
      const localData = {
        classes: [
          {
            id: 'cls-math',
            title: 'Calculus I',
            updatedAt: '2026-11-03T10:00:00Z',
            deletedAt: '2026-11-03T12:00:00Z', // deleted locally at 12:00
          },
        ],
      };
      const cloudData = {
        classes: [
          {
            id: 'cls-math',
            title: 'Calculus I',
            updatedAt: '2026-11-03T10:00:00Z', // cloud copy was updated earlier at 10:00
          },
        ],
      };

      const merged = mergeAppData(localData, cloudData, new Date('2026-11-03T12:00:00Z').getTime());
      const classes = merged.classes as any[];

      assert.strictEqual(classes.length, 1);
      assert.strictEqual(classes[0].id, 'cls-math');
      assert.ok(classes[0].deletedAt, 'Item must remain deleted');
      assert.strictEqual(classes[0].deletedAt, '2026-11-03T12:00:00Z');
    });

    it('6. Deleted in cloud -> deleted locally after merge', () => {
      const localData = {
        notes: [
          {
            id: 'note-history',
            title: 'World History',
            updatedAt: '2026-11-02T10:00:00Z',
          },
        ],
      };
      const cloudData = {
        notes: [
          {
            id: 'note-history',
            title: 'World History',
            updatedAt: '2026-11-02T10:00:00Z',
            deletedAt: '2026-11-03T09:00:00Z', // deleted in cloud at 09:00
          },
        ],
      };

      const merged = mergeAppData(localData, cloudData, new Date('2026-11-03T12:00:00Z').getTime());
      const notes = merged.notes as any[];

      assert.strictEqual(notes.length, 1);
      assert.strictEqual(notes[0].id, 'note-history');
      assert.ok(notes[0].deletedAt, 'Item must be marked deleted in local merge');
      assert.strictEqual(notes[0].deletedAt, '2026-11-03T09:00:00Z');
    });

    it('7. Edited after deletion -> undeleted with newer content', () => {
      // Scenario: User deleted task on Phone A at 10:00, but user edited it on Tablet B at 11:00
      const localData = {
        studyTasks: [
          {
            id: 'task-chem',
            title: 'Chemistry Lab Prep',
            updatedAt: '2026-11-03T10:00:00Z',
            deletedAt: '2026-11-03T10:00:00Z', // deleted at 10:00
          },
        ],
      };
      const cloudData = {
        studyTasks: [
          {
            id: 'task-chem',
            title: 'Chemistry Lab Prep (Updated Revision)',
            updatedAt: '2026-11-03T11:00:00Z', // updated later at 11:00
          },
        ],
      };

      const merged = mergeAppData(localData, cloudData, new Date('2026-11-03T12:00:00Z').getTime());
      const tasks = merged.studyTasks as any[];

      assert.strictEqual(tasks.length, 1);
      assert.strictEqual(tasks[0].id, 'task-chem');
      assert.strictEqual(tasks[0].title, 'Chemistry Lab Prep (Updated Revision)');
      assert.strictEqual(tasks[0].deletedAt, null, 'Item must be restored (undeleted)');
    });

    it('8. Tombstones older than 30 days are automatically purged', () => {
      const now = new Date('2026-11-03T12:00:00Z').getTime();
      const thirtyFiveDaysAgo = new Date('2026-09-29T12:00:00Z').toISOString();
      const fiveDaysAgo = new Date('2026-10-29T12:00:00Z').toISOString();

      const localData = {
        assignments: [
          {
            id: 'asg-expired',
            title: 'Old Assignment',
            deletedAt: thirtyFiveDaysAgo, // > 30 days old -> should be purged
          },
          {
            id: 'asg-recent',
            title: 'Recent Assignment',
            deletedAt: fiveDaysAgo, // 5 days old -> should be kept
          },
          {
            id: 'asg-active',
            title: 'Active Assignment',
          },
        ],
      };
      const cloudData = {
        assignments: [],
      };

      const merged = mergeAppData(localData, cloudData, now);
      const assignments = merged.assignments as any[];

      assert.strictEqual(assignments.length, 2, 'Expired tombstone must be purged');
      assert.ok(!assignments.some((a) => a.id === 'asg-expired'), 'Old tombstone must not exist');
      assert.ok(assignments.some((a) => a.id === 'asg-recent'), 'Recent tombstone must remain');
      assert.ok(assignments.some((a) => a.id === 'asg-active'), 'Active item must remain');
    });
  });

  describe('OAuth Configuration & Zero-Knowledge Passphrase Tests', () => {
    it('9. Web Client ID resolves from authConfig default and respects developer overrides', () => {
      resetCustomWebClientId();
      const defaultId = getEffectiveWebClientId();
      assert.ok(defaultId.includes('.apps.googleusercontent.com'), 'Default client ID must be present');

      // Developer overrides client ID
      const customId = 'custom-dev-client-id-12345.apps.googleusercontent.com';
      setCustomWebClientId(customId);
      assert.strictEqual(getEffectiveWebClientId(), customId);

      // Developer resets to default
      resetCustomWebClientId();
      assert.strictEqual(getEffectiveWebClientId(), defaultId);
    });

    it('10. Zero-knowledge custom passphrase encrypts and decrypts on any device knowing the passphrase', async () => {
      const mockUser = { id: 'phone1_google_user_id', email: 'student@example.com', name: 'Student' };
      const secretPassphrase = 'MySuperSecretStudentPassphrase2026!';

      // Set custom passphrase
      setCustomBackupPassphrase(secretPassphrase);
      assert.strictEqual(isCustomPassphraseEnabled(), true);

      const seed = getEncryptionSeed(mockUser);
      assert.ok(seed.startsWith('UserPass_'), 'Seed must be derived from user passphrase');

      const testPayload = {
        classes: [{ id: 'cls-bio', title: 'Biology 101' }],
        secretNotes: 'Passphrase protected study notes',
      };

      const encrypted = await encryptPayload(testPayload, seed);

      // Simulate a brand new phone with only the passphrase entered
      const newPhoneUser = { id: 'different_device_id', email: 'student@example.com', name: 'Student' };
      const newPhoneSeed = getEncryptionSeed(newPhoneUser, secretPassphrase);

      const decrypted = await decryptPayload(encrypted, newPhoneSeed);
      assert.deepStrictEqual(decrypted, testPayload, 'Decrypted payload on new phone must match original');

      // Clean up
      setCustomBackupPassphrase(null);
      assert.strictEqual(isCustomPassphraseEnabled(), false);
    });

    it('11. Wrong passphrase fails decryption gracefully with error', async () => {
      const mockUser = { id: 'google_user_id', email: 'student@example.com', name: 'Student' };
      const seed = getEncryptionSeed(mockUser, 'CorrectPassphrase123');

      const testPayload = { test: true, data: 'Sensitive' };
      const encrypted = await encryptPayload(testPayload, seed);

      // Attempt to decrypt with wrong passphrase
      const wrongSeed = getEncryptionSeed(mockUser, 'WrongPassphraseXYZ');
      await assert.rejects(
        async () => {
          await decryptPayload(encrypted, wrongSeed);
        },
        /Decryption failed/,
        'Must reject decryption with invalid passphrase'
      );
    });

    it('12. Error 28444 is diagnosed with actionable Google Cloud Console remediation steps', () => {
      const diag = diagnoseOAuthError('[28444] Developer console is not set up correctly');
      assert.strictEqual(diag.category, 'CONFIG_MISMATCH');
      assert.strictEqual(diag.code, '28444 (DEVELOPER_ERROR)');
      assert.ok(diag.actionSteps.some((s) => s.includes('com.classpulse.app')));
      assert.ok(diag.actionSteps.some((s) => s.includes('53:56:9F:A4:73:6D:81:F6:BE:A3:33:C8:3D:56:4A:67:C8:1B:52:5F')));
      assert.ok(diag.actionSteps.some((s) => s.includes('Web application')));
    });

    it('13. User cancellation, network error, and scope failure are distinguished accurately', () => {
      const cancelDiag = diagnoseOAuthError('Sign in was canceled: 16');
      assert.strictEqual(cancelDiag.category, 'USER_CANCELLED');

      const netDiag = diagnoseOAuthError('Network error timeout: 7');
      assert.strictEqual(netDiag.category, 'NETWORK');

      const scopeDiag = diagnoseOAuthError('Access_denied to drive.appdata');
      assert.strictEqual(scopeDiag.category, 'SCOPE_DENIED');
    });
  });
});
