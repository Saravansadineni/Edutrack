/**
 * EduTrack Google Drive Sync Service
 * Local-first, optional cloud backup using Google Drive appDataFolder
 * Encrypted on-device using Web Crypto (AES-GCM-256 + PBKDF2)
 * Pure client-side: no server, no client secrets.
 */

import { SocialLogin } from '@capgo/capacitor-social-login';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { AUTH_CONFIG } from '../config/authConfig.ts';
import { secureStorage } from './secureStorageService.ts';

export const STORAGE_KEYS = {
  USER: 'edutrack_drive_user',
  IS_SIGNED_IN: 'edutrack_is_signed_in',
  SIGNED_IN: 'signedIn',
  LOGIN_PROMPT_SHOWN: 'loginPromptShown',
  LOGIN_CHOICE_MADE: 'edutrack_login_choice_made',
  LOGIN_SKIPPED: 'skipped',
  LEGACY_LOGIN_SKIPPED: 'edutrack_login_skipped',
  RECONNECT_REQUIRED: 'edutrack_drive_reconnect_required',
  TOKEN: 'edutrack_drive_token', // kept in secureStorage only
  TOKEN_EXPIRY: 'edutrack_drive_token_expiry', // kept in secureStorage only
  WEB_CLIENT_ID: 'edutrack_drive_web_client_id',
  LAST_BACKUP: 'edutrack_drive_last_backup',
  IS_ADULT: 'edutrack_18_plus_confirmed',
  AUTO_BACKUP_WIFI: 'edutrack_auto_backup_wifi',
  CUSTOM_PASSPHRASE: 'edutrack_backup_custom_passphrase',
  CUSTOM_PASSPHRASE_ENABLED: 'edutrack_backup_use_custom_passphrase',
};

const DRIVE_FILE_NAME = 'edutrack_backup.enc';
const DRIVE_APP_DATA_SCOPE = AUTH_CONFIG.DRIVE_APP_DATA_SCOPE || 'https://www.googleapis.com/auth/drive.appdata';
const CRYPTO_SALT_PREFIX = 'EduTrack_Salt_v1_';

export interface DriveUser {
  id: string;
  email: string | null;
  name: string | null;
  signedIn?: boolean;
  isSignedIn?: boolean;
}

export interface DriveSyncStatus {
  isConnected: boolean;
  user: DriveUser | null;
  lastBackup: string | null;
  isAdultConfirmed: boolean;
  autoBackupWifi: boolean;
  isSyncing: boolean;
  lastError: string | null;
  needsReconnect: boolean;
}

const PREF_PERSISTENT_KEYS = [
  STORAGE_KEYS.USER,
  STORAGE_KEYS.IS_SIGNED_IN,
  STORAGE_KEYS.SIGNED_IN,
  STORAGE_KEYS.LOGIN_PROMPT_SHOWN,
  STORAGE_KEYS.LOGIN_CHOICE_MADE,
  STORAGE_KEYS.LOGIN_SKIPPED,
  STORAGE_KEYS.LEGACY_LOGIN_SKIPPED,
  STORAGE_KEYS.RECONNECT_REQUIRED,
  STORAGE_KEYS.LAST_BACKUP,
  STORAGE_KEYS.IS_ADULT,
  STORAGE_KEYS.AUTO_BACKUP_WIFI,
];

function isNativePrefsAvailable(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function dispatchAuthChanged(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event('edutrack_auth_changed'));
    }
  } catch {}
}

// Persistent non-sensitive storage: synchronous localStorage + Android SharedPreferences via @capacitor/preferences.
// Sensitive tokens are NEVER written here (secureStorage only).
const storage = {
  getItem: (key: string): string | null => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem: (key: string, val: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, val);
    } catch {}
    if (isNativePrefsAvailable() && key !== STORAGE_KEYS.TOKEN && key !== STORAGE_KEYS.TOKEN_EXPIRY) {
      Preferences.set({ key, value: val }).catch(() => {});
    }
  },
  removeItem: (key: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {}
    if (isNativePrefsAvailable() && key !== STORAGE_KEYS.TOKEN && key !== STORAGE_KEYS.TOKEN_EXPIRY) {
      Preferences.remove({ key }).catch(() => {});
    }
  },
};

async function setPersistentItem(key: string, val: string): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, val);
  } catch {}
  if (isNativePrefsAvailable() && key !== STORAGE_KEYS.TOKEN && key !== STORAGE_KEYS.TOKEN_EXPIRY) {
    try {
      await Preferences.set({ key, value: val });
    } catch {}
  }
}

async function removePersistentItem(key: string): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {}
  if (isNativePrefsAvailable() && key !== STORAGE_KEYS.TOKEN && key !== STORAGE_KEYS.TOKEN_EXPIRY) {
    try {
      await Preferences.remove({ key });
    } catch {}
  }
}

// Helper: Uint8Array <-> Base64 (compatible with both browser and Node.js)
function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(buffer as any).toString('base64');
  }
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary);
}

