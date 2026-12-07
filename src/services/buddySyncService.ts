import { getActivePair, getCurrentUserId } from './pairingService.ts';
import type { PairData } from './pairingService.ts';

export interface BuddySyncEvent {
  type: 'goal_log_updated' | 'goal_created' | 'pair_updated' | 'heartbeat' | 'quiz_updated';
  userId: string;
  timestamp: number;
  payload?: any;
}

type SyncCallback = (event: BuddySyncEvent) => void;

const SYNC_CHANNEL_NAME = 'edutrack_study_buddy_realtime';
const STORAGE_KEY_BUDDY_HEARTBEAT = 'klas_buddy_last_active_map';

let broadcastChannel: BroadcastChannel | null = null;
const subscribers = new Set<SyncCallback>();

if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
  try {
    broadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    broadcastChannel.onmessage = (event) => {
      if (event.data) {
        notifySubscribers(event.data);
      }
    };
  } catch (err) {
    console.warn('[buddySyncService] BroadcastChannel not supported:', err);
  }

  // Cross-window storage event fallback
  window.addEventListener('storage', (e) => {
    if (e.key === 'klas_goal_logs' || e.key === 'klas_goals' || e.key === 'klas_study_buddy_global_pairs') {
      notifySubscribers({
        type: 'goal_log_updated',
        userId: 'storage_event',
        timestamp: Date.now(),
      });
    }
  });
}

function notifySubscribers(event: BuddySyncEvent) {
  // Update last active time for the actor
  if (event.userId && event.userId !== 'storage_event') {
    recordBuddyActivity(event.userId, event.timestamp);
  }

  subscribers.forEach((cb) => {
    try {
      cb(event);
    } catch (e) {
      console.error('[buddySyncService] Subscriber callback error:', e);
    }
  });
}

/**
 * Record a user's latest activity timestamp
 */
export function recordBuddyActivity(userId: string, timestamp: number = Date.now()): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BUDDY_HEARTBEAT);
    const map = raw ? JSON.parse(raw) : {};
    map[userId] = timestamp;
    localStorage.setItem(STORAGE_KEY_BUDDY_HEARTBEAT, JSON.stringify(map));
  } catch {}
}

/**
 * Get a user's latest activity timestamp
 */
export function getBuddyLastActive(userId: string): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BUDDY_HEARTBEAT);
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map[userId] || null;
  } catch {
    return null;
  }
}

/**
 * Broadcast an event to all open tabs, windows, and listeners
 */
export function broadcastBuddyUpdate(type: BuddySyncEvent['type'], payload?: any): void {
  const currentUid = getCurrentUserId();
  const event: BuddySyncEvent = {
    type,
    userId: currentUid,
    timestamp: Date.now(),
    payload,
  };

  recordBuddyActivity(currentUid, event.timestamp);

  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage(event);
    } catch {}
  }

  // Notify local in-memory subscribers too
  notifySubscribers(event);
}

/**
 * Subscribe to realtime study buddy events
 */
export function subscribeToBuddySync(callback: SyncCallback): () => void {
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

/**
 * Friendly formatter for "Last Active" time:
 * - "Active just now"
 * - "Active 4m ago"
 * - "Active 2h ago"
 * - "Active on Oct 3"
 */
export function formatFriendlyLastActive(timestamp: number | null): string {
  if (!timestamp) {
    return 'Active recently';
  }

  const now = Date.now();
  const diffMs = Math.max(0, now - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);

  if (diffSec < 45) {
    return 'Active just now';
  }
  if (diffMin < 60) {
    return `Active ${diffMin}m ago`;
  }
  if (diffHour < 24) {
    return `Active ${diffHour}h ago`;
  }
  if (diffHour < 48) {
    return 'Active yesterday';
  }

  const dateObj = new Date(timestamp);
  return `Active on ${dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}
