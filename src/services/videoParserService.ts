import { ClassItem } from '../types';
import { generateWithGemini } from './geminiService';

export interface ExtractedFrame {
  timestamp: number;
  dataUrl: string;
  blob?: Blob;
}

export interface ParsedClassCandidate {
  dayName: string;
  dayOfWeek: number;
  title: string;
  code: string;
  startTime: string;
  endTime: string;
  room: string;
  instructor: string;
  classType?: 'theory' | 'lab' | 'tutorial' | string;
  confidence?: number;
  isUncertain?: boolean;
}

const DAY_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const COLOR_PALETTE = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'teal',
  'fuchsia',
];

// Standard period slot fallbacks for universities that use "Period 1, Period 2..."
const DEFAULT_PERIOD_TIMES: Array<{ start: string; end: string }> = [
  { start: '08:30', end: '09:30' },
  { start: '09:30', end: '10:30' },
  { start: '10:45', end: '11:45' },
  { start: '11:45', end: '12:45' },
  { start: '13:30', end: '14:30' },
  { start: '14:30', end: '15:30' },
  { start: '15:45', end: '16:45' },
  { start: '16:45', end: '17:45' },
];

// ==========================================
// 1. MHT / MHTML DOCUMENT EXTRACTION
// ==========================================

/**
 * Robust Quoted-Printable decoder handling soft line breaks and multi-byte UTF-8
 */
function decodeQuotedPrintable(str: string): string {
  // 1. Remove soft line breaks (an '=' at the end of a line)
  const unlined = str.replace(/=\r?\n/g, '');

  // 2. Decode hex escape sequences (=XX)
  try {
    return unlined.replace(/(?:=[0-9A-Fa-f]{2})+/g, (match) => {
      const hexList = match.split('=').filter(Boolean);
      const bytes = new Uint8Array(hexList.map((h) => parseInt(h, 16)));
      return new TextDecoder('utf-8').decode(bytes);
    });
  } catch {
    return unlined.replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => {
      return String.fromCharCode(parseInt(hex, 16));
    });
  }
}

function decodeBase64Safe(b64: string): string {
  try {
    const clean = b64.replace(/[\r\n\s]+/g, '');
    return decodeURIComponent(escape(atob(clean)));
  } catch {
    try {
      return atob(b64.replace(/[\r\n\s]+/g, ''));
    } catch {
      return b64;
    }
  }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extracts clean HTML text from an .mht / .mhtml web archive file
 */
export function extractHtmlFromMht(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.toLowerCase().startsWith('<!doctype html') || trimmed.toLowerCase().startsWith('<html')) {
    return rawText;
  }

  // 1. Check for MIME boundary header: boundary="----=_NextPart_..."
  const boundaryMatch = rawText.match(/boundary="?([^"\r\n;]+)"?/i);
  let html = '';

  if (boundaryMatch) {
    const boundary = boundaryMatch[1].trim();
    const parts = rawText.split(new RegExp(`--${escapeRegex(boundary)}`, 'g'));

    for (const part of parts) {
      if (/Content-Type:\s*text\/html/i.test(part)) {
        const bodyMatch = part.match(/\r?\n\r?\n([\s\S]*)$/);
        if (bodyMatch) {
          html = bodyMatch[1];
          if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(part)) {
            html = decodeQuotedPrintable(html);
          } else if (/Content-Transfer-Encoding:\s*base64/i.test(part)) {
            html = decodeBase64Safe(html);
          }
          break;
        }
      }
    }
  }

  // 2. Fallback regex search for text/html
  if (!html) {
    const htmlPartMatch = rawText.match(
      /Content-Type:\s*text\/html[\s\S]*?\r?\n\r?\n([\s\S]*?)(?=\r?\n--[a-zA-Z0-9_=-]+|\r?\n------|$)/i
    );
    if (htmlPartMatch) {
      html = htmlPartMatch[1];
      if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(rawText)) {
        html = decodeQuotedPrintable(html);
      } else if (/Content-Transfer-Encoding:\s*base64/i.test(rawText)) {
        html = decodeBase64Safe(html);
      }
    } else {
      html = rawText;
    }
  }

  return html;
}

/**
 * Strips script tags, style sheets, inline attributes and base64 images to leave clean, lightweight table markup
 */
export function cleanHtmlForParsing(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s*(?:style|class|bgcolor|width|height|align|valign|cellpadding|cellspacing|border)=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/src="data:image\/[^"]+"/gi, 'src=""')
    .replace(/\r?\n\s*\r?\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ');
}

// ==========================================
// 2. INTELLIGENT CELL & TEXT EXTRACTION
// ==========================================

const TIME_RANGE_REGEX = /(\d{1,2}[:.]\d{2})\s*(?:AM|PM|am|pm)?\s*(?:-|to|–|—)\s*(\d{1,2}[:.]\d{2})\s*(?:AM|PM|am|pm)?/i;
const COURSE_CODE_REGEX = /\b([A-Z]{2,5}\s*[-]?\s*\d{2,4}[A-Z]?|\d{2}[A-Z]{2,4}\d{2,4}[A-Z]?)\b/i;
const ROOM_REGEX = /\b(?:Room|Hall|Lab|LHC|Aud|Auditorium|Venue|Annex|Wing|Classroom|Floor|Block|CR|LT)[\s:-]*([A-Za-z0-9-]+)\b/i;
const FACULTY_REGEX = /\b(?:Prof\.?|Dr\.?|Mr\.?|Mrs\.?|Ms\.?|Faculty|Instructor)[\s.:]+([A-Za-z\s]+?)(?=[,\n\r|()\[\]]|$)/i;

