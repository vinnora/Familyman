import type { Member } from './types';

/**
 * Builds a family tree from members.
 * Explicit links (parent_id / partner_id) win. Where they are empty, links are
 * worked out from each member's relation, which is relative to the family's "Self"
 * (the person who set the family up, normally the head).
 */

/** Generation relative to Self: negative = older. */
const GEN: Record<string, number> = {
  Grandparent: -2, Grandfather: -2, Grandmother: -2,
  Father: -1, Mother: -1, 'Father-in-law': -1, 'Mother-in-law': -1, Uncle: -1, Aunt: -1,
  Self: 0, Spouse: 0, Brother: 0, Sister: 0, 'Brother-in-law': 0, 'Sister-in-law': 0, Cousin: 0,
  Son: 1, Daughter: 1, 'Son-in-law': 1, 'Daughter-in-law': 1, Nephew: 1, Niece: 1,
  Grandson: 2, Granddaughter: 2,
};
const BLOOD = new Set(['Self', 'Son', 'Daughter', 'Brother', 'Sister', 'Father', 'Mother', 'Grandfather', 'Grandmother', 'Grandparent', 'Grandson', 'Granddaughter', 'Uncle', 'Aunt', 'Nephew', 'Niece', 'Cousin']);

export type TreeUnit = {
  /** The person whose parents this unit hangs under (drawn on the left). */
  person: Member;
  partner: Member | null;
  children: TreeUnit[];
  /** Rows below the top of the tree. */
  depth: number;
};