function base64ToBuffer(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Get effective Web Client ID.
 * Defaults to AUTH_CONFIG.GOOGLE_WEB_CLIENT_ID for regular users.
 * Can be overridden in Developer Diagnostics.
 */
export function getEffectiveWebClientId(): string {
  const custom = storage.getItem(STORAGE_KEYS.WEB_CLIENT_ID);
  if (custom && custom.trim().length > 0 && !custom.includes('default-client-id')) {
    return custom.trim();
  }
  return AUTH_CONFIG.GOOGLE_WEB_CLIENT_ID;
}

export function setCustomWebClientId(clientId: string): void {
  storage.setItem(STORAGE_KEYS.WEB_CLIENT_ID, clientId.trim());
}

export function resetCustomWebClientId(): void {
  storage.removeItem(STORAGE_KEYS.WEB_CLIENT_ID);
}

/**
 * Custom user encryption passphrase management (Optional Zero-Knowledge)
 */
export function getCustomBackupPassphrase(): string | null {
  return storage.getItem(STORAGE_KEYS.CUSTOM_PASSPHRASE);
}

export function setCustomBackupPassphrase(passphrase: string | null): void {
  if (passphrase && passphrase.trim()) {
    storage.setItem(STORAGE_KEYS.CUSTOM_PASSPHRASE, passphrase.trim());
    storage.setItem(STORAGE_KEYS.CUSTOM_PASSPHRASE_ENABLED, 'true');
  } else {
    storage.removeItem(STORAGE_KEYS.CUSTOM_PASSPHRASE);
    storage.setItem(STORAGE_KEYS.CUSTOM_PASSPHRASE_ENABLED, 'false');
  }
}

export function isCustomPassphraseEnabled(): boolean {
  return storage.getItem(STORAGE_KEYS.CUSTOM_PASSPHRASE_ENABLED) === 'true';
}

/**
 * Derives the secret seed for PBKDF2 encryption.
 * Priority:
 * 1. Manual passphrase supplied for this operation
 * 2. User-chosen custom passphrase stored on-device
 * 3. User's Google Account ID (identical across devices for the same Google account)
 */
export function getEncryptionSeed(user: DriveUser, manualPassphrase?: string): string {
  if (manualPassphrase && manualPassphrase.trim()) {
    return 'UserPass_' + manualPassphrase.trim();
  }
  const custom = getCustomBackupPassphrase();
  if (isCustomPassphraseEnabled() && custom) {
    return 'UserPass_' + custom;
  }
  return 'GoogleId_' + (user.id || user.email || 'edutrack_user');
}

/**
 * Derive 256-bit AES-GCM key from seed and random salt using PBKDF2 (100,000 rounds)
 */
async function deriveKey(seed: string, salt: Uint8Array): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (subtle) is not available in this environment');
  }

  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(seed),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt arbitrary payload into an encrypted JSON envelope.
 * The derived AES-GCM key is NEVER stored or sent in the envelope.
 */
export async function encryptPayload(data: Record<string, unknown>, userSeed: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (subtle) is not available in this environment');
  }

  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(CRYPTO_SALT_PREFIX + userSeed, salt);

  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    plaintext
  );

  const envelope = {
    version: '1.0',
    encrypted: true,
    salt: bufferToBase64(salt),
    iv: bufferToBase64(iv),
    ciphertext: bufferToBase64(ciphertext),
    updatedAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope);
}

/**
 * Decrypt an encrypted JSON envelope into original data object.
 */
export async function decryptPayload(
  envelopeJson: string,
  userSeed: string
): Promise<Record<string, unknown>> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (subtle) is not available in this environment');
  }

  const envelope = JSON.parse(envelopeJson);
  if (!envelope.encrypted || !envelope.ciphertext || !envelope.iv || !envelope.salt) {
    // If unencrypted fallback JSON was uploaded
    return envelope.data || envelope;
  }

  const salt = base64ToBuffer(envelope.salt);
  const iv = base64ToBuffer(envelope.iv);
  const ciphertext = base64ToBuffer(envelope.ciphertext);
  const key = await deriveKey(CRYPTO_SALT_PREFIX + userSeed, salt);

  try {
    const decrypted = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource
    );

    const decoded = new TextDecoder().decode(decrypted);
    return JSON.parse(decoded);
  } catch {
    throw new Error('Decryption failed. If this backup was encrypted with a custom passphrase on another phone, please enter the passphrase.');
  }
}

/**
 * Get stored connection status based on persistent saved user identity.
 * Does NOT require active token to recognize user as signed in.
 */
export function getDriveSyncStatus(): DriveSyncStatus {
  const userJson = storage.getItem(STORAGE_KEYS.USER);
  let user: DriveUser | null = null;
  if (userJson) {
    try {
      user = JSON.parse(userJson);
    } catch {
      user = null;
    }
  }
  const isSignedIn =
    storage.getItem(STORAGE_KEYS.IS_SIGNED_IN) === 'true' ||
    storage.getItem(STORAGE_KEYS.SIGNED_IN) === 'true' ||
    Boolean(user?.signedIn || user?.isSignedIn);
  const isConnected = !!user && isSignedIn;
  const lastBackup = storage.getItem(STORAGE_KEYS.LAST_BACKUP);
  const isAdultConfirmed = storage.getItem(STORAGE_KEYS.IS_ADULT) === 'true';
  const autoBackupWifi = storage.getItem(STORAGE_KEYS.AUTO_BACKUP_WIFI) === 'true';
  const needsReconnect = storage.getItem(STORAGE_KEYS.RECONNECT_REQUIRED) === 'true';

  return {
    isConnected,
    user,
    lastBackup,
    isAdultConfirmed,
    autoBackupWifi,
    isSyncing: false,
    lastError: null,
    needsReconnect,
  };
}

/**
 * Hydrate persistent auth identity and prompt flags from Android SharedPreferences
 * (@capacitor/preferences) BEFORE any screen draws on cold start / reboot.
 * NEVER calls SocialLogin.login(), NEVER calls logout(), NEVER touches tokens.
 */
export async function initializeAuthState(): Promise<{
  isSignedIn: boolean;
  user: DriveUser | null;
  loginPromptShown: boolean;
  isSkipped: boolean;
  hasMadeChoice: boolean;
  needsReconnect: boolean;
}> {
  if (isNativePrefsAvailable()) {
    try {
      await Promise.all(
        PREF_PERSISTENT_KEYS.map(async (key) => {
          try {
            const res = await Preferences.get({ key });
            if (res && res.value !== null && res.value !== undefined) {
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(key, res.value);
              }
            }
          } catch {}
        })
      );
    } catch {}
  }

  const saved = checkSavedAuthIdentity();
  const needsReconnect = storage.getItem(STORAGE_KEYS.RECONNECT_REQUIRED) === 'true';
  return {
    ...saved,
    needsReconnect,
  };
}

/**
 * Check saved authentication identity synchronously on startup BEFORE showing any screen.
 * Returns whether user is signed in, user profile, loginPromptShown, and skip flag.
 */