const IGNORE_WORDS = [
  'free',
  'lunch',
  'break',
  'recess',
  'holiday',
  'nil',
  'none',
  'na',
  'n/a',
  'self study',
  'library',
  'assembly',
  'recreation',
  'interval',
];

function isIgnoredSlot(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  if (!trimmed || trimmed === '-' || trimmed === '--' || trimmed === '—') return true;
  return IGNORE_WORDS.some((word) => trimmed === word || trimmed.startsWith(word + ' '));
}

/**
 * Splits a cell into clean individual text lines preserving <br> and <div> breaks
 */
function getCellLines(cell: Element): string[] {
  const clone = cell.cloneNode(true) as Element;
  clone.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  clone.querySelectorAll('p, div, li, tr').forEach((el) => {
    el.prepend('\n');
    el.append('\n');
  });

  return (clone.textContent || '')
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Extracts course code, room, instructor, and cleanly separated title from cell lines
 */
function parseCellToClass(
  cellLines: string[],
  defaultStart: string,
  defaultEnd: string
): { code: string; title: string; startTime: string; endTime: string; room: string; instructor: string } | null {
  const joined = cellLines.join(' | ');
  if (isIgnoredSlot(joined)) return null;

  let startTime = defaultStart;
  let endTime = defaultEnd;

  // Check if cell contains explicit time
  for (const line of cellLines) {
    const timeMatch = line.match(TIME_RANGE_REGEX);
    if (timeMatch) {
      startTime = normalizeTimeString(timeMatch[1]);
      endTime = normalizeTimeString(timeMatch[2]);
      break;
    }
  }

  let code = '';
  let room = '';
  let instructor = '';
  let titleCandidates: string[] = [];

  // 1. Process line by line
  for (const line of cellLines) {
    // Check if line is purely a time range
    if (TIME_RANGE_REGEX.test(line) && line.length < 25) {
      continue;
    }

    // Check code
    if (!code) {
      const codeMatch = line.match(COURSE_CODE_REGEX);
      if (codeMatch) {
        code = codeMatch[1].replace(/\s+/g, ' ').toUpperCase();
      }
    }

    // Check room
    if (!room) {
      const roomMatch = line.match(ROOM_REGEX);
      if (roomMatch) {
        room = roomMatch[0].trim();
      }
    }

    // Check instructor
    if (!instructor) {
      const profMatch = line.match(FACULTY_REGEX);
      if (profMatch) {
        instructor = profMatch[0].trim();
      }
    }

    // Clean this line to see if it qualifies as title
    let cleanLine = line
      .replace(TIME_RANGE_REGEX, '')
      .replace(COURSE_CODE_REGEX, '')
      .replace(ROOM_REGEX, '')
      .replace(FACULTY_REGEX, '')
      .replace(/[():;[\]|]/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cleanLine.length >= 3 && !isIgnoredSlot(cleanLine)) {
      titleCandidates.push(cleanLine);
    }
  }

  // 2. Select title
  let title = '';
  if (titleCandidates.length > 0) {
    // Pick the most meaningful line that is not too short
    title = titleCandidates.find((t) => t.length > 5) || titleCandidates[0];
  }

  // If no separate title found, but code exists
  if (!title || title.length < 3) {
    title = code ? `${code} Class` : 'Lecture Session';
  }

  // If title still has code prepended, remove it
  if (code && title.toUpperCase().startsWith(code)) {
    title = title.slice(code.length).replace(/^[\s:-]+/, '').trim();
  }

  // Clean code fallback
  if (!code) {
    code = title.split(' ')[0] || 'CLASS';
  }

  // Room fallback
  if (!room) {
    room = 'Classroom';
  }

  return {
    code,
    title: title || 'Lecture',
    startTime,
    endTime,
    room,
    instructor,
  };
}

export function normalizeTimeString(t: string): string {
  t = t.replace('.', ':').trim();
  const parts = t.split(':');
  let h = parseInt(parts[0], 10);
  const m = parts[1] ? parts[1].slice(0, 2) : '00';
  if (h < 8 && h >= 1) {
    h += 12; // PM in afternoon classes (e.g. 1:00 -> 13:00)
  }
  return `${String(h).padStart(2, '0')}:${m}`;
}

// ==========================================
// 3. TABLE PARSER (GRID & LIST FORMATS)
// ==========================================

export function parseTimetableFromHtml(html: string): ParsedClassCandidate[] {
  const cleanHtml = cleanHtmlForParsing(html);
  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');

  const candidates: ParsedClassCandidate[] = [];
  const tables = Array.from(doc.querySelectorAll('table'));

  for (const table of tables) {
    const rows = Array.from(table.querySelectorAll('tr'));
    if (rows.length < 2) continue;

    const parsed = parseSingleTable(rows);
    if (parsed.length > 0) {
      candidates.push(...parsed);
    }
  }

  const unique = deduplicateCandidates(candidates);
  if (unique.length > 0) {
    return unique;
  }

  // Fallback: search raw text lines for schedule entries
  return parseTimetableFromPlainText(doc.body?.textContent || html);
}

function parseSingleTable(rows: Element[]): ParsedClassCandidate[] {
  const candidates: ParsedClassCandidate[] = [];
  const headerCells = Array.from(rows[0].querySelectorAll('th, td'));

  // 1. Identify Days in Column Headers
  const headerDays: { colIndex: number; dayName: string; dayOfWeek: number }[] = [];
  // 2. Identify Times in Column Headers
  const headerTimes: { colIndex: number; startTime: string; endTime: string }[] = [];

  headerCells.forEach((cell, idx) => {
    const text = (cell.textContent || '').trim().toLowerCase();

    // Check for day name
    for (const [dayKey, dayNum] of Object.entries(DAY_MAP)) {
      if (text === dayKey || text.startsWith(dayKey) || new RegExp(`\\b${dayKey}\\b`, 'i').test(text)) {
        headerDays.push({
          colIndex: idx,
          dayName: dayKey.charAt(0).toUpperCase() + dayKey.slice(1),
          dayOfWeek: dayNum,
        });
        break;
      }
    }

    // Check for time in header
    const timeMatch = text.match(TIME_RANGE_REGEX);
    if (timeMatch) {
      headerTimes.push({
        colIndex: idx,
        startTime: normalizeTimeString(timeMatch[1]),
        endTime: normalizeTimeString(timeMatch[2]),
      });
    } else {
      // Check for "Period 1", "Slot 1", "Hour 1", etc.
      const slotMatch = text.match(/(?:period|slot|hour|p|class)\s*(\d+)/i);
      if (slotMatch) {
        const slotIdx = Math.max(0, parseInt(slotMatch[1], 10) - 1);
        const fallback = DEFAULT_PERIOD_TIMES[slotIdx % DEFAULT_PERIOD_TIMES.length];
        headerTimes.push({
          colIndex: idx,
          startTime: fallback.start,
          endTime: fallback.end,
        });
      }
    }
  });

  // -------------------------------------------------------------
  // PATTERN A: Days in Column Headers, Times in Rows
  // Example: Time | Mon | Tue | Wed | Thu | Fri
  // -------------------------------------------------------------
  if (headerDays.length >= 2) {
    for (let r = 1; r < rows.length; r++) {
      const cells = Array.from(rows[r].querySelectorAll('td, th'));
      if (cells.length === 0) continue;

      // Extract time from first cell or row
      let rowStart = '09:00';
      let rowEnd = '10:30';
      const firstCellText = (cells[0]?.textContent || '').trim();
      const timeMatch = firstCellText.match(TIME_RANGE_REGEX);
      if (timeMatch) {
        rowStart = normalizeTimeString(timeMatch[1]);
        rowEnd = normalizeTimeString(timeMatch[2]);
      } else if (DEFAULT_PERIOD_TIMES[r - 1]) {
        rowStart = DEFAULT_PERIOD_TIMES[r - 1].start;
        rowEnd = DEFAULT_PERIOD_TIMES[r - 1].end;
      }

      // Check each day column
      for (const hDay of headerDays) {
        const cell = cells[hDay.colIndex];
        if (!cell) continue;

        const lines = getCellLines(cell);
        const parsed = parseCellToClass(lines, rowStart, rowEnd);
        if (parsed) {
          candidates.push({
            dayName: hDay.dayName,
            dayOfWeek: hDay.dayOfWeek,
            ...parsed,
          });
        }
      }
    }
    return candidates;
  }

  // -------------------------------------------------------------
  // PATTERN B: Days in Rows (First column has Day, other columns are classes)
  // Example: Day | 09:00-10:00 | 10:00-11:00 | 11:00-12:00 | 01:00-02:00
  // -------------------------------------------------------------
  const rowsWithDays: { row: Element; dayName: string; dayOfWeek: number; startCol: number }[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cells = Array.from(rows[r].querySelectorAll('td, th'));
    if (cells.length === 0) continue;

    // Check first 2 cells for day name
    for (let c = 0; c < Math.min(2, cells.length); c++) {
      const cellText = (cells[c].textContent || '').trim().toLowerCase();
      for (const [dayKey, dayNum] of Object.entries(DAY_MAP)) {
        if (cellText === dayKey || cellText.startsWith(dayKey) || new RegExp(`\\b${dayKey}\\b`, 'i').test(cellText)) {
          rowsWithDays.push({
            row: rows[r],
            dayName: dayKey.charAt(0).toUpperCase() + dayKey.slice(1),
            dayOfWeek: dayNum,
            startCol: c + 1,
          });
          break;
        }
      }
    }
  }

  // If multiple rows correspond to days of the week
  if (rowsWithDays.length >= 2) {
    for (const rDay of rowsWithDays) {
      const cells = Array.from(rDay.row.querySelectorAll('td, th'));

      for (let c = rDay.startCol; c < cells.length; c++) {
        const cell = cells[c];
        if (!cell) continue;

        const lines = getCellLines(cell);
        if (lines.length === 0) continue;

        // Determine time for this column
        const matchingHeaderTime = headerTimes.find((ht) => ht.colIndex === c);
        const slotIdx = c - rDay.startCol;
        const defaultTime = DEFAULT_PERIOD_TIMES[slotIdx % DEFAULT_PERIOD_TIMES.length] || {
          start: '09:00',
          end: '10:30',
        };

        const startTime = matchingHeaderTime ? matchingHeaderTime.startTime : defaultTime.start;
        const endTime = matchingHeaderTime ? matchingHeaderTime.endTime : defaultTime.end;

        const parsed = parseCellToClass(lines, startTime, endTime);
        if (parsed) {
          candidates.push({
            dayName: rDay.dayName,
            dayOfWeek: rDay.dayOfWeek,
            ...parsed,
          });
        }
      }
    }
    return candidates;
  }

  // -------------------------------------------------------------
  // PATTERN C: Tabular Course List (One class per row)
  // Example columns: [Course Code | Course Title | Day | Time | Room | Faculty]
  // -------------------------------------------------------------
  for (let r = 1; r < rows.length; r++) {
    const cells = Array.from(rows[r].querySelectorAll('td, th'));
    if (cells.length < 2) continue;

    const rowText = cells.map((c) => (c.textContent || '').trim()).join(' | ');
    let detectedDay: { dayName: string; dayOfWeek: number } | null = null;

    for (const [dayKey, dayNum] of Object.entries(DAY_MAP)) {
      if (new RegExp(`\\b${dayKey}\\b`, 'i').test(rowText)) {
        detectedDay = {
          dayName: dayKey.charAt(0).toUpperCase() + dayKey.slice(1),
          dayOfWeek: dayNum,
        };
        break;
      }
    }

    if (detectedDay) {
      const timeMatch = rowText.match(TIME_RANGE_REGEX);
      const startTime = timeMatch ? normalizeTimeString(timeMatch[1]) : '09:00';
      const endTime = timeMatch ? normalizeTimeString(timeMatch[2]) : '10:30';

      const allLines = cells.flatMap((c) => getCellLines(c));
      const parsed = parseCellToClass(allLines, startTime, endTime);
      if (parsed) {
        candidates.push({
          dayName: detectedDay.dayName,
          dayOfWeek: detectedDay.dayOfWeek,
          ...parsed,
        });
      }
    }
  }

  return candidates;
}

export function addMinutesToTimeString(timeStr: string, minutesToAdd: number): string {
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10) || 9;
  let m = parseInt(mStr, 10) || 0;
  m += minutesToAdd;
  h += Math.floor(m / 60);
  m = m % 60;
  h = h % 24;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function deduplicateCandidates(list: ParsedClassCandidate[]): ParsedClassCandidate[] {
  const seen = new Map<string, ParsedClassCandidate>();

  for (const c of list) {
    const timeKey = `${c.dayOfWeek}-${c.startTime}`;
    const existing = seen.get(timeKey);
    if (!existing) {
      seen.set(timeKey, { ...c });
    } else {
      // Compare quality of information
      const existingScore =
        (existing.code && existing.code !== 'CLASS' ? 2 : 0) +
        (existing.room && existing.room !== 'Room TBD' && existing.room !== 'Classroom' ? 2 : 0) +
        (existing.instructor ? 1 : 0);
      const newScore =
        (c.code && c.code !== 'CLASS' ? 2 : 0) +
        (c.room && c.room !== 'Room TBD' && c.room !== 'Classroom' ? 2 : 0) +
        (c.instructor ? 1 : 0);

      if (newScore > existingScore) {
        seen.set(timeKey, { ...existing, ...c });
      } else {
        if (!existing.room || existing.room === 'Classroom' || existing.room === 'Room TBD') {
          existing.room = c.room;
        }
        if (!existing.instructor) existing.instructor = c.instructor;
        if (!existing.code || existing.code === 'CLASS') existing.code = c.code;
        if (c.classType && !existing.classType) existing.classType = c.classType;
      }
    }
  }

  return Array.from(seen.values()).sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    return a.startTime.localeCompare(b.startTime);
  });
}

