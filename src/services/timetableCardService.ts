import type { BusyBlock, ClassItem, GroupDay, Member } from '../types/index.ts';
import {
  DEFAULT_GROUP_DAYS,
  parseTimeToMinutes,
  sanitizeBusyBlocks,
} from './freeTimeEngine.ts';

export const TIMETABLE_CARD_VERSION = 1;
export const MAX_TIMETABLE_CARD_BYTES = 32 * 1024; // 32 KiB strict limit
export const MAX_DISPLAY_NAME_LENGTH = 40;
export const MAX_LABEL_LENGTH = 48;
export const MAX_BUSY_BLOCKS = 120;

export interface TimetableCardV1 {
  format: 'edutrack-card';
  version: 1;
  id: string;
  displayName: string;
  color: string;
  busyOnly: boolean;
  busy: BusyBlock[];
  updatedAt: string;
}

export interface CardValidationResult {
  ok: true;
  card: TimetableCardV1;
}

export interface CardValidationError {
  ok: false;
  error: string;
}

const DAY_INDEX_TO_GROUP_DAY: Record<number, GroupDay> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

const VALID_DAYS = new Set<string>(DEFAULT_GROUP_DAYS);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function getOrCreateLocalMemberId(storage?: Storage): string {
  const KEY = 'edutrack_groups_member_id';
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    const existing = store?.getItem(KEY);
    if (existing && existing.trim().length >= 4) return existing.trim();
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `mem_${crypto.randomUUID().slice(0, 12)}`
        : `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    store?.setItem(KEY, generated);
    return generated;
  } catch {
    return `mem_${Date.now().toString(36)}`;
  }
}

export function classesToBusyBlocks(
  classes: ClassItem[],
  includeLabels = false
): BusyBlock[] {
  const raw: BusyBlock[] = [];
  for (const cls of classes || []) {
    if (cls.deletedAt) continue;
    const day = DAY_INDEX_TO_GROUP_DAY[cls.dayOfWeek];
    if (!day) continue;
    const s = parseTimeToMinutes(cls.startTime);
    const e = parseTimeToMinutes(cls.endTime);
    if (s === null || e === null || e <= s) continue;

    const block: BusyBlock = {
      day,
      start: `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`,
      end: `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`,
    };
    if (includeLabels) {
      const label = [cls.code, cls.title].filter(Boolean).join(' ').trim();
      if (label) block.label = label.slice(0, MAX_LABEL_LENGTH);
    }
    raw.push(block);
  }
  return sanitizeBusyBlocks(raw, includeLabels);
}

/**
 * Builds a clean, privacy-safe timetable card containing ONLY timetable schedule slots.
 * Never includes attendance, marks, files, email, or tasks.
 */
export function buildTimetableCard(params: {
  id: string;
  displayName: string;
  color?: string;
  classes: ClassItem[];
  includeClassNames?: boolean; // default false (busy/free only)
  updatedAt?: string;
}): TimetableCardV1 {
  const includeLabels = Boolean(params.includeClassNames);
  const safeName = (params.displayName || 'Student')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Student';
  const safeColor = HEX_COLOR_RE.test(params.color || '') ? params.color! : '#5B8DEF';
  const safeId = String(params.id || 'member').trim().slice(0, 64) || 'member';

  return {
    format: 'edutrack-card',
    version: TIMETABLE_CARD_VERSION,
    id: safeId,
    displayName: safeName,
    color: safeColor,
    busyOnly: !includeLabels,
    busy: classesToBusyBlocks(params.classes, includeLabels),
    updatedAt: params.updatedAt || new Date().toISOString(),
  };
}

/**
 * Strictly validates an untrusted JSON string or object into a sanitized TimetableCardV1.
 * Rejects oversized files, invalid dates/times, or corrupted structures,
 * and silently strips any unknown fields for safety.
 */
export function parseAndValidateTimetableCard(
  input: string | unknown
): CardValidationResult | CardValidationError {
  let obj: unknown = input;

  if (typeof input === 'string') {
    if (input.length === 0) {
      return { ok: false, error: 'This timetable card file is empty.' };
    }
    if (input.length > MAX_TIMETABLE_CARD_BYTES) {
      return {
        ok: false,
        error: 'This timetable card file is too large (limit is 32 KB).',
      };
    }
    try {
      obj = JSON.parse(input);
    } catch {
      return {
        ok: false,
        error: 'Could not read this timetable card. The file format is invalid.',
      };
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'Invalid timetable card structure.' };
  }

  const raw = obj as Record<string, unknown>;
  if (raw.format !== undefined && raw.format !== 'edutrack-card') {
    return { ok: false, error: 'This file is not an EduTrack timetable card.' };
  }
  if (raw.version !== TIMETABLE_CARD_VERSION) {
    return {
      ok: false,
      error: `Unsupported timetable card version (${String(raw.version ?? 'unknown')}). Please update EduTrack.`,
    };
  }
  if (typeof raw.id !== 'string' || raw.id.trim().length < 2 || raw.id.trim().length > 64) {
    return { ok: false, error: 'Timetable card is missing a valid member ID.' };
  }
  if (typeof raw.displayName !== 'string' || !raw.displayName.trim()) {
    return { ok: false, error: 'Timetable card is missing a member name.' };
  }
  if (!Array.isArray(raw.busy)) {
    return { ok: false, error: 'Timetable card is missing schedule blocks.' };
  }
  if (raw.busy.length > MAX_BUSY_BLOCKS) {
    return { ok: false, error: 'Timetable card has too many schedule entries.' };
  }

  const updatedAtMs = typeof raw.updatedAt === 'string' ? Date.parse(raw.updatedAt) : NaN;
  if (Number.isNaN(updatedAtMs)) {
    return { ok: false, error: 'Timetable card has an invalid timestamp.' };
  }

  const includeLabels = raw.busyOnly === false;
  const cleanBlocks: BusyBlock[] = [];
  for (const item of raw.busy) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'Timetable card contains an unreadable class slot.' };
    }
    const b = item as Record<string, unknown>;
    if (typeof b.day !== 'string' || !VALID_DAYS.has(b.day)) {
      return { ok: false, error: 'Timetable card contains an invalid day of week.' };
    }
    const startMin = typeof b.start === 'string' ? parseTimeToMinutes(b.start) : null;
    const endMin = typeof b.end === 'string' ? parseTimeToMinutes(b.end) : null;
    if (startMin === null || endMin === null || endMin <= startMin) {
      return { ok: false, error: 'Timetable card contains an invalid start or end time.' };
    }
    const entry: BusyBlock = {
      day: b.day as GroupDay,
      start: `${String(Math.floor(startMin / 60)).padStart(2, '0')}:${String(startMin % 60).padStart(2, '0')}`,
      end: `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`,
    };
    if (includeLabels && typeof b.label === 'string' && b.label.trim()) {
      entry.label = b.label.replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_LABEL_LENGTH);
    }
    cleanBlocks.push(entry);
  }

  const safeCard: TimetableCardV1 = {
    format: 'edutrack-card',
    version: 1,
    id: raw.id.trim(),
    displayName: raw.displayName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_DISPLAY_NAME_LENGTH),
    color: typeof raw.color === 'string' && HEX_COLOR_RE.test(raw.color) ? raw.color : '#5B8DEF',
    busyOnly: !includeLabels,
    busy: sanitizeBusyBlocks(cleanBlocks, includeLabels),
    updatedAt: new Date(updatedAtMs).toISOString(),
  };

  return { ok: true, card: safeCard };
}

export function cardToMember(card: TimetableCardV1): Member {
  return {
    id: card.id,
    displayName: card.displayName,
    color: card.color,
    busy: card.busy,
    updatedAt: card.updatedAt,
  };
}

export function encodeCardLink(card: TimetableCardV1): string {
  const json = JSON.stringify(card);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `edutrack://card?v=1&d=${b64url}`;
}

