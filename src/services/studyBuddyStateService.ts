// Persistent Study Buddy State Service
// Manages edutrack_study_buddy_state in localStorage, syncing with existing pairing & goals services

export interface ConnectedBuddy {
  id: string;
  name: string;
  code: string;
  streak: number;
  todayProgress: number;
  totalGoals: number;
  lastActive: string;
  avatarColor: string;
}

export interface SharedGoalItem {
  id: string;
  title: string;
  assignedBy: string; // 'You' | buddy's name
  completedByYou: boolean;
  completedByBuddy: boolean;
  dueDate: string;
}

export interface StudyBuddyState {
  myBuddyCode: string;
  connectedBuddies: ConnectedBuddy[];
  sharedGoals: SharedGoalItem[];
  lastNudgeTime?: number;
}

const STORAGE_KEY_STUDY_BUDDY_STATE = 'edutrack_study_buddy_state';
const UNAMBIGUOUS_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Generate a clean 6-character user buddy code: EDU-XXXX
 */
export function generateUserBuddyCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * UNAMBIGUOUS_CHARS.length);
    code += UNAMBIGUOUS_CHARS[idx];
  }
  return `EDU-${code}`;
}

/**
 * Retrieve persistent Study Buddy state from localStorage.
 * Initializes default myBuddyCode if not present.
 */
export function getStudyBuddyState(): StudyBuddyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STUDY_BUDDY_STATE);
    if (raw) {
      const parsed: StudyBuddyState = JSON.parse(raw);
      if (parsed && parsed.myBuddyCode) {
        if (!Array.isArray(parsed.connectedBuddies)) parsed.connectedBuddies = [];
        if (!Array.isArray(parsed.sharedGoals)) parsed.sharedGoals = [];
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[StudyBuddyStateService] Failed to parse state:', e);
  }

  // Initial state on first launch
  const initialCode = generateUserBuddyCode();
  const initialState: StudyBuddyState = {
    myBuddyCode: initialCode,
    connectedBuddies: [],
    sharedGoals: [],
  };

  saveStudyBuddyState(initialState);
  return initialState;
}

/**
 * Persist Study Buddy state to localStorage and notify listeners.
 */
export function saveStudyBuddyState(state: StudyBuddyState): void {
  try {
    localStorage.setItem(STORAGE_KEY_STUDY_BUDDY_STATE, JSON.stringify(state));
    // Trigger storage event so other components update synchronously
    window.dispatchEvent(new CustomEvent('edutrack_study_buddy_updated', { detail: state }));
  } catch (e) {
    console.error('[StudyBuddyStateService] Failed to save state:', e);
  }
}

/**
 * Get current user's persistent buddy code.
 */
export function getMyBuddyCode(): string {
  const state = getStudyBuddyState();
  return state.myBuddyCode;
}

/**
 * Connect a new study buddy with custom code & name.
 */
export function connectBuddy(code: string, name: string): ConnectedBuddy {
  const state = getStudyBuddyState();
  const cleanCode = code.trim().toUpperCase();
  const cleanName = name.trim() || 'Study Buddy';

  // Check if buddy with this code is already connected
  const existing = state.connectedBuddies.find((b) => b.code === cleanCode);
  if (existing) {
    return existing;
  }

  const avatarColors = [
    'bg-indigo-500',
    'bg-emerald-500',
    'bg-violet-500',
    'bg-rose-500',
    'bg-amber-500',
  ];
  const color = avatarColors[state.connectedBuddies.length % avatarColors.length];

  const newBuddy: ConnectedBuddy = {
    id: `buddy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    code: cleanCode,
    streak: 1,
    todayProgress: 0,
    totalGoals: 2,
    lastActive: 'Just now',
    avatarColor: color,
  };

  const defaultGoals: SharedGoalItem[] = [
    {
      id: `sg-${Date.now()}-1`,
      title: `Review today's lecture notes with ${cleanName}`,
      assignedBy: 'You',
      completedByYou: false,
      completedByBuddy: false,
      dueDate: 'Today',
    },
    {
      id: `sg-${Date.now()}-2`,
      title: 'Complete 30-min focused study block',
      assignedBy: cleanName,
      completedByYou: false,
      completedByBuddy: false,
      dueDate: 'Today',
    },
  ];

  state.connectedBuddies = [newBuddy, ...state.connectedBuddies];
  state.sharedGoals = [...defaultGoals, ...state.sharedGoals];

  saveStudyBuddyState(state);
  syncToPairingService(newBuddy);

  return newBuddy;
}

/**
 * Instant 1-click Demo Buddy (Rohan - CSE1012).
 * Allows the student to immediately experience full Study Buddy features!
 */
