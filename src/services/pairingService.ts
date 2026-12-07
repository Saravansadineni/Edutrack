export interface PairData {
  id: string;
  user_a: string;
  user_b?: string | null;
  user_a_name: string;
  user_b_name?: string | null;
  invite_code: string;
  status: 'pending' | 'active' | 'ended';
  code_expires_at: string; // ISO string
  created_at: string;
  ended_at?: string | null;
}

interface AttemptRecord {
  code: string;
  timestamp: number;
}

const STORAGE_KEY_CURRENT_PAIR = 'klas_study_buddy_pair';
const STORAGE_KEY_SHARED_PAIRS_CATALOG = 'klas_study_buddy_global_pairs';
const STORAGE_KEY_FAILED_ATTEMPTS = 'klas_failed_invite_attempts';
const STORAGE_KEY_CURRENT_USER_ID = 'klas_mock_user_id';
const STORAGE_KEY_CURRENT_USER_NAME = 'klas_mock_user_name';

/**
 * Characters excluding ambiguous glyphs (0, O, 1, I, L)
 */
const UNAMBIGUOUS_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Generates an unambiguous 6-character code
 */
export function generateUnambiguousCode(): string {
  let result = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * UNAMBIGUOUS_CHARS.length);
    result += UNAMBIGUOUS_CHARS[idx];
  }
  return result;
}

/**
 * Get or initialize current user ID and Name for client session
 */
export function getCurrentUserId(): string {
  let uid = localStorage.getItem(STORAGE_KEY_CURRENT_USER_ID);
  if (!uid) {
    uid = 'user_' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(STORAGE_KEY_CURRENT_USER_ID, uid);
  }
  return uid;
}

export function getCurrentUserName(): string {
  let name = localStorage.getItem(STORAGE_KEY_CURRENT_USER_NAME);
  if (!name) {
    // Check if userName exists in settings
    try {
      const s = localStorage.getItem('klas_settings');
      if (s) {
        const parsed = JSON.parse(s);
        if (parsed.userName) {
          name = parsed.userName;
        }
      }
    } catch {}
  }
  return name || 'Alex';
}

export function setCurrentUser(id: string, name: string): void {
  localStorage.setItem(STORAGE_KEY_CURRENT_USER_ID, id);
  localStorage.setItem(STORAGE_KEY_CURRENT_USER_NAME, name);
}

/**
 * Load global pairs catalog from localStorage (simulates backend pairs table)
 */
function getGlobalPairsCatalog(): PairData[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SHARED_PAIRS_CATALOG);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveGlobalPairsCatalog(pairs: PairData[]): void {
  localStorage.setItem(STORAGE_KEY_SHARED_PAIRS_CATALOG, JSON.stringify(pairs));
}

/**
 * Helper to get failed attempts for rate limiting in the last 1 hour
 */
function getRecentFailedAttempts(): AttemptRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FAILED_ATTEMPTS);
    const records: AttemptRecord[] = raw ? JSON.parse(raw) : [];
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    return records.filter((r) => r.timestamp > oneHourAgo);
  } catch {
    return [];
  }
}

function recordFailedAttempt(code: string): void {
  const recent = getRecentFailedAttempts();
  recent.push({ code, timestamp: Date.now() });
  localStorage.setItem(STORAGE_KEY_FAILED_ATTEMPTS, JSON.stringify(recent));
}

/**
 * Get the current user's active or pending pair
 */
export async function getActivePair(): Promise<PairData | null> {
  const currentUid = getCurrentUserId();
  const catalog = getGlobalPairsCatalog();

  const pair = catalog.find(
    (p) =>
      (p.user_a === currentUid || p.user_b === currentUid) &&
      (p.status === 'pending' || p.status === 'active')
  );

  return pair || null;
}

/**
 * User A creates an invite code
 */
export async function createStudyBuddyInvite(): Promise<{
  pair_id: string;
  invite_code: string;
  expires_at: string;
}> {
  const currentUid = getCurrentUserId();
  const currentName = getCurrentUserName();

  // Rule: each user can only have ONE active or pending pair
  const active = await getActivePair();
  if (active) {
    throw new Error('You already have a buddy or pending invite');
  }

  const catalog = getGlobalPairsCatalog();
  const code = generateUnambiguousCode();
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const newPair: PairData = {
    id: 'pair_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    user_a: currentUid,
    user_b: null,
    user_a_name: currentName,
    invite_code: code,
    status: 'pending',
    code_expires_at: expiresAt,
    created_at: new Date().toISOString(),
  };

  catalog.push(newPair);
  saveGlobalPairsCatalog(catalog);
  localStorage.setItem(STORAGE_KEY_CURRENT_PAIR, JSON.stringify(newPair));

  return {
    pair_id: newPair.id,
    invite_code: code,
    expires_at: expiresAt,
  };
}

/**
 * User A cancels a pending invite
 */
