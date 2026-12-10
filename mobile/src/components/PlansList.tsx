import { router } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { useFamily } from '@/context/AppContext';
import { HIDE_PLACES, placeOf, timerLabel } from '@/lib/constants';
import { daysAway } from '@/lib/events';
import { prettyDate } from '@/lib/format';
import { lockNow } from '@/lib/secretLock';
import type { PlanningRoom } from '@/lib/types';
import { Badge, Button, Card, Empty, ListRow, Muted } from './ui';

/** List of open secret plans (render it inside <SecretGate>). */
export function PlansList({ rooms, refreshing, onRefresh, onLocked }: { rooms: PlanningRoom[]; refreshing: boolean; onRefresh: () => void; onLocked?: () => void }) {
  const { members } = useFamily();
  return (
    <FlatList
      data={rooms}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      ListHeaderComponent={
        <Card style={{ backgroundColor: '#FDF2F8' }}>
          <Muted>Only people in a plan can see it. Plans lock when you leave the app and close for good after the event day.</Muted>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <Button title="New plan" icon="sparkles" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/planning/new')} />
            <Button
              title="Lock now"
              icon="lock-closed"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                lockNow();
                onLocked?.();
              }}
            />
          </View>
        </Card>
      }
      ListEmptyComponent={<Empty icon="lock-closed-outline" title="No open secret plans" />}
      renderItem={({ item: r }) => {
        const d = daysAway(r.ends_on);
        const hidden = r.honoree_member_ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean);
        const place = HIDE_PLACES.find((p) => p.value === placeOf(r))?.label;
        return (
          <Card style={{ paddingVertical: 4 }}>
            <ListRow
              title={r.title}
              subtitle={[`Hidden from ${hidden.join(' & ') || '—'}`, `closes after ${prettyDate(r.ends_on)}`, r.message_ttl_minutes ? `⏱ ${timerLabel(r.message_ttl_minutes)}` : null, `in ${place}`]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => router.push({ pathname: '/planning/[id]', params: { id: r.id } })}
              right={<Badge text={d === 0 ? 'Last day' : `${d}d left`} tone={d <= 1 ? 'danger' : d <= 7 ? 'warning' : 'primary'} />}
            />
          </Card>
        );
      }}
    />
  );
}