export function connectDemoBuddy(): ConnectedBuddy {
  const state = getStudyBuddyState();
  const existingRohan = state.connectedBuddies.find((b) => b.name.includes('Rohan'));
  if (existingRohan) {
    return existingRohan;
  }

  const rohan: ConnectedBuddy = {
    id: 'buddy-rohan-cse1012',
    name: 'Rohan Sharma',
    code: 'EDU-781A',
    streak: 4,
    todayProgress: 2,
    totalGoals: 3,
    lastActive: '10m ago',
    avatarColor: 'bg-indigo-500',
  };

  const rohanGoals: SharedGoalItem[] = [
    {
      id: 'sg-rohan-1',
      title: 'Finish CSE1012 Module 3 PYQs',
      assignedBy: 'You',
      completedByYou: true,
      completedByBuddy: true,
      dueDate: 'Today',
    },
    {
      id: 'sg-rohan-2',
      title: 'Review MAT1001 Calculus formulas',
      assignedBy: 'Rohan Sharma',
      completedByYou: true,
      completedByBuddy: false,
      dueDate: 'Today',
    },
    {
      id: 'sg-rohan-3',
      title: 'Solve 5 Data Structures questions',
      assignedBy: 'You',
      completedByYou: false,
      completedByBuddy: false,
      dueDate: 'Today',
    },
  ];

  state.connectedBuddies = [rohan, ...state.connectedBuddies.filter((b) => b.id !== rohan.id)];
  // Filter out any existing rohan goals before prepending
  const otherGoals = state.sharedGoals.filter((g) => !g.id.startsWith('sg-rohan'));
  state.sharedGoals = [...rohanGoals, ...otherGoals];

  saveStudyBuddyState(state);
  syncToPairingService(rohan);

  return rohan;
}

/**
 * Toggle a shared goal for either "you" or "buddy".
 * Checks whether both users completed all goals for today, incrementing streak celebratory.
 */
export function toggleSharedGoal(
  goalId: string,
  forWhom: 'you' | 'buddy'
): { state: StudyBuddyState; bothCompleted: boolean; streakIncremented: boolean } {
  const state = getStudyBuddyState();
  const goal = state.sharedGoals.find((g) => g.id === goalId);
  if (!goal) return { state, bothCompleted: false, streakIncremented: false };

  if (forWhom === 'you') {
    goal.completedByYou = !goal.completedByYou;
  } else {
    goal.completedByBuddy = !goal.completedByBuddy;
  }

  // Update primary connected buddy progress
  const buddy = state.connectedBuddies[0];
  let streakIncremented = false;

  if (buddy) {
    const todayGoals = state.sharedGoals;
    const buddyCompletedCount = todayGoals.filter((g) => g.completedByBuddy).length;
    buddy.todayProgress = buddyCompletedCount;
    buddy.totalGoals = Math.max(todayGoals.length, 1);

    const allYouDone = todayGoals.every((g) => g.completedByYou);
    const allBuddyDone = todayGoals.every((g) => g.completedByBuddy);

    if (allYouDone && allBuddyDone && todayGoals.length > 0) {
      buddy.streak += 1;
      streakIncremented = true;
    }
  }

  saveStudyBuddyState(state);
  return {
    state,
    bothCompleted: goal.completedByYou && goal.completedByBuddy,
    streakIncremented,
  };
}

/**
 * Add a new shared goal to the active buddy.
 */
export function addSharedGoal(
  title: string,
  assignedBy = 'You',
  dueDate = 'Today'
): StudyBuddyState {
  const state = getStudyBuddyState();
  const trimmed = title.trim();
  if (!trimmed) return state;

  const newGoal: SharedGoalItem = {
    id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: trimmed,
    assignedBy,
    completedByYou: false,
    completedByBuddy: false,
    dueDate,
  };

  state.sharedGoals = [newGoal, ...state.sharedGoals];
  if (state.connectedBuddies[0]) {
    state.connectedBuddies[0].totalGoals = state.sharedGoals.length;
  }

  saveStudyBuddyState(state);
  return state;
}

/**
 * Unlink/remove a study buddy.
 */
export function unlinkBuddy(buddyId: string): StudyBuddyState {
  const state = getStudyBuddyState();
  state.connectedBuddies = state.connectedBuddies.filter((b) => b.id !== buddyId);
  if (state.connectedBuddies.length === 0) {
    state.sharedGoals = [];
  }
  saveStudyBuddyState(state);

  try {
    localStorage.removeItem('klas_study_buddy_pair');
  } catch {}

  return state;
}

/**
 * Nudge a buddy. Returns true if sent.
 */
export function nudgeBuddy(buddyName: string): boolean {
  const state = getStudyBuddyState();
  state.lastNudgeTime = Date.now();
  saveStudyBuddyState(state);
  return true;
}

/**
 * Helper to sync with legacy pairingService format so HomeStudyBuddyCard and StudyBuddyView
 * reflect the active buddy and streak seamlessly.
 */
function syncToPairingService(buddy: ConnectedBuddy): void {
  try {
    const currentUid = localStorage.getItem('klas_mock_user_id') || 'user_local_student';
    const currentName = (() => {
      try {
        const s = localStorage.getItem('klas_settings');
        if (s) {
          const parsed = JSON.parse(s);
          if (parsed.userName) return parsed.userName;
        }
      } catch {}
      return 'You';
    })();

    const pairData = {
      id: `pair_${buddy.id}`,
      user_a: currentUid,
      user_b: `uid_${buddy.id}`,
      user_a_name: currentName,
      user_b_name: buddy.name,
      invite_code: buddy.code,
      status: 'active',
      code_expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      created_at: new Date().toISOString(),
    };

    localStorage.setItem('klas_study_buddy_pair', JSON.stringify(pairData));

    // Also update global catalog
    const catalogRaw = localStorage.getItem('klas_study_buddy_global_pairs');
    const catalog: any[] = catalogRaw ? JSON.parse(catalogRaw) : [];
    const idx = catalog.findIndex((p) => p.id === pairData.id);
    if (idx >= 0) catalog[idx] = pairData;
    else catalog.push(pairData);
    localStorage.setItem('klas_study_buddy_global_pairs', JSON.stringify(catalog));
  } catch (err) {
    console.warn('[StudyBuddyStateService] Sync to pairing service error:', err);
  }
}