export async function cancelStudyBuddyInvite(pairId: string): Promise<void> {
  const catalog = getGlobalPairsCatalog();
  const currentUid = getCurrentUserId();

  const pairIndex = catalog.findIndex(
    (p) => p.id === pairId && p.user_a === currentUid && p.status === 'pending'
  );

  if (pairIndex === -1) {
    throw new Error('Pending invite not found');
  }

  catalog[pairIndex].status = 'ended';
  catalog[pairIndex].ended_at = new Date().toISOString();
  saveGlobalPairsCatalog(catalog);
  localStorage.removeItem(STORAGE_KEY_CURRENT_PAIR);
}

/**
 * User B enters and accepts an invite code (Atomic Validation)
 */
export async function acceptStudyBuddyInvite(inviteCode: string): Promise<{
  success: boolean;
  pair_id: string;
  buddy_name: string;
}> {
  const currentUid = getCurrentUserId();
  const currentName = getCurrentUserName();
  const cleanCode = inviteCode.trim().toUpperCase();

  // 1. Rate-limit check: max 5 wrong tries in the last hour
  const recentFails = getRecentFailedAttempts();
  if (recentFails.length >= 5) {
    throw new Error('Too many attempts. Please try again in an hour.');
  }

  const catalog = getGlobalPairsCatalog();
  const pair = catalog.find((p) => p.invite_code === cleanCode);

  // 2. Code not found
  if (!pair) {
    recordFailedAttempt(cleanCode);
    throw new Error('Code not found');
  }

  // 3. Own code check
  if (pair.user_a === currentUid) {
    recordFailedAttempt(cleanCode);
    throw new Error("You can't use your own code");
  }

  // 3b. Block check (Rule 6: Block prevents re-pairing with that user)
  if (isUserBlocked(pair.user_a, currentUid)) {
    recordFailedAttempt(cleanCode);
    throw new Error('Unable to pair with this user.');
  }

  // 4. Already paired check (with a different pair)
  const currentActive = await getActivePair();
  if (currentActive && currentActive.id !== pair.id) {
    throw new Error('You already have a buddy');
  }

  // 5. Code expired check (48h)
  const isExpired = new Date(pair.code_expires_at).getTime() <= Date.now();
  if (isExpired) {
    recordFailedAttempt(cleanCode);
    throw new Error('Code expired');
  }

  // 6. Reused / already paired code check
  if (pair.status !== 'pending') {
    recordFailedAttempt(cleanCode);
    throw new Error('Code already used');
  }

  // ATOMIC PAIRING:
  pair.user_b = currentUid;
  pair.user_b_name = currentName;
  pair.status = 'active';

  saveGlobalPairsCatalog(catalog);
  localStorage.setItem(STORAGE_KEY_CURRENT_PAIR, JSON.stringify(pair));

  // Reset failed attempts upon successful pairing
  localStorage.removeItem(STORAGE_KEY_FAILED_ATTEMPTS);

  return {
    success: true,
    pair_id: pair.id,
    buddy_name: pair.user_a_name || 'Study Buddy',
  };
}

/**
 * Unlink active buddy pair
 * 
 * Rules:
 * 1. Either user can unlink at any time without the other's approval.
 * 2. Pair status becomes "ended".
 * 3. The buddy's data stops being visible to both sides immediately.
 * 4. Shared goals become personal goals for their respective owner.
 * 5. Shared streak is archived for that pair.
 * 6. Each person keeps their own personal history (goal_logs).
 * 7. The other user receives a neutral notification: "Your study buddy link has ended."
 * 8. Either user can invite a new buddy immediately after unlinking.
 */
export async function unlinkStudyBuddyPair(pairId: string, options?: { blockBuddy?: boolean; reason?: string }): Promise<void> {
  const catalog = getGlobalPairsCatalog();
  const currentUid = getCurrentUserId();

  const pair = catalog.find(
    (p) =>
      p.id === pairId &&
      (p.user_a === currentUid || p.user_b === currentUid) &&
      p.status === 'active'
  );

  if (!pair) {
    throw new Error('Active pair not found');
  }

  const otherUid = pair.user_a === currentUid ? pair.user_b : pair.user_a;

  // 1. Mark pair as ended
  pair.status = 'ended';
  pair.ended_at = new Date().toISOString();
  saveGlobalPairsCatalog(catalog);
  localStorage.removeItem(STORAGE_KEY_CURRENT_PAIR);

  // 2. Convert all shared goals in this pair into personal goals for their respective owner
  try {
    const { convertSharedGoalsToPersonal } = await import('./goalService.ts');
    await convertSharedGoalsToPersonal(pairId);
  } catch {}

  // 3. Optional: Block buddy if requested (Rule 6)
  if (options?.blockBuddy && otherUid) {
    blockBuddy(otherUid, options.reason);
  }

  // 4. Send neutral notification to the other user: "Your study buddy link has ended." (Rule 4)
  if (otherUid) {
    try {
      const { sendBuddyPushNotification } = await import('./buddyNotificationService.ts');
      sendBuddyPushNotification(
        'manual_nudge',
        otherUid,
        pairId,
        'Study Buddy Update',
        'Your study buddy link has ended.',
        { forcedDate: new Date('2026-10-04T12:00:00') }
      ).catch(() => {});
    } catch {}
  }

  // 5. Broadcast to other open tabs / sessions that pair ended immediately
  try {
    const { broadcastBuddyUpdate } = await import('./buddySyncService.ts');
    broadcastBuddyUpdate('pair_updated', { pairId, status: 'ended' });
  } catch {}
}

