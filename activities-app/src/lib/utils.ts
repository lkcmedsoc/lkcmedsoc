import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const money = (n: number | null | undefined) =>
  n === null || n === undefined || isNaN(Number(n)) ? '' : '$' + Number(n).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function blank(v: unknown): string | null {
  const s = String(v ?? '').trim();
  return s === '' ? null : s;
}

export function num(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (s === '') return null;
  const n = Number(s.replace(/[$,\s]/g, ''));
  return isNaN(n) ? null : n;
}

/** The standard "can't do that" next step, shared with every app (shared/access-hint.js). */
export const ACCESS_TEXT = 'Ask your group leader to give you access in Records.';
export const ACCESS_URL = 'https://records.lkcmedsoc.com/#/access';
export const withAccessHint = (m: string) => `${m} ${ACCESS_TEXT}`;

/** Turns a database or network error into a sentence a student can act on. */
export function friendly(err: unknown): string {
  const m = (err as { message?: string })?.message || String(err);
  if (/row-level security|permission denied/i.test(m)) return withAccessHint("You don't have permission for that.");
  if (/duplicate key|unique constraint/i.test(m)) return 'That already exists.';
  if (/JWT|not authenticated/i.test(m)) return 'Please sign in again.';
  if (/Failed to fetch|NetworkError/i.test(m)) return "Couldn't reach the server. Check your connection and try again.";
  return m;
}

export function download(name: string, data: BlobPart, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function csv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map((c) => {
    const s = c === null || c === undefined ? '' : String(c);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
}
