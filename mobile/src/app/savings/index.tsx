import { SecretSpot } from '@/components/SecretSpot';
import { router } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Empty, ListRow, Muted, Progress, SectionTitle, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { daysUntil, money, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { SavingsGoal, WalletTxn } from '@/lib/types';

const signed = (t: WalletTxn) => (t.kind === 'deposit' ? 1 : -1) * Number(t.amount);

export default function Savings() {
  const { family, members } = useFamily();
  const cur = family.currency;

  const { data, refreshing, reload } = useFocusData<{ goals: SavingsGoal[]; txns: WalletTxn[] }>(
    async () => {
      const [{ data: g }, { data: t }] = await Promise.all([
        supabase.from('savings_goals').select('*').eq('family_id', family.id).order('created_at'),
        supabase.from('wallet_transactions').select('*').eq('family_id', family.id).order('txn_date', { ascending: false }).order('created_at', { ascending: false }),
      ]);
      return { goals: (g ?? []) as SavingsGoal[], txns: (t ?? []) as WalletTxn[] };
    },
    [family.id],
    { goals: [], txns: [] },
  );

  const walletTxns = data.txns.filter((t) => !t.goal_id);
  const wallet = walletTxns.reduce((s, t) => s + signed(t), 0);
  const saved = (goalId: string) => data.txns.filter((t) => t.goal_id === goalId).reduce((s, t) => s + signed(t), 0);
  const totalSaved = data.goals.reduce((s, g) => s + saved(g.id), 0);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}>
      <Card style={{ backgroundColor: colors.success }}>
        <Text style={{ color: '#D1FAE5', fontWeight: '600' }}>Family wallet</Text>
        <Text style={{ color: '#fff', fontSize: 32, fontWeight: '800', marginVertical: 4 }}>{money(wallet, cur)}</Text>
        <Text style={{ color: '#D1FAE5' }}>Plus {money(totalSaved, cur)} set aside in goals</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Button title="Add money" icon="add" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/savings/txn', params: { kind: 'deposit' } })} />
          <Button title="Take out" icon="remove" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/savings/txn', params: { kind: 'withdraw' } })} />
        </View>
      </Card>

      <SectionTitle action={{ label: '+ New goal', onPress: () => router.push('/savings/goal') }}>Savings goals</SectionTitle>
      {data.goals.length === 0 && (
        <Card>
          <Empty icon="flag-outline" title="No savings goals" text="Plan for a vacation, school fees, a new bike or an emergency fund." />
        </Card>
      )}
      {data.goals.map((g) => {
        const s = saved(g.id);
        const pct = s / Number(g.target_amount);
        const who = members.find((m) => m.id === g.member_id)?.name;
        const left = Math.max(0, Number(g.target_amount) - s);
        const days = g.target_date ? daysUntil(g.target_date) : null;
        const perMonth = days && days > 0 && left > 0 ? left / Math.max(1, days / 30.4) : null;
        return (
          <Card key={g.id} onPress={() => router.push({ pathname: '/savings/goal', params: { id: g.id } })}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontSize: 16, fontWeight: '700' }}>{g.name}</Text>
              <Text style={{ fontWeight: '700', color: pct >= 1 ? colors.success : colors.text }}>{Math.round(pct * 100)}%</Text>
            </View>
            <Muted>
              {money(s, cur)} of {money(g.target_amount, cur)}
              {who ? ` · for ${who}` : ' · family'}
              {g.target_date ? ` · by ${prettyDate(g.target_date)}` : ''}
            </Muted>
            <Progress value={pct} tone={pct >= 1 ? colors.success : colors.primary} />
            {perMonth != null && <Muted style={{ marginTop: 6 }}>Save about {money(Math.ceil(perMonth), cur)}/month to reach it on time.</Muted>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <Button title="Add" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/savings/txn', params: { kind: 'deposit', goalId: g.id } })} />
              <Button title="Withdraw" variant="ghost" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/savings/txn', params: { kind: 'withdraw', goalId: g.id } })} />
            </View>
          </Card>
        );
      })}

      <SectionTitle>Wallet activity</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {data.txns.length === 0 && <Muted style={{ paddingVertical: 12 }}>No activity yet.</Muted>}
        {data.txns.slice(0, 30).map((t) => {
          const goal = data.goals.find((g) => g.id === t.goal_id);
          const who = members.find((m) => m.id === t.member_id)?.name;
          return (
            <ListRow
              key={t.id}
              title={t.note || (t.kind === 'deposit' ? 'Added' : 'Withdrawn')}
              subtitle={[prettyDate(t.txn_date), goal ? `Goal: ${goal.name}` : 'Wallet', who].filter(Boolean).join(' · ')}
              right={
                <Text style={{ fontWeight: '700', color: t.kind === 'deposit' ? colors.success : colors.danger }}>
                  {t.kind === 'deposit' ? '+' : '−'}
                  {money(t.amount, cur)}
                </Text>
              }
            />
          );
        })}
      </Card>
      <SecretSpot place="savings" />
    </ScrollView>
  );
}