export function parseIncomingCardUrl(url: string): CardValidationResult | CardValidationError {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'edutrack:' || (parsed.host !== 'card' && !parsed.pathname.includes('card'))) {
      return { ok: false, error: 'Unsupported EduTrack link.' };
    }
    const payload = parsed.searchParams.get('d');
    if (!payload) {
      return { ok: false, error: 'This timetable link does not contain card data.' };
    }
    if (payload.length > MAX_TIMETABLE_CARD_BYTES * 2) {
      return { ok: false, error: 'Timetable link is too large.' };
    }
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const jsonText = new TextDecoder().decode(bytes);
    return parseAndValidateTimetableCard(jsonText);
  } catch {
    return { ok: false, error: 'Could not read this timetable link.' };
  }
}

export async function shareTimetableCard(
  card: TimetableCardV1
): Promise<{ shared: boolean; method: 'native' | 'download'; error?: string }> {
  const json = JSON.stringify(card, null, 2);
  const safeSlug = card.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'student';
  const fileName = `${safeSlug}-timetable.edutrack`;

  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ]);
      const writeRes = await Filesystem.writeFile({
        path: fileName,
        data: json,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: `${card.displayName}'s EduTrack Timetable`,
        text: `Open this file or link in EduTrack to add ${card.displayName} to your study group:\n\n${encodeCardLink(card)}`,
        url: writeRes.uri,
        dialogTitle: 'Share my timetable card',
      });
      return { shared: true, method: 'native' };
    }
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('cancel') || msg.includes('dismiss')) {
      return { shared: false, method: 'native' };
    }
  }

  // Web / fallback download + Web Share API
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const file = new File([json], fileName, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${card.displayName}'s EduTrack Timetable`,
          files: [file],
        });
        return { shared: true, method: 'native' };
      }
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { shared: true, method: 'download' };
  } catch (err: any) {
    return {
      shared: false,
      method: 'download',
      error: err?.message || 'Unable to share timetable card right now.',
    };
  }
}