export function parseTimetableFromPlainText(text: string): ParsedClassCandidate[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const candidates: ParsedClassCandidate[] = [];

  for (const line of lines) {
    for (const [dayKey, dayNum] of Object.entries(DAY_MAP)) {
      if (new RegExp(`\\b${dayKey}\\b`, 'i').test(line)) {
        const timeMatch = line.match(TIME_RANGE_REGEX);
        const startTime = timeMatch ? normalizeTimeString(timeMatch[1]) : '09:00';
        const endTime = timeMatch ? normalizeTimeString(timeMatch[2]) : '10:30';

        const parsed = parseCellToClass([line], startTime, endTime);
        if (parsed) {
          candidates.push({
            dayName: dayKey.charAt(0).toUpperCase() + dayKey.slice(1),
            dayOfWeek: dayNum,
            ...parsed,
          });
        }
      }
    }
  }

  return candidates.length > 0 ? candidates : parseTimetableLocallyFromFrame();
}

// ==========================================
// 4. GEMINI AI PARSER (FOR .MHT & VIDEO)
// ==========================================

/**
 * Gemini HTML / MHT Schedule Parser with table pre-cleaning and strict separation prompt
 */
export async function parseMhtWithGemini(
  htmlContent: string,
  apiKey: string
): Promise<ParsedClassCandidate[]> {
  if (!apiKey || apiKey.trim() === '') {
    throw new Error('Gemini API key required for AI parsing');
  }

  // Pre-clean HTML: strip huge stylesheets, scripts, base64 images to keep pure table markup
  const cleanHtml = cleanHtmlForParsing(htmlContent);

  // Extract table tags if present
  let contextPayload = '';
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleanHtml, 'text/html');
    const tables = Array.from(doc.querySelectorAll('table'));
    if (tables.length > 0) {
      contextPayload = tables.map((t) => t.outerHTML).join('\n\n');
    } else {
      contextPayload = doc.body?.innerHTML || cleanHtml;
    }
  } catch {
    const tables = cleanHtml.match(/<table[\s\S]*?<\/table>/gi);
    if (tables && tables.length > 0) {
      contextPayload = tables.join('\n\n');
    } else {
      contextPayload = cleanHtml;
    }
  }

  // Safe truncation limit up to 85,000 characters
  const trimmedPayload = contextPayload.length > 85000 ? contextPayload.slice(0, 85000) : contextPayload;

  const prompt = `You are an expert OCR timetable parser and AI academic schedule analyzer.
Extract EVERY scheduled class session, lecture, tutorial, and lab from this university portal timetable.
DO NOT combine multiple subjects or time slots together.

CRITICAL PARSING RULES:
1. DETECT LAYOUT AUTOMATICALLY:
   - Handle tables where Days are Rows and Times are Columns, OR where Days are Columns and Times are Rows.
   - Detect merged cells / multi-period blocks: If a lab or lecture spans multiple columns/hours, output the full span (e.g. 09:00 to 10:50).
   - UNIVERSITY SLOT SYSTEMS (e.g. VIT / VTOP): Table 0 lists course registration metadata (code, title, venue, faculty), and Table 1 (e.g. id="timeTableStyle") lists the weekly day and hour matrix with slot labels (A1, B1, L1+L2...). Match each slot/code in the weekly grid with Table 0 to get the full subject name, venue, and faculty!
2. EXTRACT EXACT FIELDS:
   - "dayName": Must be one of: "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday".
   - "startTime": 24-hour format "HH:MM" (e.g. "08:00", "09:00", "14:00").
   - "endTime": 24-hour format "HH:MM" (e.g. "08:50", "10:30", "15:00").
   - "code": ONLY the course code (e.g. "CS 201", "MATH 104", "CHY1009").
   - "title": Clean course/subject name (e.g. "Data Structures", "Linear Algebra", "Chemistry Lab").
   - "room": Classroom, lab, or hall venue (e.g. "CB-204", "Lab B-104", "Room 402").
   - "instructor": Professor or faculty name if available.
   - "classType": "theory" | "lab" | "tutorial". Mark "lab" if title or venue contains Lab/Practical.
   - "confidence": Number between 0.0 and 1.0 (if slot was uncertain or estimated, set below 0.7).
3. IGNORE NON-CLASS CELLS:
   - DO NOT include empty slots, free periods, break, recess, assembly, or lunch.

Return ONLY a valid JSON object matching this schema:
{
  "classes": [
    {
      "dayName": "Monday",
      "startTime": "09:00",
      "endTime": "10:30",
      "code": "CS 201",
      "title": "Data Structures",
      "room": "Lab B-104",
      "instructor": "Dr. Sarah Mitchell",
      "classType": "theory",
      "confidence": 0.95
    }
  ]
}

Timetable HTML:
${trimmedPayload}`;

  const text = await generateWithGemini(apiKey, {
    prompt,
    responseMimeType: 'application/json',
    temperature: 0.1,
    timeoutMs: 50000,
  });

  const parsedData = extractJsonFromText(text);
  const list = normalizeCandidates(parsedData);
  if (list.length > 0) {
    return list;
  }
  throw new Error('No class sessions could be identified in the provided timetable content.');
}