// ─────────────────────────────────────────────────────────────────────────────
// PRIVACY SETTINGS & BLOCKING RE-PAIRING (STEP 8)
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY_PRIVACY_SETTINGS = 'klas_buddy_privacy_settings';
const STORAGE_KEY_BLOCKED_BUDDIES = 'klas_blocked_buddies_list';

export const DEFAULT_BUDDY_PRIVACY_SETTINGS: import('../types/index.ts').BuddyPrivacySettings = {
  shareGoalCompletionAndStreak: true, // on by default
  shareStudyMinutes: false,            // off by default
  // Never shared: marks, attendance, files, notes, AI chats
};

export function getBuddyPrivacySettings(userId?: string): import('../types/index.ts').BuddyPrivacySettings {
  try {
    const key = userId ? `${STORAGE_KEY_PRIVACY_SETTINGS}_${userId}` : STORAGE_KEY_PRIVACY_SETTINGS;
    const raw = localStorage.getItem(key);
    if (raw) return { ...DEFAULT_BUDDY_PRIVACY_SETTINGS, ...JSON.parse(raw) };
    if (userId) {
      // Fallback to default key if user is current user
      const currentUid = getCurrentUserId();
      if (userId === currentUid) {
        const fallbackRaw = localStorage.getItem(STORAGE_KEY_PRIVACY_SETTINGS);
        if (fallbackRaw) return { ...DEFAULT_BUDDY_PRIVACY_SETTINGS, ...JSON.parse(fallbackRaw) };
      }
    }
  } catch {}
  return { ...DEFAULT_BUDDY_PRIVACY_SETTINGS };
}

export function saveBuddyPrivacySettings(
  settings: import('../types/index.ts').BuddyPrivacySettings,
  userId?: string
): void {
  try {
    const key = userId ? `${STORAGE_KEY_PRIVACY_SETTINGS}_${userId}` : STORAGE_KEY_PRIVACY_SETTINGS;
    localStorage.setItem(key, JSON.stringify(settings));
    // Also save to generic key if saving current user's settings
    const currentUid = getCurrentUserId();
    if (!userId || userId === currentUid) {
      localStorage.setItem(STORAGE_KEY_PRIVACY_SETTINGS, JSON.stringify(settings));
    }
  } catch {}
}

export function getBlockedBuddies(): import('../types/index.ts').BlockedBuddy[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BLOCKED_BUDDIES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function blockBuddy(userIdToBlock: string, reason?: string): void {
  const currentUid = getCurrentUserId();
  const list = getBlockedBuddies();
  if (!list.some((b) => b.blocked_user_id === userIdToBlock && b.blocked_by === currentUid)) {
    list.push({
      blocked_user_id: userIdToBlock,
      blocked_by: currentUid,
      blocked_at: new Date().toISOString(),
      reason,
    });
    localStorage.setItem(STORAGE_KEY_BLOCKED_BUDDIES, JSON.stringify(list));
  }
}

export function unblockBuddy(userIdToUnblock: string): void {
  const currentUid = getCurrentUserId();
  const list = getBlockedBuddies().filter(
    (b) => !(b.blocked_user_id === userIdToUnblock && b.blocked_by === currentUid)
  );
  localStorage.setItem(STORAGE_KEY_BLOCKED_BUDDIES, JSON.stringify(list));
}

export function isUserBlocked(userA: string, userB: string): boolean {
  const list = getBlockedBuddies();
  return list.some(
    (b) =>
      (b.blocked_user_id === userA && b.blocked_by === userB) ||
      (b.blocked_user_id === userB && b.blocked_by === userA)
  );
}

/**
 * Share invite code via system share sheet or clipboard
 */
export async function shareInviteCode(code: string): Promise<boolean> {
  const shareText = `Hey! Join me as my Study Buddy on EduTrack with invite code: ${code}\n(Expires in 48 hours)`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: 'EduTrack Study Buddy Invite',
        text: shareText,
      });
      return true;
    } catch (err: any) {
      if (err.name === 'AbortError') return false;
    }
  }

  // Fallback: Copy to clipboard
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(code);
    return true;
  }

  return false;
}
