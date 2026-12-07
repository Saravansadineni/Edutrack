/**
 * EduTrack Secure Storage Service
 * Hardware-backed secure storage using Android KeyStore via SecureStorageBridgePlugin.
 * Used exclusively for sensitive authentication tokens (NEVER stored in localStorage or Preferences).
 * Tokens are never logged.
 */

import { registerPlugin, Capacitor } from '@capacitor/core';

interface SecureStoragePlugin {
  setSecureItem(options: { key: string; value: string }): Promise<{ success: boolean }>;
  getSecureItem(options: { key: string }): Promise<{ value: string | null }>;
  removeSecureItem(options: { key: string }): Promise<{ success: boolean }>;
  clearSecureItems(): Promise<{ success: boolean }>;
}

const SecureStorageBridge = registerPlugin<SecureStoragePlugin>('SecureStorageBridge');

// Fallback in-memory store for browser preview / Node.js test environments
// Note: Tokens are NEVER written to localStorage or Preferences even in fallback
const memoryVault = new Map<string, string>();

export const secureStorage = {
  async setItem(key: string, value: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      try {
        await SecureStorageBridge.setSecureItem({ key, value });
        return;
      } catch (err) {
        console.warn('[EduTrack SecureStorage] Native setItem failed, falling back to in-memory vault');
      }
    }
    memoryVault.set(key, value);
  },

  async getItem(key: string): Promise<string | null> {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await SecureStorageBridge.getSecureItem({ key });
        return res?.value ?? null;
      } catch (err) {
        console.warn('[EduTrack SecureStorage] Native getItem failed, falling back to in-memory vault');
      }
    }
    return memoryVault.get(key) ?? null;
  },

  async removeItem(key: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      try {
        await SecureStorageBridge.removeSecureItem({ key });
        return;
      } catch (err) {
        console.warn('[EduTrack SecureStorage] Native removeItem failed');
      }
    }
    memoryVault.delete(key);
  },

  async clear(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      try {
        await SecureStorageBridge.clearSecureItems();
        return;
      } catch (err) {
        console.warn('[EduTrack SecureStorage] Native clear failed');
      }
    }
    memoryVault.clear();
  },
};