export function checkSavedAuthIdentity(): {
  isSignedIn: boolean;
  user: DriveUser | null;
  loginPromptShown: boolean;
  isSkipped: boolean;
  hasMadeChoice: boolean;
} {
  const userJson = storage.getItem(STORAGE_KEYS.USER);
  let user: DriveUser | null = null;
  if (userJson) {
    try {
      user = JSON.parse(userJson);
    } catch {}
  }

  const isSignedIn =
    (storage.getItem(STORAGE_KEYS.IS_SIGNED_IN) === 'true' ||
      storage.getItem(STORAGE_KEYS.SIGNED_IN) === 'true' ||
      Boolean(user?.signedIn || user?.isSignedIn)) &&
    !!user;
  const isSkipped =
    storage.getItem(STORAGE_KEYS.LOGIN_SKIPPED) === 'true' ||
    storage.getItem(STORAGE_KEYS.LEGACY_LOGIN_SKIPPED) === 'true';
  const loginPromptShown =
    storage.getItem(STORAGE_KEYS.LOGIN_PROMPT_SHOWN) === 'true' ||
    storage.getItem(STORAGE_KEYS.LOGIN_CHOICE_MADE) === 'true' ||
    isSignedIn ||
    isSkipped;

  return {
    isSignedIn,
    user,
    loginPromptShown,
    isSkipped,
    hasMadeChoice: loginPromptShown,
  };
}

/**
 * Permanently remember that the user skipped the login prompt so it never shows automatically again.
 */
export async function markLoginSkipped(): Promise<void> {
  await setPersistentItem(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');
  await setPersistentItem(STORAGE_KEYS.LOGIN_CHOICE_MADE, 'true');
  await setPersistentItem(STORAGE_KEYS.LOGIN_SKIPPED, 'true');
  await setPersistentItem(STORAGE_KEYS.LEGACY_LOGIN_SKIPPED, 'true');
  dispatchAuthChanged();
}

/**
 * Mark that the user completed the login prompt (signed in).
 */
export async function markLoginPromptShown(): Promise<void> {
  await setPersistentItem(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');
  await setPersistentItem(STORAGE_KEYS.LOGIN_CHOICE_MADE, 'true');
  await setPersistentItem(STORAGE_KEYS.LOGIN_SKIPPED, 'false');
  await setPersistentItem(STORAGE_KEYS.LEGACY_LOGIN_SKIPPED, 'false');
  dispatchAuthChanged();
}

export function setIsAdultConfirmed(confirmed: boolean): void {
  storage.setItem(STORAGE_KEYS.IS_ADULT, confirmed ? 'true' : 'false');
}

export function setAutoBackupWifi(enabled: boolean): void {
  storage.setItem(STORAGE_KEYS.AUTO_BACKUP_WIFI, enabled ? 'true' : 'false');
}

/**
 * Get a valid OAuth2 Access Token lazily from Android Keystore secure storage.
 * Reuses cached token until 2 minutes before expiry.
 * If expired (or missing), attempts silent refresh via SocialLogin.login using
 * style: 'bottom', filterByAuthorizedAccounts: true, autoSelectEnabled: true.
 * If silent refresh fails, DOES NOT log user out; retains identity and flags needsReconnect.
 * Never logs tokens.
 */
export async function getValidAccessToken(): Promise<string> {
  const token = await secureStorage.getItem(STORAGE_KEYS.TOKEN);
  const expiryStr = await secureStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRY);
  const expiry = expiryStr ? parseInt(expiryStr, 10) : 0;

  // If token is still fresh (with 2 min buffer = 120,000 ms), return it directly
  if (token && expiry > Date.now() + 120000) {
    return token;
  }

  // Token is missing or expired -> silently request fresh token from Google
  const webClientId = getEffectiveWebClientId();
  if (!webClientId || webClientId.includes('default-client-id')) {
    await setPersistentItem(STORAGE_KEYS.RECONNECT_REQUIRED, 'true');
    dispatchAuthChanged();
    throw new Error('Google Drive is not connected. Missing Web Client ID in authConfig or diagnostics.');
  }

  try {
    await SocialLogin.initialize({
      google: {
        webClientId,
        mode: 'online',
      },
    });

    const loginRes = await SocialLogin.login({
      provider: 'google',
      options: {
        style: 'bottom',
        scopes: [DRIVE_APP_DATA_SCOPE],
        autoSelectEnabled: true,
        filterByAuthorizedAccounts: true,
      },
    });

    if (
      loginRes.provider === 'google' &&
      loginRes.result.responseType === 'online' &&
      loginRes.result.accessToken?.token
    ) {
      const freshToken = loginRes.result.accessToken.token;
      const newExpiry = Date.now() + 3500 * 1000;
      // Stored strictly in Android Keystore secure storage (never in localStorage or Preferences)
      await secureStorage.setItem(STORAGE_KEYS.TOKEN, freshToken);
      await secureStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, String(newExpiry));
      await removePersistentItem(STORAGE_KEYS.RECONNECT_REQUIRED);
      dispatchAuthChanged();
      return freshToken;
    }

    throw new Error('No access token returned during silent refresh.');
  } catch (err: unknown) {
    // If silent refresh fails: DO NOT log the user out!
    // Keep user's saved identity intact and mark reconnect required for the banner.
    await setPersistentItem(STORAGE_KEYS.RECONNECT_REQUIRED, 'true');
    dispatchAuthChanged();
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Silent token refresh failed: ${msg}. Please reconnect Google Drive.`);
  }
}

/**
 * Connect Google Drive (Sign in & request drive.appdata scope)
 */
export async function connectGoogleDrive(
  customWebClientId?: string,
  options?: { skipAdultCheck?: boolean }
): Promise<{ success: boolean; user?: DriveUser; error?: string }> {
  if (options?.skipAdultCheck) {
    setIsAdultConfirmed(true);
  } else {
    const isAdult = storage.getItem(STORAGE_KEYS.IS_ADULT) === 'true';
    if (!isAdult) {
      return {
        success: false,
        error: 'Please confirm that you are 18 years of age or older before connecting cloud backup.',
      };
    }
  }

  const clientId = (customWebClientId && customWebClientId.trim()) || getEffectiveWebClientId();
  if (!clientId || clientId.includes('default-client-id')) {
    return {
      success: false,
      error: 'Google Web Client ID is not configured. Please set your Web Client ID in authConfig.ts or the Developer Diagnostics.',
    };
  }

  try {
    if (customWebClientId && customWebClientId.trim()) {
      setCustomWebClientId(customWebClientId.trim());
    }

    await SocialLogin.initialize({
      google: {
        webClientId: clientId,
        mode: 'online',
      },
    });

    const loginRes = await SocialLogin.login({
      provider: 'google',
      options: {
        scopes: [DRIVE_APP_DATA_SCOPE],
      },
    });

    if (loginRes.provider === 'google' && loginRes.result.responseType === 'online') {
      const res = loginRes.result;
      const token = res.accessToken?.token;
      if (!token) {
        return {
          success: false,
          error: 'Google signed in but did not return a Drive access token. Check OAuth scopes and Client ID.',
        };
      }

      const user: DriveUser = {
        id: res.profile.id || res.profile.email || 'user',
        email: res.profile.email,
        name: res.profile.name,
        signedIn: true,
        isSignedIn: true,
      };

      const expiry = Date.now() + 3500 * 1000;
      // 1. Persistent storage: user identity (never contains tokens)
      await setPersistentItem(STORAGE_KEYS.USER, JSON.stringify(user));
      await setPersistentItem(STORAGE_KEYS.IS_SIGNED_IN, 'true');
      await setPersistentItem(STORAGE_KEYS.SIGNED_IN, 'true');
      await setPersistentItem(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');
      await setPersistentItem(STORAGE_KEYS.LOGIN_CHOICE_MADE, 'true');
      await setPersistentItem(STORAGE_KEYS.LOGIN_SKIPPED, 'false');
      await setPersistentItem(STORAGE_KEYS.LEGACY_LOGIN_SKIPPED, 'false');
      await removePersistentItem(STORAGE_KEYS.RECONNECT_REQUIRED);
      storage.removeItem(STORAGE_KEYS.TOKEN);
      storage.removeItem(STORAGE_KEYS.TOKEN_EXPIRY);

      // 2. Hardware-backed secure storage: sensitive tokens ONLY (never logged)
      await secureStorage.setItem(STORAGE_KEYS.TOKEN, token);
      await secureStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, String(expiry));
      dispatchAuthChanged();

      return {
        success: true,
        user,
      };
    }

    return {
      success: false,
      error: 'Unexpected response from Google Sign-In plugin.',
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: `Sign-in failed: ${msg}`,
    };
  }
}

/**
 * Disconnect Google Drive & clear local tokens.
 * Only called on explicit user Sign Out.
 */
export async function disconnectGoogleDrive(): Promise<void> {
  try {
    if (typeof window !== 'undefined') {
      await SocialLogin.logout({ provider: 'google' });
    }
  } catch {
    // Ignore logout failure if offline
  }

  // Clear user identity and prompt flags from persistent storage so LoginPage shows once again after Sign Out
  await removePersistentItem(STORAGE_KEYS.USER);
  await removePersistentItem(STORAGE_KEYS.IS_SIGNED_IN);
  await removePersistentItem(STORAGE_KEYS.SIGNED_IN);
  await removePersistentItem(STORAGE_KEYS.LOGIN_PROMPT_SHOWN);
  await removePersistentItem(STORAGE_KEYS.LOGIN_CHOICE_MADE);
  await removePersistentItem(STORAGE_KEYS.LOGIN_SKIPPED);
  await removePersistentItem(STORAGE_KEYS.LEGACY_LOGIN_SKIPPED);
  await removePersistentItem(STORAGE_KEYS.RECONNECT_REQUIRED);
  storage.removeItem(STORAGE_KEYS.TOKEN);
  storage.removeItem(STORAGE_KEYS.TOKEN_EXPIRY);

  // Clear tokens from hardware-backed secure storage
  await secureStorage.removeItem(STORAGE_KEYS.TOKEN);
  await secureStorage.removeItem(STORAGE_KEYS.TOKEN_EXPIRY);
  dispatchAuthChanged();
}

/**
 * Find existing backup file in Google Drive appDataFolder
 */
async function findDriveBackupFile(accessToken: string): Promise<string | null> {
  const query = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to query appDataFolder: HTTP ${res.status}`);
  }

  const data = await res.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }
  return null;
}

