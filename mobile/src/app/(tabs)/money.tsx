import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, Text, View } from 'react-native';
import { Avatar, Card, Empty, Fab, Progress, styles, type IconName } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { confirmPayBill } from '@/lib/bills';
import { CATEGORY_ICONS, colors } from '@/lib/constants';
import { daysUntil, dueLabel, isoDate, money, monthName, monthRange, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { Bill, Expense } from '@/lib/types';

/** 'all' = whole family, 'mine' = my private expenses, otherwise a member id. */
type Filter = string;

export default function Money() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const { family, members, session } = useFamily();
  const uid = session!.user.id;
  const cur = family.currency;
  const [picked, setPicked] = useState<Filter | null>(null);
  const filter: Filter = picked ?? params.filter ?? 'all';
  const mine = filter === 'mine';
  const [ym, setYm] = useState(() => ({ y: new Date().getFullYear(), m: new Date().getMonth() + 1 }));

  const { data, loading, refreshing, reload } = useFocusData<{ expenses: Expense[]; bills: Bill[] }>(
    async () => {
      const { from, to } = monthRange(ym.y, ym.m);
      let q = supabase.from('expenses').select('*').eq('family_id', family.id).eq('scope', mine ? 'personal' : 'family').gte('spent_on', from).lte('spent_on', to);
      if (mine) q = q.eq('created_by', uid);
      const [{ data: ex }, { data: bl }] = await Promise.all([
        q.order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('bills').select('*').eq('family_id', family.id).eq('active', true).order('next_due_date'),
      ]);
      return { expenses: (ex ?? []) as Expense[], bills: (bl ?? []) as Bill[] };
    },
    [family.id, mine, ym.y, ym.m],
    { expenses: [], bills: [] },
  );

  const shown = filter === 'all' || mine ? data.expenses : data.expenses.filter((e) => e.member_id === filter);
  const total = shown.reduce((s, e) => s + Number(e.amount), 0);
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    shown.forEach((e) => map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [shown]);

  // Group by day: Today / Yesterday / 8 Dec 2026
  const sections = useMemo(() => {
    const today = isoDate();
    const t = new Date();
    const yesterday = isoDate(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1));
    const groups = new Map<string, Expense[]>();
    for (const e of shown) groups.set(e.spent_on, [...(groups.get(e.spent_on) ?? []), e]);
    return [...groups.entries()].map(([d, items]) => ({
      title: d === today ? 'Today' : d === yesterday ? 'Yesterday' : prettyDate(d),
      total: items.reduce((s, e) => s + Number(e.amount), 0),
      data: items,
    }));
  }, [shown]);

  const dueBills = data.bills.filter((b) => daysUntil(b.next_due_date) <= 15 && (filter === 'all' || b.assigned_member_id === filter));
  const isCurrentMonth = ym.y === new Date().getFullYear() && ym.m === new Date().getMonth() + 1;
  const memberName = (id: string | null) => members.find((m) => m.id === id)?.name;
  const shift = (d: number) =>
    setYm(({ y, m }) => {
      const date = new Date(y, m - 1 + d, 1);
      return { y: date.getFullYear(), m: date.getMonth() + 1 };
    });

  const caption = mine ? 'Your private spending · only you can see this' : filter === 'all' ? 'Family spending' : `Spent for ${memberName(filter)}`;

  const header = (
    <View>
      {/* Month switcher */}
      <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>
          {monthName(ym.m)} {ym.y}
        </Text>
        <View style={[styles.row, { gap: 4 }]}>
          <RoundBtn icon="chevron-back" onPress={() => shift(-1)} />
          <RoundBtn icon="chevron-forward" onPress={() => shift(1)} disabled={isCurrentMonth} />
        </View>
      </View>

      {/* One filter row: family · each member · only me */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
        <FilterPill label="Family" icon="people" active={filter === 'all'} onPress={() => setPicked('all')} />
        {members.map((m) => (
          <FilterPill key={m.id} label={m.name} avatar={{ uri: m.avatar_url, name: m.name }} active={filter === m.id} onPress={() => setPicked(m.id)} />
        ))}
        <View style={{ width: 1, backgroundColor: colors.border, marginHorizontal: 2 }} />
        <FilterPill label="Only me" icon="lock-closed" active={mine} onPress={() => setPicked('mine')} tone="private" />
      </ScrollView>

      {/* Summary */}
      <Card style={mine ? { backgroundColor: '#1F2937' } : undefined}>
        <Text style={{ color: mine ? '#D1D5DB' : colors.muted, fontWeight: '600' }}>{caption}</Text>
        <Text style={{ fontSize: 30, fontWeight: '800', marginTop: 2, color: mine ? '#fff' : colors.text }}>{money(total, cur)}</Text>
        {byCategory.map(([cat, amt]) => (
          <View key={cat} style={{ marginTop: 10 }}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontWeight: '500', color: mine ? '#E5E7EB' : colors.text }}>{cat}</Text>
              <Text style={{ color: mine ? '#9CA3AF' : colors.muted }}>{money(amt, cur)}</Text>
            </View>
            <Progress value={amt / Math.max(1, total)} tone={mine ? '#A78BFA' : colors.primary} />
          </View>
        ))}
      </Card>

      {/* Bills due (bills are recurring expenses) */}
      {!mine && isCurrentMonth && dueBills.length > 0 && (
        <>
          <View style={[styles.row, { justifyContent: 'space-between', marginTop: 6, marginBottom: 8 }]}>
            <Text style={styles.section}>Bills due</Text>
            <Pressable onPress={() => router.push('/bills')} hitSlop={8}>
              <Text style={styles.link}>All bills</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 6 }}>
            {dueBills.map((b) => {
              const d = daysUntil(b.next_due_date);
              const tone = d < 0 ? colors.danger : d <= 3 ? colors.warning : colors.success;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => router.push({ pathname: '/bill', params: { id: b.id } })}
                  style={{ width: 170, backgroundColor: '#fff', borderRadius: 14, padding: 12, borderLeftWidth: 4, borderLeftColor: tone }}
                >
                  <Text numberOfLines={1} style={{ fontWeight: '700' }}>
                    {b.name}
                  </Text>
                  <Text style={{ fontSize: 17, fontWeight: '800', marginTop: 2 }}>{money(b.amount, cur)}</Text>
                  <Text style={{ color: tone, fontSize: 12, fontWeight: '600', marginTop: 2 }}>{dueLabel(b.next_due_date)}</Text>
                  <Pressable onPress={() => confirmPayBill(b, cur, reload)} style={{ marginTop: 8, backgroundColor: colors.primarySoft, borderRadius: 8, paddingVertical: 6, alignItems: 'center' }}>
                    <Text style={{ color: colors.primary, fontWeight: '700' }}>Pay</Text>
                  </Pressable>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}
      <View style={{ height: 6 }} />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? undefined : (
            <Empty
              icon="wallet-outline"
              title={mine ? 'No private expenses this month' : 'No expenses this month'}
              text={mine ? 'Expenses you mark “Only me” stay private to you.' : 'Tap + to add one. Anyone in the family can add expenses.'}
            />
          )
        }
        renderSectionHeader={({ section }) => (
          <View style={[styles.row, { justifyContent: 'space-between', marginTop: 12, marginBottom: 6 }]}>
            <Text style={styles.section}>{section.title}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{money(section.total, cur)}</Text>
          </View>
        )}
        renderItem={({ item: e, index, section }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/expense', params: { id: e.id } })}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: pressed ? '#FAFAFA' : '#fff',
              paddingHorizontal: 14,
              paddingVertical: 12,
              borderTopLeftRadius: index === 0 ? 14 : 0,
              borderTopRightRadius: index === 0 ? 14 : 0,
              borderBottomLeftRadius: index === section.data.length - 1 ? 14 : 0,
              borderBottomRightRadius: index === section.data.length - 1 ? 14 : 0,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: '#F3F4F6',
            })}
          >
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={(CATEGORY_ICONS[e.category] ?? 'ellipsis-horizontal') as IconName} size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text numberOfLines={1} style={{ fontWeight: '600', fontSize: 15 }}>
                {e.note || e.category}
              </Text>
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>
                {[e.category, memberName(e.member_id)].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {e.bill_id && (
              <View style={{ backgroundColor: '#F3F4F6', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginRight: 8 }}>
                <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '600' }}>🧾 Bill</Text>
              </View>
            )}
            <Text style={{ fontWeight: '700', fontSize: 15 }}>{money(e.amount, cur)}</Text>
          </Pressable>
        )}
      />
      <Fab onPress={() => router.push({ pathname: '/expense', params: { scope: mine ? 'personal' : 'family' } })} />
    </View>
  );
}

function RoundBtn({ icon, onPress, disabled }: { icon: IconName; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

function FilterPill({
  label,
  active,
  onPress,
  icon,
  avatar,
  tone,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: IconName;
  avatar?: { uri: string | null; name: string };
  tone?: 'private';
}) {
  const activeBg = tone === 'private' ? '#1F2937' : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: avatar ? 4 : 12,
        paddingRight: 12,
        height: 34,
        borderRadius: 17,
        backgroundColor: active ? activeBg : '#fff',
      }}
    >
      {avatar ? <Avatar uri={avatar.uri} name={avatar.name} size={26} /> : icon ? <Ionicons name={icon} size={15} color={active ? '#fff' : colors.text} /> : null}
      <Text style={{ fontWeight: '600', color: active ? '#fff' : colors.text }}>{label}</Text>
    </Pressable>
  );
}