// ==========================================
// 5. VIDEO PARSER (FOR .MOV / .MP4)
// ==========================================

export async function extractFramesFromVideo(
  file: File,
  frameCount: number = 3
): Promise<ExtractedFrame[]> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const fileUrl = URL.createObjectURL(file);
    video.src = fileUrl;

    video.onloadedmetadata = async () => {
      try {
        const duration = video.duration || 3;
        const frames: ExtractedFrame[] = [];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const maxDimension = 1280;
        let width = video.videoWidth || 1280;
        let height = video.videoHeight || 720;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        canvas.width = width;
        canvas.height = height;

        const times: number[] = [];
        if (duration <= 2) {
          times.push(0.2, duration * 0.5);
        } else {
          for (let i = 1; i <= frameCount; i++) {
            times.push((duration * i) / (frameCount + 1));
          }
        }

        for (const time of times) {
          await seekToTime(video, time);
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
            frames.push({ timestamp: time, dataUrl });
          }
        }

        URL.revokeObjectURL(fileUrl);
        resolve(frames);
      } catch (err) {
        URL.revokeObjectURL(fileUrl);
        reject(err);
      }
    };

    video.onerror = (e) => {
      URL.revokeObjectURL(fileUrl);
      reject(new Error('Failed to load video file for frame extraction'));
    };
  });
}