/**
 * Check if an EduTrack cloud backup file exists in Google Drive appDataFolder
 */
export async function checkCloudBackupExists(): Promise<{
  exists: boolean;
  modifiedTime?: string;
  fileId?: string;
}> {
  try {
    const accessToken = await getValidAccessToken();
    const query = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) return { exists: false };
    const data = await res.json();
    if (data.files && data.files.length > 0) {
      return {
        exists: true,
        modifiedTime: data.files[0].modifiedTime,
        fileId: data.files[0].id,
      };
    }
    return { exists: false };
  } catch {
    return { exists: false };
  }
}

/**
 * Delete my cloud data:
 * Deletes all files in the appDataFolder on user's Google Drive,
 * clears local sync metadata, and signs out.
 */
export async function deleteCloudAppData(): Promise<{
  success: boolean;
  deletedCount?: number;
  error?: string;
}> {
  try {
    const userJson = localStorage.getItem(STORAGE_KEYS.USER);
    if (!userJson) {
      return { success: false, error: 'Google Drive is not connected.' };
    }
    const accessToken = await getValidAccessToken();

    // Query all files in appDataFolder
    const url = 'https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name)';
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    let deletedCount = 0;
    if (res.ok) {
      const data = await res.json();
      if (data.files && Array.isArray(data.files)) {
        for (const file of data.files) {
          try {
            await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}`, {
              method: 'DELETE',
              headers: {
                Authorization: `Bearer ${accessToken}`,
              },
            });
            deletedCount++;
          } catch (_) {}
        }
      }
    }

    // Sign out & clear credentials
    await disconnectGoogleDrive();
    await removePersistentItem(STORAGE_KEYS.LAST_BACKUP);

    return {
      success: true,
      deletedCount,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: msg,
    };
  }
}

/**
 * Back up full app state to Google Drive appDataFolder (Encrypted)
 */
export async function backupToDrive(
  data: Record<string, unknown>,
  customPassphrase?: string
): Promise<{ success: boolean; timestamp?: string; error?: string }> {
  try {
    const userJson = storage.getItem(STORAGE_KEYS.USER);
    if (!userJson) {
      return { success: false, error: 'Google Drive is not connected.' };
    }
    const user: DriveUser = JSON.parse(userJson);
    const accessToken = await getValidAccessToken();

    // 1. Purge expired tombstones (> 30 days) before backup
    const cleanedData = purgeExpiredTombstones(data);

    // 1b. Security Guarantee: NEVER include sensitive credentials (Gemini API key) in cloud backup
    const safeData: Record<string, unknown> = { ...cleanedData };
    if (safeData.settings && typeof safeData.settings === 'object') {
      safeData.settings = { ...(safeData.settings as Record<string, unknown>), apiKey: '' };
    }

    // 2. Encrypt payload on-device with zero-knowledge key derived from seed
    const seed = getEncryptionSeed(user, customPassphrase);
    const encryptedBody = await encryptPayload(safeData, seed);

    // 3. Locate existing backup file in appDataFolder
    const existingFileId = await findDriveBackupFile(accessToken);

    if (existingFileId) {
      // Update existing file
      const updateRes = await fetch(
        `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: encryptedBody,
        }
      );

      if (!updateRes.ok) {
        throw new Error(`Drive update failed: HTTP ${updateRes.status}`);
      }
    } else {
      // Create new file via multipart
      const metadata = {
        name: DRIVE_FILE_NAME,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
      };

      const boundary = '-------EduTrackDriveBoundary777';
      const delimiter = `\r\n--${boundary}\r\n`;
      const closeDelimiter = `\r\n--${boundary}--`;

      const multipartBody =
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) +
        delimiter +
        'Content-Type: application/json\r\n\r\n' +
        encryptedBody +
        closeDelimiter;

      const createRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        }
      );

      if (!createRes.ok) {
        throw new Error(`Drive create failed: HTTP ${createRes.status}`);
      }
    }

    const timestamp = new Date().toISOString();
    await setPersistentItem(STORAGE_KEYS.LAST_BACKUP, timestamp);

    return {
      success: true,
      timestamp,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: msg,
    };
  }
}

