import type { Member } from './types';

/** Short handle used after "@": first name, or full name when first names clash. */
export function handleFor(m: Member, all: Member[]): string {
  const first = m.name.split(/\s+/)[0]!;
  const clash = all.some((o) => o.id !== m.id && o.name.split(/\s+/)[0]!.toLowerCase() === first.toLowerCase());
  return (clash ? m.name : first).replace(/\s+/g, '');
}

/** Member ids mentioned with @handle in the text. */
export function findMentions(text: string, members: Member[]): string[] {
  const lower = text.toLowerCase();
  return members
    .filter((m) => {
      const h = '@' + handleFor(m, members).toLowerCase();
      const i = lower.indexOf(h);
      if (i < 0) return false;
      const after = lower[i + h.length];
      return after === undefined || !/[a-z0-9]/.test(after);
    })
    .map((m) => m.id);
}

/** The partial "@xyz" the user is typing at the end of the text, if any. */
export function activeMentionQuery(text: string): string | null {
  const m = /(^|\s)@([A-Za-z0-9]*)$/.exec(text);
  return m ? m[2]! : null;
}

export type Segment = { text: string; mention?: boolean };

/** Splits text so @mentions of family members can be highlighted. */
export function splitMentions(text: string, members: Member[]): Segment[] {
  const handles = members.map((m) => handleFor(m, members)).sort((a, b) => b.length - a.length);
  if (!handles.length) return [{ text }];
  const re = new RegExp(`(@(?:${handles.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))(?![A-Za-z0-9])`, 'gi');
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], mention: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export const NOTE_COLORS: Record<string, { bg: string; edge: string }> = {
  yellow: { bg: '#FEF9C3', edge: '#FACC15' },
  pink: { bg: '#FCE7F3', edge: '#F472B6' },
  blue: { bg: '#DBEAFE', edge: '#60A5FA' },
  green: { bg: '#DCFCE7', edge: '#4ADE80' },
  orange: { bg: '#FFEDD5', edge: '#FB923C' },
};
