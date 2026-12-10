import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Celebration } from '@/components/Celebration';
import { NotesBoard } from '@/components/NotesBoard';
import { Badge, Card, ListRow, Muted, SectionTitle } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { daysUntil, dueLabel, isoDate, money, monthName, monthRange, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { syncBillReminders } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import type { Bill, Budget, Expense, WalletTxn } from '@/lib/types';

interface Dashboard {
  familySpent: number;
  mySpent: number;
  budget: number | null;
  bills: Bill[];
  recent: Expense[];
  wallet: number;
}

export default function Home() {
  const { family, members, session } = useFamily();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const cur = family.currency;

  const { data, reload, refreshing } = useFocusData<Dashboard | null>(
    async () => {
      const { from, to } = monthRange(year, month);
      const [exp, bud, bills, recent, wallet] = await Promise.all([
        supabase.from('expenses').select('amount, scope, created_by').eq('family_id', family.id).gte('spent_on', from).lte('spent_on', to),
        supabase.from('budgets').select('*').eq('family_id', family.id).eq('scope', 'family').eq('year', year).eq('month', month).is('category', null).maybeSingle(),
        supabase.from('bills').select('*').eq('family_id', family.id).eq('active', true).order('next_due_date'),
        supabase.from('expenses').select('*').eq('family_id', family.id).order('spent_on', { ascending: false }).order('created_at', { ascending: false }).limit(5),
        supabase.from('wallet_transactions').select('kind, amount').eq('family_id', family.id).is('goal_id', null),
      ]);
      const rows = (exp.data ?? []) as Pick<Expense, 'amount' | 'scope' | 'created_by'>[];
      const allBills = (bills.data ?? []) as Bill[];
      syncBillReminders(allBills, cur);
      return {
        familySpent: rows.filter((r) => r.scope === 'family').reduce((s, r) => s + Number(r.amount), 0),
        mySpent: rows.filter((r) => r.scope === 'personal' && r.created_by === session?.user.id).reduce((s, r) => s + Number(r.amount), 0),
        budget: (bud.data as Budget | null)?.amount ?? null,
        bills: allBills.filter((b) => daysUntil(b.next_due_date) <= 10).slice(0, 5),
        recent: (recent.data ?? []) as Expense[],
        wallet: ((wallet.data ?? []) as WalletTxn[]).reduce((s, t) => s + (t.kind === 'deposit' ? 1 : -1) * Number(t.amount), 0),
      };
    },
    [family.id],
    null,
  );

  const memberName = (id: string | null) => members.find((m) => m.id === id)?.name;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}>
      <Celebration />
      <NotesBoard />
      <View style={{ height: 8 }} />

      <Card style={{ backgroundColor: colors.primary }}>
        <Text style={{ color: '#C7D2FE', fontWeight: '600' }}>
          Family spending · {monthName(month)} {year}
        </Text>
        <Text style={{ color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 4 }}>{money(data?.familySpent ?? 0, cur)}</Text>
        {data?.budget != null ? (
          <>
            <View style={{ height: 8, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 4, marginTop: 10, overflow: 'hidden' }}>
              <View
                style={{
                  height: 8,
                  width: `${Math.min(100, (data.familySpent / Math.max(1, data.budget)) * 100)}%`,
                  backgroundColor: data.familySpent > data.budget ? '#FCA5A5' : '#fff',
                }}
              />
            </View>
            <Text style={{ color: '#E0E7FF', marginTop: 6 }}>
              {data.familySpent > data.budget
                ? `${money(data.familySpent - data.budget, cur)} over the ${money(data.budget, cur)} budget`
                : `${money(data.budget - data.familySpent, cur)} left of ${money(data.budget, cur)} budget`}
            </Text>
          </>
        ) : (
          <Pressable onPress={() => router.push('/budget')}>
            <Text style={{ color: '#E0E7FF', marginTop: 6, textDecorationLine: 'underline' }}>Set a monthly budget →</Text>
          </Pressable>
        )}
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={{ flex: 1 }} onPress={() => router.push({ pathname: '/money', params: { filter: 'mine' } })}>
          <Muted>My personal spend</Muted>
          <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 4 }}>{money(data?.mySpent ?? 0, cur)}</Text>
        </Card>
        <Card style={{ flex: 1 }} onPress={() => router.push('/savings')}>
          <Muted>Family wallet</Muted>
          <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 4 }}>{money(data?.wallet ?? 0, cur)}</Text>
        </Card>
      </View>

      <SectionTitle action={{ label: 'All bills', onPress: () => router.push('/bills') }}>Upcoming bills</SectionTitle>
      <Card>
        {data && data.bills.length === 0 && <Muted>No bills due in the next 10 days. 🎉</Muted>}
        {data?.bills.map((b) => {
          const d = daysUntil(b.next_due_date);
          return (
            <ListRow
              key={b.id}
              title={b.name}
              subtitle={`${prettyDate(b.next_due_date)} · ${money(b.amount, cur)}`}
              onPress={() => router.push({ pathname: '/bill', params: { id: b.id } })}
              right={<Badge text={dueLabel(b.next_due_date)} tone={d < 0 ? 'danger' : d <= 2 ? 'warning' : 'primary'} />}
            />
          );
        })}
      </Card>

      <SectionTitle action={{ label: 'See all', onPress: () => router.push('/money') }}>Recent expenses</SectionTitle>
      <Card>
        {data && data.recent.length === 0 && <Muted>No expenses yet. Tap “Expense” above to add one.</Muted>}
        {data?.recent.map((e) => (
          <ListRow
            key={e.id}
            title={e.note || e.category}
            subtitle={`${e.category} · ${e.spent_on === isoDate() ? 'Today' : prettyDate(e.spent_on)}${memberName(e.member_id) ? ' · ' + memberName(e.member_id) : ''}`}
            onPress={() => router.push({ pathname: '/expense', params: { id: e.id } })}
            right={<Text style={{ fontWeight: '700' }}>{money(e.amount, cur)}</Text>}
          />
        ))}
      </Card>
    </ScrollView>
  );
}