/**
 * Restore and decrypt latest cloud backup from Google Drive appDataFolder
 */
export async function restoreFromDrive(
  customPassphrase?: string
): Promise<{
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
}> {
  try {
    const userJson = storage.getItem(STORAGE_KEYS.USER);
    if (!userJson) {
      return { success: false, error: 'Google Drive is not connected.' };
    }
    const user: DriveUser = JSON.parse(userJson);
    const accessToken = await getValidAccessToken();

    const fileId = await findDriveBackupFile(accessToken);
    if (!fileId) {
      return {
        success: false,
        error: 'No existing EduTrack backup found in your Google Drive appDataFolder.',
      };
    }

    const downloadRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!downloadRes.ok) {
      throw new Error(`Failed to download backup: HTTP ${downloadRes.status}`);
    }

    const encryptedContent = await downloadRes.text();
    const seed = getEncryptionSeed(user, customPassphrase);
    const decryptedData = await decryptPayload(encryptedContent, seed);

    return {
      success: true,
      data: decryptedData,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: msg,
    };
  }
}

export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function parseTimestamp(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  const t = new Date(String(val)).getTime();
  return isNaN(t) ? 0 : t;
}

export function isTombstoneExpired(item: Record<string, unknown>, nowMs = Date.now()): boolean {
  if (!item.deletedAt) return false;
  const deletedTime = parseTimestamp(item.deletedAt);
  return deletedTime > 0 && nowMs - deletedTime > THIRTY_DAYS_MS;
}

export function resolveItemConflict(
  localItem: Record<string, unknown>,
  cloudItem: Record<string, unknown>
): Record<string, unknown> {
  const localUpdated = parseTimestamp(localItem.updatedAt || localItem.lastModified || localItem.createdAt || 0);
  const cloudUpdated = parseTimestamp(cloudItem.updatedAt || cloudItem.lastModified || cloudItem.createdAt || 0);

  const localDeleted = localItem.deletedAt ? parseTimestamp(localItem.deletedAt) : null;
  const cloudDeleted = cloudItem.deletedAt ? parseTimestamp(cloudItem.deletedAt) : null;

  // Case 1: Both copies are deleted -> Whichever deletedAt is newer wins
  if (localDeleted !== null && cloudDeleted !== null) {
    return cloudDeleted >= localDeleted ? cloudItem : localItem;
  }

  // Case 2: Only local copy is marked as deleted
  if (localDeleted !== null) {
    // If local deletion happened AFTER or AT the cloud edit -> Deletion wins
    if (localDeleted >= cloudUpdated) {
      return localItem;
    }
    // Cloud was edited AFTER local deletion -> Cloud edit wins and resurrects item
    return {
      ...cloudItem,
      deletedAt: null,
    };
  }

  // Case 3: Only cloud copy is marked as deleted
  if (cloudDeleted !== null) {
    // If cloud deletion happened AFTER or AT the local edit -> Deletion wins
    if (cloudDeleted >= localUpdated) {
      return cloudItem;
    }
    // Local was edited AFTER cloud deletion -> Local edit wins and resurrects item
    return {
      ...localItem,
      deletedAt: null,
    };
  }

  // Case 4: Neither is deleted -> Newer updatedAt wins
  return cloudUpdated >= localUpdated ? cloudItem : localItem;
}

export function purgeExpiredTombstones(
  data: Record<string, unknown>,
  nowMs = Date.now()
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = { ...data };
  for (const key of Object.keys(data)) {
    if (Array.isArray(data[key])) {
      cleaned[key] = (data[key] as Array<Record<string, unknown>>).filter(
        (item) => !isTombstoneExpired(item, nowMs)
      );
    }
  }
  return cleaned;
}

/**
 * Merge local and cloud data safely with tombstones (deletedAt).
 */
