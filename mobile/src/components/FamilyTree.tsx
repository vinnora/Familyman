import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar } from '@/components/ui';
import { colors } from '@/lib/constants';
import { buildFamilyTree, type TreeUnit } from '@/lib/familyTree';
import type { Member } from '@/lib/types';

const NODE_W = 88;
const COUPLE_GAP = 14;
const SIB_GAP = 18;
const ROOT_GAP = 28;
const ROW_H = 148;
const AV = 60;
const NODE_H = 110;
const LINE = '#CBD5E1';

/** Draws members as a family tree: couples side by side, children below, eldest on the left. */
export function FamilyTree({ members, meId }: { members: Member[]; meId: string }) {
  const layout = useMemo(() => {
    const roots = buildFamilyTree(members);
    const widths = new Map<TreeUnit, number>();
    const measure = (u: TreeUnit): number => {
      const own = u.partner ? NODE_W * 2 + COUPLE_GAP : NODE_W;
      const kids = u.children.length ? u.children.reduce((s, c) => s + measure(c), 0) + SIB_GAP * (u.children.length - 1) : 0;
      const w = Math.max(own, kids);
      widths.set(u, w);
      return w;
    };
    const total = roots.reduce((s, r) => s + measure(r), 0) + ROOT_GAP * Math.max(0, roots.length - 1);

    const nodes: { m: Member; x: number; y: number }[] = [];
    const lines: { x: number; y: number; w: number; h: number }[] = [];
    const hearts: { x: number; y: number }[] = [];
    let maxDepth = 0;
    // Centre of the left-hand person of a unit placed at `left`.
    const anchorCenter = (u: TreeUnit, left: number) => {
      const cx = left + widths.get(u)! / 2;
      return u.partner ? cx - COUPLE_GAP / 2 - NODE_W / 2 : cx;
    };

    const place = (u: TreeUnit, left: number) => {
      const w = widths.get(u)!;
      const cx = left + w / 2;
      const y = u.depth * ROW_H;
      maxDepth = Math.max(maxDepth, u.depth);
      let dropFrom = y + AV;
      if (u.partner) {
        const lx = cx - COUPLE_GAP / 2 - NODE_W;
        const rx = cx + COUPLE_GAP / 2;
        nodes.push({ m: u.person, x: lx, y }, { m: u.partner, x: rx, y });
        const a = lx + NODE_W / 2 + AV / 2;
        const b = rx + NODE_W / 2 - AV / 2;
        lines.push({ x: a, y: y + AV / 2 - 1, w: b - a, h: 2 });
        hearts.push({ x: cx, y: y + AV / 2 });
        dropFrom = y + AV / 2;
      } else {
        nodes.push({ m: u.person, x: cx - NODE_W / 2, y });
      }
      if (!u.children.length) return;
      const kidsW = u.children.reduce((s, c) => s + widths.get(c)!, 0) + SIB_GAP * (u.children.length - 1);
      let cl = left + (w - kidsW) / 2;
      const childY = (u.depth + 1) * ROW_H;
      const busY = childY - 20;
      const centers: number[] = [];
      for (const c of u.children) {
        centers.push(anchorCenter(c, cl));
        place(c, cl);
        cl += widths.get(c)! + SIB_GAP;
      }
      lines.push({ x: cx - 1, y: dropFrom, w: 2, h: busY - dropFrom });
      const lo = Math.min(cx, ...centers);
      const hi = Math.max(cx, ...centers);
      if (hi > lo) lines.push({ x: lo - 1, y: busY - 1, w: hi - lo + 2, h: 2 });
      for (const c of centers) lines.push({ x: c - 1, y: busY, w: 2, h: childY - busY });
    };

    let left = 0;
    for (const r of roots) {
      place(r, left);
      left += widths.get(r)! + ROOT_GAP;
    }
    return { nodes, lines, hearts, width: total, height: maxDepth * ROW_H + NODE_H };
  }, [members]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 8 }}>
      <View style={{ width: layout.width, height: layout.height }}>
        {layout.lines.map((l, i) => (
          <View key={`l${i}`} style={{ position: 'absolute', left: l.x, top: l.y, width: l.w, height: l.h, backgroundColor: LINE, borderRadius: 1 }} />
        ))}
        {layout.hearts.map((h, i) => (
          <Text key={`h${i}`} style={{ position: 'absolute', left: h.x - 7, top: h.y - 9, fontSize: 12 }}>
            ❤️
          </Text>
        ))}
        {layout.nodes.map(({ m, x, y }) => (
          <Node key={m.id} m={m} x={x} y={y} me={m.id === meId} />
        ))}
      </View>
    </ScrollView>
  );
}

function Node({ m, x, y, me }: { m: Member; x: number; y: number; me: boolean }) {
  const ring = m.role === 'head' ? colors.warning : me ? colors.primary : 'transparent';
  const sub = me ? 'You' : m.relation === 'Self' ? '' : (m.relation ?? '');
  let badge: ReactNode = null;
  if (m.user_id) badge = <View style={{ position: 'absolute', right: 2, bottom: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.success, borderWidth: 2, borderColor: colors.card }} />;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/family/member', params: { id: m.id } })}
      style={({ pressed }) => ({ position: 'absolute', left: x, top: y, width: NODE_W, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}
      accessibilityLabel={[m.name, sub, m.role === 'head' ? 'head of family' : ''].filter(Boolean).join(', ')}
    >
      <View style={{ borderWidth: 2.5, borderColor: ring, borderRadius: AV / 2 + 3, padding: 1 }}>
        <Avatar uri={m.avatar_url} name={m.name} size={AV - 6} />
        {badge}
      </View>
      <Text numberOfLines={1} style={{ fontWeight: '600', fontSize: 13, color: colors.text, marginTop: 4, maxWidth: NODE_W }}>
        {m.role === 'head' ? '👑 ' : ''}
        {m.name}
      </Text>
      {!!sub && (
        <Text numberOfLines={1} style={{ fontSize: 11, color: colors.muted }}>
          {sub}
        </Text>
      )}
    </Pressable>
  );
}
