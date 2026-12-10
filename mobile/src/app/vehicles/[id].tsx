import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Avatar, Badge, Button, Card, ListRow, Loading, Muted, Screen, SectionTitle, Segmented, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { dueLabel, daysUntil, money, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { Expense, Vehicle } from '@/lib/types';

export default function VehicleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { family, members } = useFamily();
  const cur = family.currency;
  const [tab, setTab] = useState<'all' | 'fuel' | 'service'>('all');

  const { data, loading } = useFocusData<{ v: Vehicle | null; logs: Expense[] }>(
    async () => {
      const [{ data: v }, { data: logs }] = await Promise.all([
        supabase.from('vehicles').select('*').eq('id', id).maybeSingle(),
        supabase.from('expenses').select('*').eq('vehicle_id', id).order('spent_on', { ascending: false }).limit(200),
      ]);
      return { v: v as Vehicle | null, logs: (logs ?? []) as Expense[] };
    },
    [id],
    { v: null, logs: [] },
  );

  const stats = useMemo(() => {
    const year = String(new Date().getFullYear());
    const thisYear = data.logs.filter((l) => l.spent_on.startsWith(year));
    const fuel = thisYear.filter((l) => l.category === 'Fuel');
    const fuelCost = fuel.reduce((s, l) => s + Number(l.amount), 0);
    const service = thisYear.filter((l) => l.category !== 'Fuel').reduce((s, l) => s + Number(l.amount), 0);
    // Mileage: distance between first and last odometer readings of fuel fills / litres after the first fill.
    const fills = data.logs.filter((l) => l.category === 'Fuel' && l.odometer != null && l.litres != null).sort((a, b) => a.odometer! - b.odometer!);
    let mileage: number | null = null;
    if (fills.length >= 2) {
      const km = fills[fills.length - 1]!.odometer! - fills[0]!.odometer!;
      const litres = fills.slice(1).reduce((s, l) => s + Number(l.litres), 0);
      if (km > 0 && litres > 0) mileage = km / litres;
    }
    return { fuelCost, service, mileage, total: fuelCost + service };
  }, [data.logs]);

  if (loading) return <Loading />;
  const v = data.v;
  if (!v) return <Muted style={{ padding: 16 }}>Vehicle not found.</Muted>;

  const owner = members.find((m) => m.id === v.owner_member_id)?.name;
  const shown = data.logs.filter((l) => (tab === 'all' ? true : tab === 'fuel' ? l.category === 'Fuel' : l.category !== 'Fuel'));

  return (
    <Screen>
      <Stack.Screen options={{ title: v.name, headerRight: () => <Text onPress={() => router.push({ pathname: '/vehicles/edit', params: { id: v.id } })} style={{ color: '#4F46E5', fontWeight: '600' }}>Edit</Text> }} />
      <Card>
        <View style={styles.row}>
          <Avatar uri={v.photo_url} name={v.name} icon={v.photo_url ? undefined : v.kind === 'car' ? 'car-sport' : 'bicycle'} size={64} />
          <View style={{ marginLeft: 12, flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '700' }}>{[v.make, v.model].filter(Boolean).join(' ') || v.name}</Text>
            <Muted>{[v.reg_number, v.fuel_type, owner].filter(Boolean).join(' · ')}</Muted>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {v.insurance_due && <Badge text={`Insurance: ${dueLabel(v.insurance_due)}`} tone={daysUntil(v.insurance_due) <= 30 ? 'warning' : 'success'} />}
          {v.service_due && <Badge text={`Service: ${dueLabel(v.service_due)}`} tone={daysUntil(v.service_due) <= 15 ? 'warning' : 'success'} />}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={{ flex: 1 }}>
          <Muted>Fuel ({new Date().getFullYear()})</Muted>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>{money(stats.fuelCost, cur)}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>Maintenance</Muted>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>{money(stats.service, cur)}</Text>
        </Card>
      </View>
      {stats.mileage != null && (
        <Card>
          <Muted>Average mileage (from fuel fills with odometer + litres)</Muted>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>
            {stats.mileage.toFixed(1)} km/{v.fuel_type === 'Electric' ? 'kWh' : 'L'}
          </Text>
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Add fuel" icon="speedometer" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/expense', params: { vehicleId: v.id, kind: 'fuel' } })} />
        <Button title="Add service" icon="construct" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/expense', params: { vehicleId: v.id, kind: 'maintenance' } })} />
      </View>

      <SectionTitle>History</SectionTitle>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'all', label: 'All' },
          { value: 'fuel', label: 'Fuel' },
          { value: 'service', label: 'Maintenance' },
        ]}
      />
      <Card style={{ paddingVertical: 4 }}>
        {shown.length === 0 && <Muted style={{ paddingVertical: 12 }}>Nothing logged yet.</Muted>}
        {shown.map((l) => (
          <ListRow
            key={l.id}
            title={l.note || l.category}
            subtitle={[prettyDate(l.spent_on), l.litres != null && `${l.litres} L`, l.odometer != null && `${l.odometer} km`].filter(Boolean).join(' · ')}
            onPress={() => router.push({ pathname: '/expense', params: { id: l.id } })}
            right={<Text style={{ fontWeight: '700' }}>{money(l.amount, cur)}</Text>}
          />
        ))}
      </Card>
    </Screen>
  );
}