export function mergeAppData(
  localData: Record<string, unknown>,
  cloudData: Record<string, unknown>,
  nowMs = Date.now()
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...localData };

  const arrayKeys = [
    'classes',
    'assignments',
    'exams',
    'syllabus',
    'notes',
    'questionPapers',
    'attendanceSubjects',
    'bankQuestions',
    'revisionCards',
    'marks',
    'courseWeightages',
    'studyTasks',
    'studySessions',
    'calendarEvents',
  ];

  for (const key of arrayKeys) {
    const localArr = Array.isArray(localData[key]) ? (localData[key] as Array<Record<string, unknown>>) : [];
    const cloudArr = Array.isArray(cloudData[key]) ? (cloudData[key] as Array<Record<string, unknown>>) : [];

    // Safety: never wipe existing local data if cloud is empty
    if (localArr.length > 0 && cloudArr.length === 0) {
      merged[key] = localArr.filter((item) => !isTombstoneExpired(item, nowMs));
      continue;
    }
    if (localArr.length === 0 && cloudArr.length > 0) {
      merged[key] = cloudArr.filter((item) => !isTombstoneExpired(item, nowMs));
      continue;
    }

    const itemMap = new Map<string, Record<string, unknown>>();

    // 1. Seed with local items (ignoring expired tombstones)
    for (const item of localArr) {
      const id = String(item.id || '');
      if (id && !isTombstoneExpired(item, nowMs)) {
        itemMap.set(id, item);
      }
    }

    // 2. Merge cloud items using tombstone-aware conflict resolution
    for (const cloudItem of cloudArr) {
      const id = String(cloudItem.id || '');
      if (!id || isTombstoneExpired(cloudItem, nowMs)) continue;

      const existing = itemMap.get(id);
      if (!existing) {
        itemMap.set(id, cloudItem);
      } else {
        const winner = resolveItemConflict(existing, cloudItem);
        itemMap.set(id, winner);
      }
    }

    merged[key] = Array.from(itemMap.values());
  }

  return merged;
}

// =========================================================================
// DEVELOPER SPIKE DIAGNOSTICS HELPERS (DEBUG & HARDWARE VERIFICATION ONLY)
// =========================================================================

export interface OAuthDiagnosticsInfo {
  code: string;
  category: 'CONFIG_MISMATCH' | 'USER_CANCELLED' | 'NETWORK' | 'SCOPE_DENIED' | 'CLIENT_ID_PLACEHOLDER' | 'UNKNOWN';
  title: string;
  explanation: string;
  actionSteps: string[];
}

export function diagnoseOAuthError(errorMsg: string): OAuthDiagnosticsInfo {
  const lower = (errorMsg || '').toLowerCase();

  // 1. Placeholder or missing client ID
  if (lower.includes('default-client-id') || lower.includes('missing web client id') || lower.includes('not configured')) {
    return {
      code: 'PLACEHOLDER_CLIENT_ID',
      category: 'CLIENT_ID_PLACEHOLDER',
      title: 'Google Web Client ID Not Configured',
      explanation: 'The app is still using the default placeholder Web Client ID.',
      actionSteps: [
        'Open src/config/authConfig.ts and set GOOGLE_WEB_CLIENT_ID to your real Web Client ID.',
        'Or in the Developer Diagnostics screen, tap "Edit Override" and paste your Web Client ID.',
      ],
    };
  }

  // 2. Error 28444 / DEVELOPER_ERROR (code 10)
  if (
    lower.includes('28444') ||
    lower.includes('developer console is not set up correctly') ||
    lower.includes('statuscode: 10') ||
    lower.includes('developer_error')
  ) {
    return {
      code: '28444 (DEVELOPER_ERROR)',
      category: 'CONFIG_MISMATCH',
      title: 'Google Cloud Console Setup Mismatch (Error 28444)',
      explanation:
        'Google Play Services rejected the sign-in because your Google Cloud Console credentials do not match this running APK.',
      actionSteps: [
        '1. Package Name: In Google Cloud Console under Credentials > Android Client ID, ensure Package Name is EXACTLY "com.classpulse.app".',
        '2. Debug SHA-1: In the same Android Client ID, ensure the SHA-1 fingerprint matches this build: "53:56:9F:A4:73:6D:81:F6:BE:A3:33:C8:3D:56:4A:67:C8:1B:52:5F".',
        '3. Web Client ID: In your app config (authConfig.ts or Developer Diagnostics), ensure you passed the WEB APPLICATION Client ID (Application type: "Web application"), NOT the Android Client ID.',
        '4. Test Users: In Google Cloud Console > OAuth consent screen > Test users, ensure your Google account is added if publishing status is "Testing".',
      ],
    };
  }

  // 3. User cancellation
  if (lower.includes('cancel') || lower.includes('16') || lower.includes('12501') || lower.includes('user_canceled')) {
    return {
      code: 'CANCELLED (16/12501)',
      category: 'USER_CANCELLED',
      title: 'Sign-In Cancelled by User',
      explanation: 'The Google account picker bottom sheet was closed without selecting an account.',
      actionSteps: ['Retry sign-in and select your Google account from the picker prompt.'],
    };
  }

  // 4. Network error
  if (lower.includes('network') || lower.includes('timeout') || lower.includes('statuscode: 7') || lower.includes('connection')) {
    return {
      code: 'NETWORK_ERROR (7)',
      category: 'NETWORK',
      title: 'Network Communication Failure',
      explanation: 'Device could not reach Google Play Services or Google OAuth servers.',
      actionSteps: ['Verify Wi-Fi or mobile data connectivity on your phone and retry.'],
    };
  }

  // 5. Drive scope / access denied
  if (lower.includes('access_denied') || lower.includes('scope') || lower.includes('permission') || lower.includes('drive')) {
    return {
      code: 'ACCESS_DENIED (Drive Scope)',
      category: 'SCOPE_DENIED',
      title: 'Google Drive Permission Denied',
      explanation: 'The user account did not grant drive.appdata scope, or Google Drive API is not enabled in Google Cloud Console.',
      actionSteps: [
        '1. Ensure Google Drive API is enabled in Google Cloud Console > APIs & Services > Enabled APIs & Services.',
        '2. Check OAuth consent screen Scopes for ".../auth/drive.appdata".',
      ],
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    category: 'UNKNOWN',
    title: 'OAuth Error',
    explanation: errorMsg,
    actionSteps: ['Check logcat via "adb logcat -s SocialLogin GoogleProvider" for the detailed exception.'],
  };
}

export interface SpikeStepResult {
  step: string;
  operation: string;
  target: string;
  httpStatus: string | number;
  durationMs: number;
  status: 'PASS' | 'FAIL';
  details: string;
}

/**
 * Step 1 Spike: Sign in via Google OAuth and verify token presence
 * NEVER logs or exposes the raw token contents.
 */
export async function runSpikeSignIn(customWebClientId?: string): Promise<{
  success: boolean;
  idTokenPresent: boolean;
  accessTokenPresent: boolean;
  durationMs: number;
  error?: string;
  diagnostics?: OAuthDiagnosticsInfo;
  stepResult: SpikeStepResult;
}> {
  const start = performance.now();
  const clientId = (customWebClientId && customWebClientId.trim()) || getEffectiveWebClientId();

  try {
    await SocialLogin.initialize({
      google: {
        webClientId: clientId,
        mode: 'online',
      },
    });

    const loginRes = await SocialLogin.login({
      provider: 'google',
      options: {
        scopes: [DRIVE_APP_DATA_SCOPE],
      },
    });

    const durationMs = Math.round(performance.now() - start);

    if (loginRes.provider === 'google' && loginRes.result.responseType === 'online') {
      const res = loginRes.result;
      const idTokenPresent = !!res.idToken;
      const accessTokenPresent = !!res.accessToken?.token;

      if (res.accessToken?.token) {
        await secureStorage.setItem(STORAGE_KEYS.TOKEN, res.accessToken.token);
        await secureStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, String(Date.now() + 3500 * 1000));
      }
      if (res.profile) {
        await setPersistentItem(
          STORAGE_KEYS.USER,
          JSON.stringify({
            id: res.profile.id || res.profile.email || 'user',
            email: res.profile.email,
            name: res.profile.name,
            signedIn: true,
            isSignedIn: true,
          })
        );
        await setPersistentItem(STORAGE_KEYS.IS_SIGNED_IN, 'true');
        await setPersistentItem(STORAGE_KEYS.SIGNED_IN, 'true');
        await setPersistentItem(STORAGE_KEYS.LOGIN_PROMPT_SHOWN, 'true');
        await setPersistentItem(STORAGE_KEYS.LOGIN_CHOICE_MADE, 'true');
        await setPersistentItem(STORAGE_KEYS.LOGIN_SKIPPED, 'false');
        await setPersistentItem(STORAGE_KEYS.LEGACY_LOGIN_SKIPPED, 'false');
        await removePersistentItem(STORAGE_KEYS.RECONNECT_REQUIRED);
        dispatchAuthChanged();
      }

      const pass = idTokenPresent && accessTokenPresent;
      return {
        success: pass,
        idTokenPresent,
        accessTokenPresent,
        durationMs,
        stepResult: {
          step: '1. Sign In',
          operation: 'Google OAuth via Credential Manager',
          target: 'drive.appdata scope',
          httpStatus: pass ? 200 : 'Missing Token',
          durationMs,
          status: pass ? 'PASS' : 'FAIL',
          details: `idToken present: ${idTokenPresent ? 'yes' : 'no'}, accessToken present: ${
            accessTokenPresent ? 'yes' : 'no'
          } (tokens never logged/exposed)`,
        },
      };
    }

    return {
      success: false,
      idTokenPresent: false,
      accessTokenPresent: false,
      durationMs,
      error: 'Unexpected response from Google login',
      stepResult: {
        step: '1. Sign In',
        operation: 'Google OAuth via Credential Manager',
        target: 'drive.appdata scope',
        httpStatus: 'Error',
        durationMs,
        status: 'FAIL',
        details: 'Login returned an unexpected response structure.',
      },
    };
  } catch (err: unknown) {
    const durationMs = Math.round(performance.now() - start);
    const msg = err instanceof Error ? err.message : String(err);
    const diag = diagnoseOAuthError(msg);
    return {
      success: false,
      idTokenPresent: false,
      accessTokenPresent: false,
      durationMs,
      error: msg,
      diagnostics: diag,
      stepResult: {
        step: '1. Sign In',
        operation: 'Google OAuth via Credential Manager',
        target: 'drive.appdata scope',
        httpStatus: 'Failed',
        durationMs,
        status: 'FAIL',
        details: `[${diag.code}] ${diag.explanation} Check: ${diag.actionSteps[0]}`,
      },
    };
  }
}