function seekToTime(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let resolved = false;
    const timeoutId = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        video.removeEventListener('seeked', onSeeked);
        resolve();
      }
    }, 1500);

    const onSeeked = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeoutId);
        video.removeEventListener('seeked', onSeeked);
        resolve();
      }
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = time;
  });
}

export async function parseTimetableWithGemini(
  frames: ExtractedFrame[],
  apiKey: string
): Promise<ParsedClassCandidate[]> {
  if (!frames || frames.length === 0) {
    throw new Error('No frames available for OCR analysis');
  }

  const prompt = `You are an expert OCR timetable parser and academic schedule analyzer.
Analyze these high-resolution visual frames taken from a student's timetable video.
Extract EVERY scheduled class session, lecture, tutorial, and lab as a distinct entry.
DO NOT combine multiple subjects or time slots together.

CRITICAL PARSING RULES:
1. Detect rows, columns, and merged multi-period cells (e.g. 2-hr or 3-hr labs).
2. Extract fields:
   - "dayName": "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday".
   - "startTime": 24-hr format "HH:MM".
   - "endTime": 24-hr format "HH:MM".
   - "code": Course code (e.g. "CS 201").
   - "title": Clean subject name (e.g. "Data Structures").
   - "room": Classroom, lab, or hall venue (e.g. "Lab B-104").
   - "instructor": Faculty / professor name.
   - "classType": "theory" | "lab" | "tutorial".
   - "confidence": 0.0 to 1.0 (set <0.7 if video frame was blurred or uncertain).
3. Ignore empty periods, breaks, and lunch.

Return ONLY a valid JSON object matching this schema:
{
  "classes": [
    {
      "dayName": "Monday",
      "startTime": "09:00",
      "endTime": "10:30",
      "code": "CS 201",
      "title": "Data Structures",
      "room": "Lab B-104",
      "instructor": "Dr. Sarah Mitchell",
      "classType": "theory",
      "confidence": 0.95
    }
  ]
}`;

  const inlineData = frames.map((frame) => {
    const base64Data = frame.dataUrl.split(',')[1];
    return {
      mimeType: 'image/jpeg',
      data: base64Data,
    };
  });

  const text = await generateWithGemini(apiKey, {
    prompt,
    inlineData,
    responseMimeType: 'application/json',
    temperature: 0.1,
    timeoutMs: 45000,
  });

  const parsedData = extractJsonFromText(text);
  return normalizeCandidates(parsedData);
}

