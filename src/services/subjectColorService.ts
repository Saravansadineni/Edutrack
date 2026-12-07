/**
 * Subject Colour Service
 *
 * Assigns each course code a persistent, accessible colour from the palette.
 * Used consistently across timetable, tasks, files, attendance, and charts.
 *
 * Storage key: klas_subject_colors — Record<courseCode, colorIndex>
 */

export interface SubjectColor {
  /** Hex value, e.g. "#3B5BFF" */
  hex: string;
  /** Light bg variant for card backgrounds */
  bgLight: string;
  /** CSS class name pair for use in Tailwind arbitrary values */
  label: string;
  /** Text colour for use on light bg variant */
  textHex: string;
}

/** Accessible palette — 12 distinct hues, designed for both light and dark modes */
const COLOR_PALETTE: SubjectColor[] = [
  { hex: '#3B5BFF', bgLight: 'rgba(59,91,255,0.12)', label: 'blue',    textHex: '#3B5BFF' },
  { hex: '#1F9D6B', bgLight: 'rgba(31,157,107,0.12)', label: 'green',   textHex: '#1F9D6B' },
  { hex: '#F5A524', bgLight: 'rgba(245,165,36,0.15)', label: 'amber',   textHex: '#D08C0F' },
  { hex: '#D6385A', bgLight: 'rgba(214,56,90,0.12)',  label: 'red',     textHex: '#D6385A' },
  { hex: '#8B5CF6', bgLight: 'rgba(139,92,246,0.12)', label: 'purple',  textHex: '#8B5CF6' },
  { hex: '#06B6D4', bgLight: 'rgba(6,182,212,0.12)',  label: 'cyan',    textHex: '#0891B2' },
  { hex: '#EC4899', bgLight: 'rgba(236,72,153,0.12)', label: 'pink',    textHex: '#DB2777' },
  { hex: '#F97316', bgLight: 'rgba(249,115,22,0.12)', label: 'orange',  textHex: '#EA6C0A' },
  { hex: '#10B981', bgLight: 'rgba(16,185,129,0.12)', label: 'emerald', textHex: '#059669' },
  { hex: '#6366F1', bgLight: 'rgba(99,102,241,0.12)', label: 'indigo',  textHex: '#4F46E5' },
  { hex: '#14B8A6', bgLight: 'rgba(20,184,166,0.12)', label: 'teal',    textHex: '#0D9488' },
  { hex: '#A855F7', bgLight: 'rgba(168,85,247,0.12)', label: 'violet',  textHex: '#9333EA' },
];

const STORAGE_KEY = 'klas_subject_colors';

function loadMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveMap(map: Record<string, number>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

let _cache: Record<string, number> | null = null;

function getMap(): Record<string, number> {
  if (!_cache) _cache = loadMap();
  return _cache;
}

/**
 * Returns the colour assigned to a course code.
 * Auto-assigns a new colour if the code has never been seen before.
 */
export function getSubjectColor(courseCode: string): SubjectColor {
  if (!courseCode) return COLOR_PALETTE[0];
  const map = getMap();
  if (map[courseCode] === undefined) {
    // Assign next index (cycle through palette)
    const usedCount = Object.keys(map).length;
    map[courseCode] = usedCount % COLOR_PALETTE.length;
    saveMap(map);
  }
  return COLOR_PALETTE[map[courseCode]];
}

/**
 * Explicitly set a course code to a specific palette index (0–11).
 * Used when the user picks a colour in settings.
 */
export function setSubjectColor(courseCode: string, index: number): void {
  const map = getMap();
  map[courseCode] = Math.max(0, Math.min(index, COLOR_PALETTE.length - 1));
  saveMap(map);
  _cache = map;
}

/**
 * Returns all palette entries for display in a colour picker.
 */
export function getAllPaletteColors(): SubjectColor[] {
  return COLOR_PALETTE;
}

/**
 * Returns the current palette index for a course code (for the picker UI).
 * Returns -1 if not yet assigned.
 */
export function getSubjectColorIndex(courseCode: string): number {
  const map = getMap();
  return map[courseCode] ?? -1;
}

/**
 * Pre-assigns colours for an array of course codes in bulk.
 * Safe to call on startup — skips already-assigned codes.
 */
export function preSeedSubjectColors(courseCodes: string[]): void {
  const map = getMap();
  let changed = false;
  for (const code of courseCodes) {
    if (code && map[code] === undefined) {
      const usedCount = Object.keys(map).length;
      map[code] = usedCount % COLOR_PALETTE.length;
      changed = true;
    }
  }
  if (changed) {
    saveMap(map);
    _cache = map;
  }
}

/**
 * Inline style object for use directly on JSX elements.
 * Example: <div style={subjectColorStyle('CS101')} />
 */
export function subjectColorStyle(courseCode: string): React.CSSProperties {
  const c = getSubjectColor(courseCode);
  return {
    backgroundColor: c.bgLight,
    color: c.textHex,
    borderColor: `${c.hex}33`,
  };
}

// Re-export palette length for pickers
export const PALETTE_SIZE = COLOR_PALETTE.length;

// Import React for the CSSProperties type (no JSX needed)
import type React from 'react';