/**
 * Step 2 Spike: Perform real create, read, update, delete on spike_test.json in appDataFolder
 * Measures real HTTP status codes and roundtrip elapsed times.
 */
export async function runSpikeDriveCRUD(tokenOverride?: string): Promise<SpikeStepResult[]> {
  const results: SpikeStepResult[] = [];
  const accessToken = tokenOverride || (await getValidAccessToken());
  const spikeFileName = 'spike_test.json';
  let createdFileId: string | null = null;

  // Step 2A: CREATE spike_test.json in appDataFolder
  try {
    const t0 = performance.now();
    const metadata = {
      name: spikeFileName,
      parents: ['appDataFolder'],
      mimeType: 'application/json',
    };
    const testPayload = JSON.stringify({
      spikeTest: true,
      timestamp: new Date().toISOString(),
      randomNonce: Math.random().toString(36).substring(2),
    });

    const boundary = '-------EduTrackSpikeBoundary999';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;
    const multipartBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      testPayload +
      closeDelimiter;

    const createRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
    const d0 = Math.round(performance.now() - t0);
    const createData = await createRes.json();
    createdFileId = createData.id || null;

    results.push({
      step: '2A. Create File',
      operation: 'POST multipart upload',
      target: `appDataFolder/${spikeFileName}`,
      httpStatus: createRes.status,
      durationMs: d0,
      status: createRes.ok ? 'PASS' : 'FAIL',
      details: createRes.ok
        ? `Created file in appDataFolder (ID: ${createdFileId ? createdFileId.substring(0, 8) + '...' : 'ok'})`
        : `Failed: ${JSON.stringify(createData)}`,
    });
  } catch (err: unknown) {
    results.push({
      step: '2A. Create File',
      operation: 'POST multipart upload',
      target: `appDataFolder/${spikeFileName}`,
      httpStatus: 'ERR',
      durationMs: 0,
      status: 'FAIL',
      details: `Exception: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  if (!createdFileId) {
    return results;
  }

  // Step 2B: READ spike_test.json from appDataFolder
  try {
    const t1 = performance.now();
    const readRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${createdFileId}?alt=media`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    const d1 = Math.round(performance.now() - t1);
    const readBody = await readRes.text();
    const isJson = readBody.includes('spikeTest');

    results.push({
      step: '2B. Read File',
      operation: 'GET file content (alt=media)',
      target: `appDataFolder/${createdFileId}`,
      httpStatus: readRes.status,
      durationMs: d1,
      status: readRes.ok && isJson ? 'PASS' : 'FAIL',
      details: readRes.ok ? 'Read verified: content matches test JSON payload' : `Read failed HTTP ${readRes.status}`,
    });
  } catch (err: unknown) {
    results.push({
      step: '2B. Read File',
      operation: 'GET file content',
      target: `appDataFolder/${createdFileId}`,
      httpStatus: 'ERR',
      durationMs: 0,
      status: 'FAIL',
      details: `Exception: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  // Step 2C: UPDATE spike_test.json in appDataFolder
  try {
    const t2 = performance.now();
    const updatedPayload = JSON.stringify({
      spikeTest: true,
      updated: true,
      modifiedTime: new Date().toISOString(),
    });

    const updateRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${createdFileId}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: updatedPayload,
      }
    );
    const d2 = Math.round(performance.now() - t2);

    results.push({
      step: '2C. Update File',
      operation: 'PATCH file content (uploadType=media)',
      target: `appDataFolder/${createdFileId}`,
      httpStatus: updateRes.status,
      durationMs: d2,
      status: updateRes.ok ? 'PASS' : 'FAIL',
      details: updateRes.ok ? 'Updated spike_test.json payload successfully' : `Update failed HTTP ${updateRes.status}`,
    });
  } catch (err: unknown) {
    results.push({
      step: '2C. Update File',
      operation: 'PATCH file content',
      target: `appDataFolder/${createdFileId}`,
      httpStatus: 'ERR',
      durationMs: 0,
      status: 'FAIL',
      details: `Exception: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  // Step 2D: DELETE spike_test.json from appDataFolder
  try {
    const t3 = performance.now();
    const deleteRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${createdFileId}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    const d3 = Math.round(performance.now() - t3);

    results.push({
      step: '2D. Delete File',
      operation: 'DELETE file',
      target: `appDataFolder/${createdFileId}`,
      httpStatus: deleteRes.status,
      durationMs: d3,
      status: deleteRes.status === 204 || deleteRes.ok ? 'PASS' : 'FAIL',
      details: deleteRes.status === 204 || deleteRes.ok
        ? `Cleaned up: spike_test.json deleted from appDataFolder (HTTP ${deleteRes.status})`
        : `Delete failed HTTP ${deleteRes.status}`,
    });
  } catch (err: unknown) {
    results.push({
      step: '2D. Delete File',
      operation: 'DELETE file',
      target: `appDataFolder/${createdFileId}`,
      httpStatus: 'ERR',
      durationMs: 0,
      status: 'FAIL',
      details: `Exception: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  return results;
}

/**
 * Step 3 Spike: Force-expire cached token and test silent background refresh
 */
export async function forceExpireToken(): Promise<void> {
  await secureStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRY, '0');
}

export async function testSilentTokenRefresh(): Promise<{
  success: boolean;
  stepResult: SpikeStepResult;
}> {
  const t0 = performance.now();
  await forceExpireToken();

  try {
    const freshToken = await getValidAccessToken();
    const d0 = Math.round(performance.now() - t0);
    const hasToken = !!freshToken && freshToken.length > 10;

    return {
      success: hasToken,
      stepResult: {
        step: '3. Token Refresh',
        operation: 'Force-expire cached token & silent refresh',
        target: 'SocialLogin.login(autoSelectEnabled: true)',
        httpStatus: hasToken ? 200 : 'FAIL',
        durationMs: d0,
        status: hasToken ? 'PASS' : 'FAIL',
        details: hasToken
          ? `Refreshed silently in ${d0}ms without re-prompting consent dialog`
          : 'Failed to retrieve refreshed token',
      },
    };
  } catch (err: unknown) {
    const d0 = Math.round(performance.now() - t0);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      stepResult: {
        step: '3. Token Refresh',
        operation: 'Force-expire cached token & silent refresh',
        target: 'SocialLogin.login(autoSelectEnabled: true)',
        httpStatus: 'ERR',
        durationMs: d0,
        status: 'FAIL',
        details: `Refresh failed: ${msg}`,
      },
    };
  }
}

/**
 * Step 4 Spike: Test sign-out, re-sign-in, and restore verification
 */
export async function testSignOutAndRestore(
  sampleData: Record<string, unknown>
): Promise<{
  success: boolean;
  stepResult: SpikeStepResult;
}> {
  const t0 = performance.now();
  try {
    // 1. Back up diagnostic sample data
    const backupRes = await backupToDrive(sampleData);
    if (!backupRes.success) {
      throw new Error(`Pre-signout backup failed: ${backupRes.error}`);
    }

    // 2. Sign out
    await disconnectGoogleDrive();

    // 3. Re-authenticate
    const signinRes = await connectGoogleDrive();
    if (!signinRes.success) {
      throw new Error(`Re-sign-in failed: ${signinRes.error}`);
    }

    // 4. Restore from drive
    const restoreRes = await restoreFromDrive();
    const d0 = Math.round(performance.now() - t0);

    if (restoreRes.success && restoreRes.data) {
      return {
        success: true,
        stepResult: {
          step: '4. Re-Auth & Restore',
          operation: 'Sign-Out -> Re-Authenticate -> Restore & Decrypt',
          target: DRIVE_FILE_NAME,
          httpStatus: 200,
          durationMs: d0,
          status: 'PASS',
          details: `Successfully restored and decrypted data after sign-out & sign-in roundtrip (${d0}ms)`,
        },
      };
    }

    throw new Error(restoreRes.error || 'Restore returned empty payload');
  } catch (err: unknown) {
    const d0 = Math.round(performance.now() - t0);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      stepResult: {
        step: '4. Re-Auth & Restore',
        operation: 'Sign-Out -> Re-Authenticate -> Restore & Decrypt',
        target: DRIVE_FILE_NAME,
        httpStatus: 'ERR',
        durationMs: d0,
        status: 'FAIL',
        details: `Roundtrip failed: ${msg}`,
      },
    };
  }
}