/**
 * Helper to convert any File into a base64 string with intelligent image downsizing
 */
async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  let mimeType = file.type || '';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  // Explicitly map MIME types when browser reports generic octet-stream or empty string
  if (!mimeType || mimeType === 'application/octet-stream') {
    if (ext === 'pdf') mimeType = 'application/pdf';
    else if (ext === 'jpg' || ext === 'jpeg') mimeType = 'image/jpeg';
    else if (ext === 'png') mimeType = 'image/png';
    else if (ext === 'webp') mimeType = 'image/webp';
    else if (ext === 'mht' || ext === 'mhtml') mimeType = 'text/html';
    else mimeType = 'image/jpeg';
  }

  // Downscale large photos (>2048px) via Canvas to prevent timeouts and payload limits
  if (mimeType.startsWith('image/') && mimeType !== 'image/svg+xml') {
    try {
      const resized = await resizeImageFile(file, 2048, 0.88);
      return resized;
    } catch {
      // Fallback to standard reader below if canvas fails
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const commaIdx = result.indexOf(',');
      const meta = commaIdx !== -1 ? result.slice(0, commaIdx) : '';
      const base64 = commaIdx !== -1 ? result.slice(commaIdx + 1) : result;
      const detectedMime = meta.split(':')[1]?.split(';')[0] || mimeType;
      resolve({ base64, mimeType: detectedMime });
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

function resizeImageFile(
  file: File,
  maxDimension: number,
  quality: number
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const ratio = Math.min(maxDimension / width, maxDimension / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({ base64, mimeType: 'image/jpeg' });
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

function extractJsonFromText(text: string): any {
  if (!text || typeof text !== 'string') {
    throw new Error('Empty response received from AI');
  }

  // 1. Remove markdown code fences
  const clean = text
    .replace(/^```json\s*/im, '')
    .replace(/^```\s*/im, '')
    .replace(/```$/im, '')
    .replace(/```/g, '')
    .trim();

  // 2. Direct JSON parse
  try {
    return JSON.parse(clean);
  } catch {}

  // 3. Find outermost JSON array [ ... ] or object { ... }
  const firstBracket = clean.indexOf('[');
  const lastBracket = clean.lastIndexOf(']');
  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');

  const hasArray = firstBracket !== -1 && lastBracket > firstBracket;
  const hasObject = firstBrace !== -1 && lastBrace > firstBrace;

  // If array begins before object, extract array first
  if (hasArray && (!hasObject || firstBracket < firstBrace)) {
    try {
      const arr = JSON.parse(clean.slice(firstBracket, lastBracket + 1));
      if (Array.isArray(arr)) {
        return { classes: arr };
      }
    } catch {}
  }

  // Extract object
  if (hasObject) {
    try {
      const obj = JSON.parse(clean.slice(firstBrace, lastBrace + 1));
      return obj;
    } catch {}
  }

  // Fallback array extract
  if (hasArray) {
    try {
      const arr = JSON.parse(clean.slice(firstBracket, lastBracket + 1));
      if (Array.isArray(arr)) {
        return { classes: arr };
      }
    } catch {}
  }

  throw new Error('Could not parse timetable data returned by AI. Please verify document formatting.');
}

/**
 * Parse an uploaded timetable image (JPG, PNG, WEBP) with Gemini Vision OCR
 */
export async function parseTimetableFromImage(
  file: File,
  apiKey: string
): Promise<ParsedClassCandidate[]> {
  const { base64, mimeType } = await fileToBase64(file);

  const prompt = `You are an expert OCR timetable parser and AI academic schedule analyzer.
Analyze this image of a college/university class schedule or timetable.
Extract EVERY scheduled class session, lecture, tutorial, and lab as a distinct entry.
DO NOT combine multiple subjects or time slots together.

CRITICAL PARSING RULES:
1. DETECT LAYOUT AUTOMATICALLY:
   - Handle tables where Days are Rows (Monday, Tuesday...) and Times are Columns (08:00, 09:00...), OR where Days are Columns and Times are Rows.
   - Merged cells across multiple columns represent multi-hour sessions (e.g. 2-hr or 3-hr Labs). Output the full span (e.g. 09:00 to 10:50).
2. EXTRACT EXACT FIELDS:
   - "dayName": "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday".
   - "startTime": 24-hr format "HH:MM" (e.g. "09:00", "14:00").
   - "endTime": 24-hr format "HH:MM" (e.g. "09:50", "15:30").
   - "title": Clean Course/Subject Name (e.g. "Mathematics", "Physics Lab", "Python Programming").
   - "code": Course Code if visible (e.g. "MAT 101", "CS 201", "PHY 102").
   - "room": Classroom, Hall, or Lab venue (e.g. "Room A-302", "Lab L-104", "CB-204").
   - "instructor": Faculty / Professor name if available.
   - "classType": "theory" | "lab" | "tutorial". Mark "lab" if title or venue contains Lab/Practical.
   - "confidence": 0.0 to 1.0 (set <0.7 if text is blurry or uncertain).
3. IGNORE NON-CLASS CELLS:
   - Ignore empty periods, free slots, lunch breaks, recess, assembly, tea break, and table headers.

Return ONLY a valid JSON object matching this schema:
{
  "classes": [
    {
      "dayName": "Monday",
      "startTime": "09:00",
      "endTime": "09:50",
      "code": "MATH 101",
      "title": "Mathematics",
      "room": "Room A-302",
      "instructor": "Dr. Sarah Mitchell",
      "classType": "theory",
      "confidence": 0.95
    }
  ]
}`;

  const text = await generateWithGemini(apiKey, {
    prompt,
    inlineData: [
      {
        mimeType: mimeType || 'image/jpeg',
        data: base64,
      },
    ],
    responseMimeType: 'application/json',
    temperature: 0.1,
    timeoutMs: 45000,
  });

  const parsedData = extractJsonFromText(text);
  const list = normalizeCandidates(parsedData);
  if (list.length > 0) {
    return list;
  }
  throw new Error('No class sessions could be identified in this image. Please ensure the timetable is clearly legible.');
}

/**
 * Parse an uploaded PDF timetable document directly with Gemini
 */
export async function parseTimetableFromPdf(
  file: File,
  apiKey: string
): Promise<ParsedClassCandidate[]> {
  const { base64 } = await fileToBase64(file);

  const prompt = `You are an expert OCR timetable and curriculum parser.
Analyze this student PDF timetable document.
Extract EVERY scheduled class session, lecture, tutorial, and lab as a distinct entry.
DO NOT combine multiple subjects or time slots together.

CRITICAL PARSING RULES:
1. DETECT LAYOUT AUTOMATICALLY:
   - Handle tables where Days are Rows (Monday, Tuesday...) and Times are Columns, OR where Days are Columns and Times are Rows.
   - Merged cells across multiple columns represent multi-hour sessions (e.g. 2-hr or 3-hr Labs). Output the full span (e.g. 09:00 to 10:50).
2. EXTRACT EXACT FIELDS:
   - "dayName": "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday".
   - "startTime": 24-hr format "HH:MM" (e.g. "09:00", "14:00").
   - "endTime": 24-hr format "HH:MM" (e.g. "09:50", "15:30").
   - "title": Clean Course/Subject Name (e.g. "Mathematics", "Physics Lab", "Python Programming").
   - "code": Course Code if visible (e.g. "MAT 101", "CS 201", "PHY 102").
   - "room": Classroom, Hall, or Lab venue (e.g. "Room A-302", "Lab L-104", "CB-204").
   - "instructor": Faculty / Professor name if available.
   - "classType": "theory" | "lab" | "tutorial". Mark "lab" if title or venue contains Lab/Practical.
   - "confidence": 0.0 to 1.0 (set <0.7 if text is ambiguous or uncertain).
3. IGNORE NON-CLASS CELLS:
   - Ignore empty periods, free slots, lunch breaks, recess, assembly, tea break, and table headers.

Return ONLY a valid JSON object matching this schema:
{
  "classes": [
    {
      "dayName": "Monday",
      "startTime": "09:00",
      "endTime": "09:50",
      "code": "MATH 101",
      "title": "Mathematics",
      "room": "Room A-302",
      "instructor": "Dr. Sarah Mitchell",
      "classType": "theory",
      "confidence": 0.95
    }
  ]
}`;

  const text = await generateWithGemini(apiKey, {
    prompt,
    inlineData: [
      {
        mimeType: 'application/pdf',
        data: base64,
      },
    ],
    responseMimeType: 'application/json',
    temperature: 0.1,
    timeoutMs: 50000,
  });

  const parsedData = extractJsonFromText(text);
  const list = normalizeCandidates(parsedData);
  if (list.length > 0) {
    return list;
  }
  throw new Error('No class sessions could be identified in this PDF. Please verify the document contains a weekly schedule.');
}

export function parseTimetableLocallyFromFrame(): ParsedClassCandidate[] {
  // Never inject fake preloaded classes on error!
  return [];
}

function normalizeCandidates(rawInput: any): ParsedClassCandidate[] {
  let list: any[] = [];
  if (Array.isArray(rawInput)) {
    list = rawInput;
  } else if (rawInput && typeof rawInput === 'object') {
    list =
      rawInput.classes ||
      rawInput.schedule ||
      rawInput.timetable ||
      rawInput.courses ||
      rawInput.items ||
      rawInput.data ||
      rawInput.sessions ||
      rawInput.slots ||
      [];
  }

  if (!Array.isArray(list)) {
    return [];
  }

  const normalized: ParsedClassCandidate[] = list
    .map((item: any): ParsedClassCandidate | null => {
      if (!item || typeof item !== 'object') return null;

      // Extract day
      const rawDay = (
        item.dayName ||
        item.day ||
        item.day_name ||
        item.weekday ||
        (typeof item.dayOfWeek === 'string' ? item.dayOfWeek : '')
      ).toLowerCase().trim();

      let dayOfWeek = typeof item.dayOfWeek === 'number' ? item.dayOfWeek : -1;
      if (dayOfWeek < 0 || dayOfWeek > 6) {
        dayOfWeek = DAY_MAP[rawDay] !== undefined ? DAY_MAP[rawDay] : 1;
      }
      const dayNameKey = Object.keys(DAY_MAP).find((k) => DAY_MAP[k] === dayOfWeek) || 'Monday';
      const formattedDay = dayNameKey.charAt(0).toUpperCase() + dayNameKey.slice(1);

      // Extract title & code with aliases
      let title = (
        item.title ||
        item.course_name ||
        item.courseTitle ||
        item.course ||
        item.subject ||
        item.subject_name ||
        item.name ||
        ''
      ).trim();

      let code = (
        item.code ||
        item.course_code ||
        item.courseCode ||
        item.subject_code ||
        item.course_id ||
        ''
      ).trim();

      if (!title && code) {
        title = `${code} Lecture`;
      } else if (!title) {
        title = 'Class Session';
      }

      if (!code) {
        const match = title.match(COURSE_CODE_REGEX);
        code = match ? match[1].toUpperCase() : 'CLASS';
      }

      // Extract classType (Lab vs Theory vs Tutorial)
      let classType = (item.classType || item.type || item.category || '').toLowerCase().trim();
      if (!classType || (classType !== 'lab' && classType !== 'theory' && classType !== 'tutorial')) {
        if (/\b(?:lab|practical|workshop|hands[- ]on)\b/i.test(title) || /\blab\b/i.test(item.room || '')) {
          classType = 'lab';
        } else if (/\b(?:tutorial|tut)\b/i.test(title)) {
          classType = 'tutorial';
        } else {
          classType = 'theory';
        }
      }

      // Extract time with aliases & range parser
      let startTime = item.startTime || item.start_time || item.from || item.time_start || '';
      let endTime = item.endTime || item.end_time || item.to || item.time_end || '';

      const combinedTime = item.time || item.timing || item.slot_time || item.hours || '';
      if ((!startTime || !endTime) && combinedTime) {
        const timeMatch = String(combinedTime).match(TIME_RANGE_REGEX);
        if (timeMatch) {
          startTime = normalizeTimeString(timeMatch[1]);
          endTime = normalizeTimeString(timeMatch[2]);
        }
      }

      startTime = formatTime(normalizeTimeString(startTime || '09:00'));
      endTime = formatTime(normalizeTimeString(endTime || '10:30'));

      let isUncertain = false;

      // Validate time range: if end <= start, auto-adjust to realistic period duration
      if (endTime <= startTime) {
        endTime = addMinutesToTimeString(startTime, classType === 'lab' ? 100 : 50);
        isUncertain = true;
      }

      // Extract room & instructor with aliases
      let room = (
        item.room ||
        item.room_number ||
        item.roomNumber ||
        item.venue ||
        item.hall ||
        item.classroom ||
        item.location ||
        ''
      ).trim();

      // Clean room string from redundant prefixes
      room = room.replace(/^(?:room|venue|hall|classroom)[\s:-]+/i, '').trim();

      if (!room || room.toLowerCase() === 'classroom') {
        room = 'Room TBD';
        isUncertain = true;
      }

      const instructor = (
        item.instructor ||
        item.faculty ||
        item.professor ||
        item.teacher ||
        item.staff ||
        ''
      ).trim();

      const confidence = typeof item.confidence === 'number' ? item.confidence : isUncertain ? 0.6 : 0.95;
      if (confidence < 0.7 || item.isUncertain) {
        isUncertain = true;
      }

      return {
        dayName: formattedDay,
        dayOfWeek,
        title,
        code,
        startTime,
        endTime,
        room,
        instructor,
        classType,
        confidence,
        isUncertain,
      };
    })
    .filter((c): c is ParsedClassCandidate => c !== null);

  return deduplicateCandidates(normalized);
}

function formatTime(t: string): string {
  if (!t) return '09:00';
  t = t.trim();
  if (/^\d:\d{2}$/.test(t)) {
    return '0' + t;
  }
  return t;
}

export function convertCandidatesToClassItems(candidates: ParsedClassCandidate[]): ClassItem[] {
  return candidates.map((cand, idx) => ({
    id: 'class-' + Date.now() + '-' + idx,
    dayOfWeek: cand.dayOfWeek,
    title: cand.title,
    code: cand.code,
    startTime: cand.startTime,
    endTime: cand.endTime,
    room: cand.room,
    instructor: cand.instructor,
    classType: (cand.classType && cand.classType.toLowerCase().includes('lab')) ? 'lab' : 'theory',
    color: COLOR_PALETTE[idx % COLOR_PALETTE.length],
  }));
}
