import { SecretSpot } from '@/components/SecretSpot';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Badge, Card, Fab, ListRow, Muted, SectionTitle, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { celebrationTitle, daysAway, kindInfo, nextOccurrence, occursOn, yearsOn, ordinal } from '@/lib/events';
import { isoDate, money, monthName, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { Bill, FamilyEvent } from '@/lib/types';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const pad = (n: number) => String(n).padStart(2, '0');

export default function CalendarScreen() {
  const { family, members } = useFamily();
  const today = isoDate();
  const [ym, setYm] = useState(() => ({ y: new Date().getFullYear(), m: new Date().getMonth() + 1 }));
  const [selected, setSelected] = useState(today);

  const { data, refreshing, reload } = useFocusData<{ events: FamilyEvent[]; bills: Bill[] }>(
    async () => {
      const [{ data: ev }, { data: bl }] = await Promise.all([
        supabase.from('events').select('*').eq('family_id', family.id),
        supabase.from('bills').select('*').eq('family_id', family.id).eq('active', true),
      ]);
      return { events: (ev ?? []) as FamilyEvent[], bills: (bl ?? []) as Bill[] };
    },
    [family.id],
    { events: [], bills: [] },
  );

  const days = useMemo(() => {
    const first = new Date(ym.y, ym.m - 1, 1).getDay();
    const count = new Date(ym.y, ym.m, 0).getDate();
    const cells: (string | null)[] = Array(first).fill(null);
    for (let d = 1; d <= count; d++) cells.push(`${ym.y}-${pad(ym.m)}-${pad(d)}`);
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [ym]);

  const eventsOn = (day: string) => data.events.filter((e) => occursOn(e, day));
  const billsOn = (day: string) => data.bills.filter((b) => b.next_due_date === day);

  const upcoming = useMemo(
    () =>
      data.events
        .map((e) => ({ e, on: nextOccurrence(e, today) }))
        .filter((x): x is { e: FamilyEvent; on: string } => !!x.on && daysAway(x.on) <= 60)
        .sort((a, b) => a.on.localeCompare(b.on)),
    [data.events, today],
  );

  const shift = (d: number) =>
    setYm(({ y, m }) => {
      const date = new Date(y, m - 1 + d, 1);
      return { y: date.getFullYear(), m: date.getMonth() + 1 };
    });

  const selEvents = eventsOn(selected);
  const selBills = billsOn(selected);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}>
        <Card>
          <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
            <Pressable onPress={() => shift(-1)} hitSlop={10}>
              <Ionicons name="chevron-back" size={22} color={colors.primary} />
            </Pressable>
            <Text style={{ fontSize: 17, fontWeight: '700' }}>
              {monthName(ym.m)} {ym.y}
            </Text>
            <Pressable onPress={() => shift(1)} hitSlop={10}>
              <Ionicons name="chevron-forward" size={22} color={colors.primary} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={{ flex: 1, textAlign: 'center', color: colors.muted, fontWeight: '600', fontSize: 12 }}>
                {w}
              </Text>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
            {days.map((day, i) => {
              if (!day) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
              const evs = eventsOn(day);
              const hasBill = billsOn(day).length > 0;
              const isSel = day === selected;
              const isToday = day === today;
              return (
                <Pressable key={i} onPress={() => setSelected(day)} style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSel ? colors.primary : isToday ? colors.primarySoft : 'transparent',
                    }}
                  >
                    <Text style={{ color: isSel ? '#fff' : colors.text, fontWeight: isToday ? '800' : '500' }}>{Number(day.slice(8))}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 1 }}>
                    {evs.slice(0, 3).map((e) => (
                      <View key={e.id} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: kindInfo(e.kind).color }} />
                    ))}
                    {hasBill && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.muted }} />}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <SectionTitle action={{ label: '+ Add', onPress: () => router.push({ pathname: '/event', params: { date: selected } }) }}>
          {selected === today ? 'Today' : prettyDate(selected)}
        </SectionTitle>
        <Card style={{ paddingVertical: 4 }}>
          {selEvents.length === 0 && selBills.length === 0 && <Muted style={{ paddingVertical: 12 }}>Nothing on this day.</Muted>}
          {selEvents.map((e) => (
            <ListRow
              key={e.id}
              title={`${kindInfo(e.kind).emoji}  ${e.kind === 'birthday' || e.kind === 'anniversary' ? celebrationTitle(e, members, selected).replace(/!$/, '') : e.title}`}
              subtitle={[kindInfo(e.kind).label, e.relative_name, e.location].filter(Boolean).join(' · ')}
              onPress={() => router.push({ pathname: '/event', params: { id: e.id } })}
            />
          ))}
          {selBills.map((b) => (
            <ListRow
              key={b.id}
              title={`🧾  ${b.name} due`}
              subtitle={money(b.amount, family.currency)}
              onPress={() => router.push({ pathname: '/bill', params: { id: b.id } })}
            />
          ))}
        </Card>

        <SectionTitle>Coming up (60 days)</SectionTitle>
        <Card style={{ paddingVertical: 4 }}>
          {upcoming.length === 0 && (
            <Muted style={{ paddingVertical: 12 }}>
              No events yet. Add birthdays (set a date of birth on each member), anniversaries and relatives&apos; functions.
            </Muted>
          )}
          {upcoming.map(({ e, on }) => {
            const d = daysAway(on);
            const n = yearsOn(e, on);
            return (
              <ListRow
                key={e.id}
                title={`${kindInfo(e.kind).emoji}  ${e.title}`}
                subtitle={`${prettyDate(on)}${n ? ` · ${ordinal(n)}` : ''}${e.relative_name ? ' · ' + e.relative_name : ''}`}
                onPress={() => router.push({ pathname: '/event', params: { id: e.id } })}
                right={<Badge text={d === 0 ? 'Today 🎉' : d === 1 ? 'Tomorrow' : `${d} days`} tone={d <= 3 ? 'warning' : 'primary'} />}
              />
            );
          })}
        </Card>
        <SecretSpot place="calendar" />
      </ScrollView>
      <Fab onPress={() => router.push({ pathname: '/event', params: { date: selected } })} />
    </View>
  );
}