export function buildFamilyTree(members: Member[]): TreeUnit[] {
  if (!members.length) return [];
  const self = members.find((m) => m.relation === 'Self') ?? members.find((m) => m.role === 'head') ?? members[0]!;
  const rel = (m: Member) => (m.id === self.id ? 'Self' : (m.relation ?? 'Other'));
  const byId = new Map(members.map((m) => [m.id, m]));
  const withRel = (...rels: string[]) => members.filter((m) => rels.includes(rel(m)));
  const only = (...rels: string[]) => {
    const list = withRel(...rels);
    return list.length === 1 ? list[0]! : null;
  };
  const first = (...rels: string[]) => {
    for (const r of rels) {
      const m = withRel(r)[0];
      if (m) return m;
    }
    return null;
  };

  // ---- partners: explicit first, then common pairs from relations ----
  const partner = new Map<string, string>();
  for (const m of members) {
    if (m.partner_id && byId.has(m.partner_id) && !partner.has(m.id) && !partner.has(m.partner_id)) {
      partner.set(m.id, m.partner_id);
      partner.set(m.partner_id, m.id);
    }
  }
  const pair = (a: Member | null, b: Member | null) => {
    if (!a || !b || a.id === b.id || partner.has(a.id) || partner.has(b.id)) return;
    // Someone with an explicit partner elsewhere is not re-paired.
    if (a.partner_id || b.partner_id) return;
    partner.set(a.id, b.id);
    partner.set(b.id, a.id);
  };
  pair(self, only('Spouse'));
  pair(only('Father'), only('Mother'));
  pair(only('Grandfather'), only('Grandmother'));
  pair(only('Father-in-law'), only('Mother-in-law'));
  pair(only('Son'), only('Daughter-in-law'));
  pair(only('Daughter'), only('Son-in-law'));
  pair(only('Uncle'), only('Aunt'));

  // ---- parents: explicit first, then from relation ----
  const parentOf = (m: Member): Member | null => {
    if (m.parent_id && byId.has(m.parent_id)) return byId.get(m.parent_id)!;
    switch (rel(m)) {
      case 'Son':
      case 'Daughter':
        return self;
      case 'Grandson':
      case 'Granddaughter': {
        // The only child, or else the only married child.
        const kids = withRel('Son', 'Daughter');
        if (kids.length === 1) return kids[0]!;
        const married = kids.filter((k) => partner.has(k.id));
        return married.length === 1 ? married[0]! : null;
      }
      case 'Self':
      case 'Brother':
      case 'Sister':
        return first('Father', 'Mother');
      case 'Father':
      case 'Uncle':
      case 'Aunt':
        return first('Grandfather', 'Grandmother', 'Grandparent');
      case 'Mother':
        // Mother only gets the grandparents when there is no Father to hang them on.
        return withRel('Father').length ? null : first('Grandfather', 'Grandmother', 'Grandparent');
      case 'Spouse':
        return first('Father-in-law', 'Mother-in-law');
      case 'Nephew':
      case 'Niece':
        return only('Brother', 'Sister');
      case 'Cousin':
        return only('Uncle', 'Aunt');
      default:
        return null;
    }
  };
  const parent = new Map<string, string>();
  for (const m of members) {
    const p = parentOf(m);
    if (p && p.id !== m.id) parent.set(m.id, p.id);
  }

  // ---- couples: the partner with parents in the tree is the anchor ----
  const anchorOf = new Map<string, string>(); // member -> anchor of their unit
  const score = (m: Member) => (parent.has(m.id) ? 4 : 0) + (m.id === self.id ? 2 : 0) + (BLOOD.has(rel(m)) ? 1 : 0);
  for (const m of members) {
    if (anchorOf.has(m.id)) continue;
    const p = partner.get(m.id);
    const other = p ? byId.get(p) : undefined;
    if (!other) {
      anchorOf.set(m.id, m.id);
      continue;
    }
    const a = score(other) > score(m) ? other : m;
    anchorOf.set(m.id, a.id);
    anchorOf.set(other.id, a.id);
  }

  // Children of a unit = anchors whose parent is either person in the unit.
  const kids = new Map<string, Member[]>();
  for (const m of members) {
    if (anchorOf.get(m.id) !== m.id) continue;
    const p = parent.get(m.id);
    if (!p) continue;
    const unit = anchorOf.get(p)!;
    if (unit === m.id) continue;
    kids.set(unit, [...(kids.get(unit) ?? []), m]);
  }
  const byAge = (a: Member, b: Member) => (a.dob ?? '9999').localeCompare(b.dob ?? '9999');

  const placed = new Set<string>();
  const build = (anchor: Member, depth: number): TreeUnit => {
    placed.add(anchor.id);
    const pid = partner.get(anchor.id);
    const children = (kids.get(anchor.id) ?? [])
      .filter((c) => !placed.has(c.id))
      .sort(byAge)
      .map((c) => build(c, depth + 1));
    return { person: anchor, partner: pid && anchorOf.get(pid) === anchor.id ? byId.get(pid)! : null, children, depth };
  };

  // Roots: anchors with no parent (or whose parent chain is broken).
  const anchors = members.filter((m) => anchorOf.get(m.id) === m.id);
  const genOf = (m: Member) => GEN[rel(m)] ?? (partner.get(m.id) ? GEN[rel(byId.get(partner.get(m.id)!)!)] : undefined) ?? 0;
  const rootList = anchors.filter((m) => !parent.has(m.id) || anchorOf.get(parent.get(m.id)!) === m.id);
  const minGen = Math.min(0, ...rootList.map(genOf));
  const roots = rootList
    .sort((a, b) => genOf(a) - genOf(b) || byAge(a, b))
    .map((m) => build(m, genOf(m) - minGen));
  // Anything left over (a loop between explicit and inferred links) becomes its own root.
  for (const m of anchors) if (!placed.has(m.id)) roots.push(build(m, Math.max(0, genOf(m) - minGen)));
  return roots;
}

/** Ids of everyone below this member through explicit "child of" links (to block loops in the picker). */
export function explicitDescendants(members: Member[], id: string): Set<string> {
  const out = new Set<string>();
  const walk = (pid: string) => {
    for (const m of members) if (m.parent_id === pid && !out.has(m.id)) {
      out.add(m.id);
      walk(m.id);
    }
  };
  walk(id);
  return out;
}
