import { SecretSpot } from '@/components/SecretSpot';
import { router } from 'expo-router';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { Avatar, Badge, Card, Empty, Fab, ListRow, Muted, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { daysUntil, money, monthRange } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { Vehicle } from '@/lib/types';

type Row = Vehicle & { monthFuel: number; monthService: number };

export default function Vehicles() {
  const { family, members } = useFamily();
  const now = new Date();

  const { data, loading, refreshing, reload } = useFocusData<Row[]>(
    async () => {
      const { from, to } = monthRange(now.getFullYear(), now.getMonth() + 1);
      const [{ data: vs }, { data: ex }] = await Promise.all([
        supabase.from('vehicles').select('*').eq('family_id', family.id).order('created_at'),
        supabase.from('expenses').select('vehicle_id, category, amount').eq('family_id', family.id).not('vehicle_id', 'is', null).gte('spent_on', from).lte('spent_on', to),
      ]);
      const costs = (ex ?? []) as { vehicle_id: string; category: string; amount: number }[];
      return ((vs ?? []) as Vehicle[]).map((v) => ({
        ...v,
        monthFuel: costs.filter((c) => c.vehicle_id === v.id && c.category === 'Fuel').reduce((s, c) => s + Number(c.amount), 0),
        monthService: costs.filter((c) => c.vehicle_id === v.id && c.category !== 'Fuel').reduce((s, c) => s + Number(c.amount), 0),
      }));
    },
    [family.id],
    [],
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={data}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}
        ListEmptyComponent={loading ? undefined : <Empty icon="car-sport-outline" title="No vehicles yet" text="Add your two-wheelers and cars to track fuel, service and insurance." />}
        ListFooterComponent={<SecretSpot place="vehicles" />}
        renderItem={({ item: v }) => {
          const owner = members.find((m) => m.id === v.owner_member_id)?.name;
          const alerts = [
            v.insurance_due && daysUntil(v.insurance_due) <= 30 ? 'Insurance due' : null,
            v.service_due && daysUntil(v.service_due) <= 15 ? 'Service due' : null,
          ].filter(Boolean) as string[];
          return (
            <Card onPress={() => router.push({ pathname: '/vehicles/[id]', params: { id: v.id } })}>
              <ListRow
                title={v.name}
                subtitle={[v.kind === 'car' ? 'Car' : 'Two-wheeler', v.reg_number, owner].filter(Boolean).join(' · ')}
                left={<Avatar uri={v.photo_url} name={v.name} icon={v.photo_url ? undefined : v.kind === 'car' ? 'car-sport' : 'bicycle'} />}
                right={<View />}
              />
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <View>
                  <Muted>Fuel this month</Muted>
                  <Text style={{ fontWeight: '700' }}>{money(v.monthFuel, family.currency)}</Text>
                </View>
                <View>
                  <Muted>Service & repairs</Muted>
                  <Text style={{ fontWeight: '700' }}>{money(v.monthService, family.currency)}</Text>
                </View>
              </View>
              {alerts.length > 0 && (
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                  {alerts.map((a) => (
                    <Badge key={a} text={a} tone="warning" />
                  ))}
                </View>
              )}
            </Card>
          );
        }}
      />
      <Fab onPress={() => router.push('/vehicles/edit')} />
    </View>
  );
}
