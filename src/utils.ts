import type { DirectoryEntry, TimeLogEntry } from './types';

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors silently
  }
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString('en-AU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return formatClockTime(date);
}

export function formatHeaderDate(date: Date): string {
  return date.toLocaleDateString('en-AU', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDurationHms(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationCompact(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    const seconds = Math.floor((Math.max(0, ms) % 60000) / 1000);
    return minutes === 0 ? `${seconds}s` : `${minutes}m`;
  }
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

export function formatDurationReadable(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

export function isSameLocalDay(iso: string, refDate: Date): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

export function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Neutralize spreadsheet formula prefixes (=, +, -, @, tab, CR) on CSV export.
 */
function csvCell(value: string): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function exportTimeLogsToCsv(entries: TimeLogEntry[], filename: string): void {
  const headers = ['Date', 'Mode', 'Start Time', 'End Time', 'Duration', 'Duration (Seconds)'];
  const rows = entries.map((entry) => {
    const start = new Date(entry.startTime);
    const dateStr = Number.isNaN(start.getTime())
      ? ''
      : `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    const seconds = Math.round(Math.max(0, entry.durationMs) / 1000);
    return [
      csvCell(dateStr),
      csvCell(entry.mode),
      csvCell(formatShortTime(entry.startTime)),
      csvCell(formatShortTime(entry.endTime)),
      csvCell(formatDurationHms(entry.durationMs)),
      csvCell(String(seconds)),
    ].join(',');
  });

  const csv = [headers.map(csvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * RFC-4180 compliant single-pass CSV parser handling quoted commas and newlines.
 */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && next === '\n') i++;
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export function parseDirectoryCsv(text: string): DirectoryEntry[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) return [];

  const firstRowLower = rows[0].map((c) => c.toLowerCase().trim());
  const hasHeader = firstRowLower.some((c) =>
    ['name', 'contact', 'label', 'number', 'phone', 'ext', 'extension', 'department', 'dept', 'group', 'team'].some(
      (k) => c.includes(k),
    ),
  );

  const header = hasHeader ? firstRowLower : [];
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const findCol = (keywords: string[], fallbackIdx: number): number => {
    if (!hasHeader) return fallbackIdx;
    const idx = header.findIndex((h) => keywords.some((k) => h.includes(k)));
    return idx >= 0 ? idx : -1;
  };

  const nameIdx = findCol(['name', 'contact', 'person', 'title', 'label', 'destination'], 0);
  const numIdx = findCol(['number', 'phone', 'ext', 'extension', 'dial', 'tel'], 1);
  const deptIdx = findCol(['department', 'dept', 'team', 'group', 'queue', 'category'], 2);
  const notesIdx = findCol(['note', 'desc', 'comment', 'info'], 3);

  const parsed: DirectoryEntry[] = [];
  for (const r of dataRows) {
    const name = (nameIdx >= 0 ? r[nameIdx] : '') || '';
    const number = (numIdx >= 0 ? r[numIdx] : '') || '';
    if (!name && !number) continue;
    const department = (deptIdx >= 0 ? r[deptIdx] : '') || 'General';
    const notes = (notesIdx >= 0 ? r[notesIdx] : '') || '';
    parsed.push({
      id: generateId('dir'),
      name: name || `Extension ${number}`,
      number: number || name,
      department,
      notes: notes || undefined,
    });
  }
  return parsed;
}
