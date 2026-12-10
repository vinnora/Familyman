import { router } from 'expo-router';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { Badge, Button, Card, Empty, Fab, ListRow, Muted, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { FREQUENCIES } from '@/lib/constants';
import { confirmPayBill, monthlyEquivalent } from '@/lib/bills';
import { daysUntil, dueLabel, money, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { syncBillReminders } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import type { Bill } from '@/lib/types';

export default function BillsScreen() {
  const { family, members } = useFamily();
  const cur = family.currency;

  const { data, loading, refreshing, reload } = useFocusData<Bill[]>(
    async () => {
      const { data } = await supabase.from('bills').select('*').eq('family_id', family.id).order('active', { ascending: false }).order('next_due_date');
      const bills = (data ?? []) as Bill[];
      syncBillReminders(bills, cur);
      return bills;
    },
    [family.id],
    [],
  );

  const active = data.filter((b) => b.active);
  const overdue = active.filter((b) => daysUntil(b.next_due_date) < 0);
  const monthly = active.reduce((s, b) => s + monthlyEquivalent(b), 0);
  const freq = (f: string) => FREQUENCIES.find((x) => x.value === f)?.label ?? f;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={data}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}
        ListHeaderComponent={
          active.length ? (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Card style={{ flex: 1 }}>
                <Muted>Recurring per month</Muted>
                <Text style={{ fontSize: 20, fontWeight: '800', marginTop: 2 }}>{money(Math.round(monthly), cur)}</Text>
              </Card>
              <Card style={{ flex: 1 }}>
                <Muted>Overdue</Muted>
                <Text style={{ fontSize: 20, fontWeight: '800', marginTop: 2, color: overdue.length ? '#DC2626' : undefined }}>{overdue.length}</Text>
              </Card>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loading ? undefined : (
            <Empty
              icon="receipt-outline"
              title="No bills yet"
              text="Add mobile & TV recharges, EB bill, credit card, rent, EMIs… We'll remind you a day before each is due."
            />
          )
        }
        renderItem={({ item: b }) => {
          const d = daysUntil(b.next_due_date);
          const who = members.find((m) => m.id === b.assigned_member_id)?.name;
          return (
            <Card style={{ opacity: b.active ? 1 : 0.55 }}>
              <ListRow
                title={b.name}
                subtitle={[b.category, freq(b.frequency), who && `Pays: ${who}`].filter(Boolean).join(' · ')}
                onPress={() => router.push({ pathname: '/bill', params: { id: b.id } })}
                right={<Text style={{ fontWeight: '800', fontSize: 16 }}>{money(b.amount, cur)}</Text>}
              />
              {b.active ? (
                <View style={[styles.row, { justifyContent: 'space-between', marginTop: 4 }]}>
                  <View>
                    <Badge text={dueLabel(b.next_due_date)} tone={d < 0 ? 'danger' : d <= 3 ? 'warning' : 'success'} />
                    <Muted style={{ marginTop: 4 }}>{prettyDate(b.next_due_date)}</Muted>
                  </View>
                  <Button title="Mark paid" icon="checkmark" variant="secondary" onPress={() => confirmPayBill(b, cur, reload)} />
                </View>
              ) : (
                <Muted>Paid · no longer recurring</Muted>
              )}
            </Card>
          );
        }}
      />
      <Fab onPress={() => router.push('/bill')} />
    </View>
  );
}
