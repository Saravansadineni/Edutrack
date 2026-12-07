import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getDriveSyncStatus,
  checkSavedAuthIdentity,
  initializeAuthState,
  markLoginSkipped,
  markLoginPromptShown,
  disconnectGoogleDrive,
  getValidAccessToken,
  forceExpireToken,
  STORAGE_KEYS,
} from '../src/services/driveSyncService.ts';
import { secureStorage } from '../src/services/secureStorageService.ts';

// In-memory mock for localStorage in Node environment
const mockStorage = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as any).localStorage = {
    getItem: (key: string) => mockStorage.get(key) ?? null,
    setItem: (key: string, val: string) => mockStorage.set(key, String(val)),
    removeItem: (key: string) => mockStorage.delete(key),
    clear: () => mockStorage.clear(),
  };
}

describe('Authentication Persistence & Startup Flow Tests', () => {
  beforeEach(async () => {
    mockStorage.clear();
    await secureStorage.clear();
  });

  it('1. First launch: login page shown once until user signs in or skips', async () => {
    const firstBoot = await initializeAuthState();
    assert.strictEqual(firstBoot.isSignedIn, false);
    assert.strictEqual(firstBoot.loginPromptShown, false);
    assert.strictEqual(firstBoot.hasMadeChoice, false, 'Full login page must show on first launch ever');

    const status = getDriveSyncStatus();
    assert.strictEqual(status.isConnected, false);

    // Completing login sets loginPromptShown = true and skipped = false
    await markLoginPromptShown();
    assert.strictEqual(mockStorage.get(STORAGE_KEYS.LOGIN_PROMPT_SHOWN), 'true');
    assert.strictEqual(mockStorage.get(STORAGE_KEYS.LOGIN_SKIPPED), 'false');
  });

  it('2. Skip then restart: login page NEVER appears again, guest mode persists', async () => {
    await markLoginSkipped();
    assert.strictEqual(mockStorage.get(STORAGE_KEYS.LOGIN_PROMPT_SHOWN), 'true');
    assert.strictEqual(mockStorage.get(STORAGE_KEYS.LOGIN_SKIPPED), 'true');

    // Simulate cold restart
    const restartBoot = await initializeAuthState();
    assert.strictEqual(restartBoot.isSignedIn, false, 'Guest is not signed in with Google');
    assert.strictEqual(restartBoot.isSkipped, true, 'Skip flag must remain true');
    assert.strictEqual(restartBoot.loginPromptShown, true, 'loginPromptShown must remain true');
    assert.strictEqual(restartBoot.hasMadeChoice, true, 'Login page must NOT be shown after skipping');

    // Core features work offline/signed-out cleanly
    const status = getDriveSyncStatus();
    assert.strictEqual(status.isConnected, false);
    assert.strictEqual(status.user, null);
  });

  it('3. Signed-in then restart: identity remembered BEFORE screen renders, no login page shown', async () => {
    const savedUser = {
      id: 'google-user-987654',
      email: 'student@university.edu',
      name: 'Alex Rivera',
      signedIn: true,
      isSignedIn: true,
    };
    mockStorage.set(STORAGE_KEYS.USER, JSON.stringify(savedUser));
    mockStorage.set(STORAGE_KEYS.IS_SIGNED_IN, 'true');
    mockStorage.set(STORAGE_KEYS.SIGNED_IN, 'true');
    mockStorage.set(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');
    mockStorage.set(STORAGE_KEYS.LOGIN_SKIPPED, 'false');

    // Cold start BEFORE any screen renders (no active token required!)
    const bootAuth = await initializeAuthState();
    assert.strictEqual(bootAuth.isSignedIn, true, 'User must stay signed in across restart/reboot');
    assert.strictEqual(bootAuth.loginPromptShown, true);
    assert.strictEqual(bootAuth.hasMadeChoice, true, 'Login page must NOT appear for signed-in returning user');
    assert.strictEqual(bootAuth.user?.email, 'student@university.edu');
    assert.strictEqual(bootAuth.user?.name, 'Alex Rivera');

    const status = getDriveSyncStatus();
    assert.strictEqual(status.isConnected, true, 'Drive sync status recognizes signed-in user immediately');
    assert.strictEqual(status.user?.id, 'google-user-987654');
    assert.strictEqual(status.needsReconnect, false);
  });

  it('4. Token cached reuse (until 2 minutes before expiry) & expiry with silent refresh failing keeps user signed in + shows Reconnect banner', async () => {
    const user = {
      id: 'google-user-111',
      email: 'maya@campus.edu',
      name: 'Maya Lin',
      signedIn: true,
      isSignedIn: true,
    };
    mockStorage.set(STORAGE_KEYS.USER, JSON.stringify(user));
    mockStorage.set(STORAGE_KEYS.IS_SIGNED_IN, 'true');
    mockStorage.set(STORAGE_KEYS.SIGNED_IN, 'true');
    mockStorage.set(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');

    // A. Cached token valid (> 2 min remaining) is reused without hitting Google
    await secureStorage.setItem(STORAGE_KEYS.TOKEN, 'valid-cached-token');
    await secureStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, String(Date.now() + 5 * 60 * 1000));
    const reusedToken = await getValidAccessToken();
    assert.strictEqual(reusedToken, 'valid-cached-token', 'Fresh token must be reused until 2 minutes before expiry');

    // Ensure tokens are NEVER in localStorage
    assert.strictEqual(mockStorage.get(STORAGE_KEYS.TOKEN), undefined);
    assert.strictEqual(mockStorage.get(STORAGE_KEYS.TOKEN_EXPIRY), undefined);

    // B. Token expired (or within 2-min buffer) + silent refresh fails
    await forceExpireToken();
    const exp = await secureStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRY);
    assert.strictEqual(exp, '0');

    await assert.rejects(
      async () => {
        await getValidAccessToken();
      },
      /Silent token refresh failed/,
      'Should throw friendly error when silent refresh cannot reach provider'
    );

    // CRITICAL: User MUST stay signed in, identity kept intact, and needsReconnect banner flagged!
    const status = getDriveSyncStatus();
    assert.strictEqual(status.isConnected, true, 'User MUST stay signed in when token expires and refresh fails');
    assert.strictEqual(status.user?.email, 'maya@campus.edu', 'User identity must NOT be wiped');
    assert.strictEqual(status.needsReconnect, true, 'needsReconnect banner flag must be set');

    const bootAfterExpiry = await initializeAuthState();
    assert.strictEqual(bootAfterExpiry.hasMadeChoice, true, 'Login page must STILL not pop up on restart after token expiry');
  });

  it('5. Sign out: clears identity, flags, and secure tokens, so login page shows again once', async () => {
    const user = { id: 'usr-99', email: 'test@edutrack.app', name: 'Test User', signedIn: true, isSignedIn: true };
    mockStorage.set(STORAGE_KEYS.USER, JSON.stringify(user));
    mockStorage.set(STORAGE_KEYS.IS_SIGNED_IN, 'true');
    mockStorage.set(STORAGE_KEYS.SIGNED_IN, 'true');
    mockStorage.set(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');
    mockStorage.set(STORAGE_KEYS.RECONNECT_REQUIRED, 'true');

    await secureStorage.setItem(STORAGE_KEYS.TOKEN, 'active-access-token-xyz');
    await secureStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, String(Date.now() + 3600000));

    // Execute explicit Sign Out
    await disconnectGoogleDrive();

    // Persistent identity and prompt flags are cleared so login page shows once again
    const authAfterSignOut = checkSavedAuthIdentity();
    assert.strictEqual(authAfterSignOut.isSignedIn, false, 'User must no longer be signed in');
    assert.strictEqual(authAfterSignOut.user, null, 'User identity must be cleared');
    assert.strictEqual(authAfterSignOut.loginPromptShown, false, 'loginPromptShown resets on Sign Out so login page shows once');
    assert.strictEqual(authAfterSignOut.hasMadeChoice, false, 'App routes to LoginPage once after Sign Out');

    // Secure storage tokens are cleared
    assert.strictEqual(await secureStorage.getItem(STORAGE_KEYS.TOKEN), null, 'Access token cleared from secure storage');
    assert.strictEqual(await secureStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRY), null, 'Token expiry cleared from secure storage');

    // After skipping once post sign-out, login page stops showing again
    await markLoginSkipped();
    assert.strictEqual(checkSavedAuthIdentity().hasMadeChoice, true);
  });
});
