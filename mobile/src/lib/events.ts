import type { IconName } from '@/components/ui';
import { isoDate, parseDate } from './format';
import type { EventKind, FamilyEvent, Member } from './types';

export const EVENT_KINDS: { value: EventKind; label: string; icon: IconName; emoji: string; color: string }[] = [
  { value: 'birthday', label: 'Birthday', icon: 'gift', emoji: '🎂', color: '#EC4899' },
  { value: 'anniversary', label: 'Anniversary', icon: 'heart', emoji: '💍', color: '#EF4444' },
  { value: 'relative', label: "Relative's event", icon: 'people', emoji: '🎊', color: '#8B5CF6' },
  { value: 'festival', label: 'Festival', icon: 'sparkles', emoji: '🪔', color: '#F59E0B' },
  { value: 'other', label: 'Other', icon: 'calendar', emoji: '📅', color: '#4F46E5' },
];

export const kindInfo = (k: EventKind) => EVENT_KINDS.find((x) => x.value === k) ?? EVENT_KINDS[4]!;

/** The date this event falls on in a given year (Feb 29 → Feb 28 in non-leap years). */
export function dateInYear(e: FamilyEvent, year: number): string | null {
  const orig = parseDate(e.event_date);
  if (!e.recurs_yearly) return orig.getFullYear() === year ? e.event_date : null;
  const month = orig.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  return isoDate(new Date(year, month, Math.min(orig.getDate(), lastDay)));
}

/** Next occurrence on or after `from` (YYYY-MM-DD), or null for a past one-off event. */
export function nextOccurrence(e: FamilyEvent, from: string = isoDate()): string | null {
  const y = parseDate(from).getFullYear();
  for (const year of [y, y + 1]) {
    const d = dateInYear(e, year);
    if (d && d >= from) return d;
  }
  return null;
}

export function occursOn(e: FamilyEvent, day: string): boolean {
  return dateInYear(e, parseDate(day).getFullYear()) === day;
}

/** "25th" style ordinal for anniversaries/birthdays, or null if not meaningful. */
export function yearsOn(e: FamilyEvent, day: string): number | null {
  if (!e.recurs_yearly || (e.kind !== 'birthday' && e.kind !== 'anniversary')) return null;
  const n = parseDate(day).getFullYear() - parseDate(e.event_date).getFullYear();
  return n > 0 ? n : null;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]!);
}

export function honoreeNames(e: FamilyEvent, members: Member[]): string {
  const names = e.honoree_member_ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean) as string[];
  if (names.length === 0) return e.relative_name ?? '';
  if (names.length === 1) return names[0]!;
  return names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
}

/** The celebration headline shown on the home screen. */
export function celebrationTitle(e: FamilyEvent, members: Member[], day: string): string {
  const who = honoreeNames(e, members);
  const n = yearsOn(e, day);
  if (e.kind === 'birthday') {
    const name = who || e.title.replace(/'s birthday.*$/i, '');
    return `Happy ${n ? ordinal(n) + ' ' : ''}Birthday, ${name}!`;
  }
  if (e.kind === 'anniversary') return `Happy ${n ? ordinal(n) + ' ' : ''}Anniversary${who ? ', ' + who : ''}!`;
  return e.title;
}

/** Days from today to an occurrence (0 = today). */
export function daysAway(day: string): number {
  return Math.round((parseDate(day).getTime() - parseDate(isoDate()).getTime()) / 86400000);
}
