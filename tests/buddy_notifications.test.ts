import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  isQuietHoursActive,
  isRecipientMutedToday,
  isNotificationTypeEnabled,
  sendBuddyPushNotification,
  DEFAULT_NOTIFICATION_SETTINGS,
  registerDevicePushToken,
} from '../src/services/buddyNotificationService.ts';
import type { BuddyNotificationSettings } from '../src/types/index.ts';

// In-memory mock localStorage
const mockStorage: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, val: string) => {
    mockStorage[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  },
};

describe('Study Buddy Reminders & Push Nudges (Step 7)', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    // @ts-ignore
    globalThis.localStorage = mockLocalStorage;
    localStorage.setItem('klas_mock_user_id', 'user_alice');
    localStorage.setItem('klas_mock_user_name', 'Alice');
  });

  test('1. Quiet hours detection across midnight (default 10 PM to 7 AM)', () => {
    // 11:30 PM (23:30) is inside quiet hours
    const lateNight = new Date('2026-10-04T23:30:00');
    assert.strictEqual(isQuietHoursActive(lateNight, '22:00', '07:00'), true);

    // 04:15 AM is inside quiet hours
    const earlyMorning = new Date('2026-10-04T04:15:00');
    assert.strictEqual(isQuietHoursActive(earlyMorning, '22:00', '07:00'), true);

    // 02:00 PM (14:00) is OUTSIDE quiet hours
    const afternoon = new Date('2026-10-04T14:00:00');
    assert.strictEqual(isQuietHoursActive(afternoon, '22:00', '07:00'), false);
  });

  test('2. Anti-spam: Daily cap limits buddy notifications to max 3 per day', async () => {
    const pairId = 'pair_test_notifs';
    const recipientId = 'user_bob';
    const dayTime = new Date('2026-10-04T12:00:00');

    // 1st notification succeeds
    const res1 = await sendBuddyPushNotification('goal_finished', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
    });
    assert.strictEqual(res1.sent, true);

    // 2nd notification succeeds
    const res2 = await sendBuddyPushNotification('streak_waiting', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
    });
    assert.strictEqual(res2.sent, true);

    // 3rd notification succeeds
    const res3 = await sendBuddyPushNotification('streak_at_risk', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
    });
    assert.strictEqual(res3.sent, true);

    // 4th notification is BLOCKED by daily limit cap
    const res4 = await sendBuddyPushNotification('goal_finished', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
    });
    assert.strictEqual(res4.sent, false);
    assert.ok(res4.reason?.includes('Daily cap reached'));
  });

  test('3. Manual nudge is strictly limited to 1 per buddy per day', async () => {
    const pairId = 'pair_test_nudge';
    const recipientId = 'user_bob';
    const dayTime = new Date('2026-10-04T15:00:00');

    // 1st manual nudge succeeds
    const res1 = await sendBuddyPushNotification('manual_nudge', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
    });
    assert.strictEqual(res1.sent, true);

    // 2nd manual nudge on same day is rejected
    const res2 = await sendBuddyPushNotification('manual_nudge', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
    });
    assert.strictEqual(res2.sent, false);
    assert.ok(res2.reason?.includes('Already nudged buddy today'));
  });

  test('4. Muted types and disabled notification settings are blocked', async () => {
    const pairId = 'pair_mute_test';
    const recipientId = 'user_bob';
    const dayTime = new Date('2026-10-04T14:00:00');

    // Settings with goal_finished toggled OFF
    const customSettings: BuddyNotificationSettings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      notifyGoalFinished: false,
    };

    assert.strictEqual(isNotificationTypeEnabled('goal_finished', customSettings), false);
    assert.strictEqual(isNotificationTypeEnabled('streak_waiting', customSettings), true);

    const res = await sendBuddyPushNotification('goal_finished', recipientId, pairId, undefined, undefined, {
      forcedDate: dayTime,
      recipientSettings: customSettings,
    });
    assert.strictEqual(res.sent, false);
    assert.ok(res.reason?.includes('disabled by recipient'));
  });

  test('5. "Mute buddy for today" suppresses all notifications until tomorrow', async () => {
    const pairId = 'pair_mute_today';
    const recipientId = 'user_bob';
    const todayDate = new Date('2026-10-04T12:00:00');

    const mutedSettings: BuddyNotificationSettings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      mutedUntilDate: '2026-10-04',
    };

    assert.strictEqual(isRecipientMutedToday(mutedSettings, '2026-10-04'), true);
    assert.strictEqual(isRecipientMutedToday(mutedSettings, '2026-10-05'), false); // Tomorrow unmuted

    const res = await sendBuddyPushNotification('manual_nudge', recipientId, pairId, undefined, undefined, {
      forcedDate: todayDate,
      recipientSettings: mutedSettings,
    });
    assert.strictEqual(res.sent, false);
    assert.ok(res.reason?.includes('muted notifications for today'));
  });

  test('6. Quiet hours blocks notifications during sleep window', async () => {
    const pairId = 'pair_quiet_hours';
    const recipientId = 'user_bob';
    const nightTime = new Date('2026-10-04T23:45:00'); // 11:45 PM

    const res = await sendBuddyPushNotification('streak_waiting', recipientId, pairId, undefined, undefined, {
      forcedDate: nightTime,
    });

    assert.strictEqual(res.sent, false);
    assert.ok(res.reason?.includes('Quiet hours active'));
  });

  test('7. Device push token registration handles user token persistence', async () => {
    const reg = await registerDevicePushToken('fcm_test_token_abc123');
    assert.strictEqual(reg.user_id, 'user_alice');
    assert.strictEqual(reg.token, 'fcm_test_token_abc123');
    assert.ok(reg.platform);
  });
});
