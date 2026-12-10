import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { ChatThread } from '@/components/ChatThread';
import { SecretGate } from '@/components/SecretGate';
import { Button, Chips, Empty, Loading, MultiChips, Screen } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { daysAway } from '@/lib/events';
import { prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { lockNow, touch } from '@/lib/secretLock';
import { supabase } from '@/lib/supabase';
import { HIDE_PLACES, placeOf, TIMERS, timerLabel } from '@/lib/constants';
import type { PlanningRoom } from '@/lib/types';

const PINK = '#DB2777';

export default function PlanningRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useFamily();
  const uid = session!.user.id;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: 'Secret plan',
          headerRight: () => (
            <Pressable
              onPress={() => {
                lockNow();
                router.back();
              }}
              hitSlop={10}
            >
              <Text style={{ color: PINK, fontWeight: '700' }}>🔒 Lock</Text>
            </Pressable>
          ),
        }}
      />
      <SecretGate>
        <Room id={id} uid={uid} />
      </SecretGate>
    </View>
  );
}

function Room({ id, uid }: { id: string; uid: string }) {
  const { members } = useFamily();
  const [adding, setAdding] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const { data, loading, reload } = useFocusData<{ room: PlanningRoom | null; userIds: string[] }>(
    async () => {
      const [{ data: room }, { data: pm }] = await Promise.all([
        supabase.from('planning_rooms').select('*').eq('id', id).maybeSingle(),
        supabase.from('planning_room_members').select('user_id').eq('room_id', id),
      ]);
      return { room: room as PlanningRoom | null, userIds: ((pm ?? []) as { user_id: string }[]).map((x) => x.user_id) };
    },
    [id],
    { room: null, userIds: [] },
  );

  if (loading) return <Loading />;
  const room = data.room;
  if (!room) {
    return (
      <Screen>
        <Empty icon="lock-closed-outline" title="This secret chat has closed" text="Planning chats close automatically after their end date." />
      </Screen>
    );
  }

  const hidden = room.honoree_member_ids.map((x) => members.find((m) => m.id === x)?.name).filter(Boolean);
  const inRoom = members.filter((m) => m.user_id && data.userIds.includes(m.user_id));
  const addable = members.filter((m) => m.user_id && !data.userIds.includes(m.user_id) && !room.honoree_member_ids.includes(m.id));
  const d = daysAway(room.ends_on);

  async function add() {
    if (!picked.length) return setAdding(false);
    const { error } = await supabase.rpc('add_planning_members', { p_room: id, p_members: picked });
    if (error) return Alert.alert('Could not add', error.message);
    setPicked([]);
    setAdding(false);
    reload();
  }

  async function setTimer(v: string) {
    setTimerOpen(false);
    const { error } = await supabase.rpc('set_room_disappearing', { p_room: id, p_minutes: v === 'off' ? null : Number(v) });
    if (error) return Alert.alert('Could not change', error.message);
    reload();
  }

  async function setPlace(v: string) {
    setPlaceOpen(false);
    const { error } = await supabase.rpc('set_room_place', { p_room: id, p_place: v });
    if (error) return Alert.alert('Could not change', error.message);
    reload();
  }

  function leave() {
    Alert.alert('Leave this secret chat?', 'You will not be able to see it again unless someone adds you back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('planning_room_members').delete().eq('room_id', id).eq('user_id', uid);
          router.back();
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: room.title }} />
      <ChatThread
        key={String(room.message_ttl_minutes)}
        table="planning_messages"
        column="room_id"
        value={room.id}
        accent={PINK}
        placeholder="Plan the surprise…"
        ttlMinutes={room.message_ttl_minutes}
        onActivity={() => touch(uid)}
        header={
          <View style={{ backgroundColor: '#FDF2F8', padding: 12, marginHorizontal: 12, borderRadius: 12 }}>
            <Text style={{ fontWeight: '700', color: PINK }}>🔒 Hidden from {hidden.join(' & ')}</Text>
            <Text style={{ color: '#831843', marginTop: 2 }}>
              {d === 0 ? 'Last day! ' : `${d} day${d === 1 ? '' : 's'} left. `}Closes and is deleted after {prettyDate(room.ends_on)}.
            </Text>
            <Text onPress={() => setTimerOpen(true)} style={{ color: '#831843', marginTop: 2 }}>
              ⏱ Disappearing messages: <Text style={{ fontWeight: '700', color: PINK }}>{timerLabel(room.message_ttl_minutes)} ›</Text>
            </Text>
            <Text onPress={() => setPlaceOpen(true)} style={{ color: '#831843', marginTop: 2 }}>
              🙈 Hidden in: <Text style={{ fontWeight: '700', color: PINK }}>{HIDE_PLACES.find((p) => p.value === placeOf(room))?.label} ›</Text>
            </Text>
            <Text style={{ color: '#831843', marginTop: 2 }}>
              With: {inRoom.map((m) => m.name).join(', ')}{' '}
              {addable.length > 0 && (
                <Text onPress={() => setAdding(true)} style={{ fontWeight: '700', color: PINK }}>
                  + Add
                </Text>
              )}
              {'  '}
              <Text onPress={leave} style={{ color: '#9D174D' }}>
                Leave
              </Text>
            </Text>
          </View>
        }
      />

      <Modal visible={adding} animationType="slide" transparent onRequestClose={() => setAdding(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.3)' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: 12 }}>Add to the plan</Text>
            <MultiChips options={addable.map((m) => ({ value: m.id, label: m.name }))} value={picked} onChange={setPicked} />
            <Button title="Add" onPress={add} />
            <Button title="Cancel" variant="ghost" onPress={() => setAdding(false)} />
          </View>
        </View>
      </Modal>

      <Modal visible={placeOpen} animationType="slide" transparent onRequestClose={() => setPlaceOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.3)' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: '700' }}>Where should this plan hide?</Text>
            <Text style={{ color: '#6B7280', marginVertical: 8 }}>
              People in the plan open it from a small lock in that place. Nobody else sees anything there.
            </Text>
            <Chips options={HIDE_PLACES} value={placeOf(room)} onChange={setPlace} />
            <Button title="Close" variant="ghost" onPress={() => setPlaceOpen(false)} />
          </View>
        </View>
      </Modal>

      <Modal visible={timerOpen} animationType="slide" transparent onRequestClose={() => setTimerOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.3)' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: '700' }}>Disappearing messages</Text>
            <Text style={{ color: '#6B7280', marginVertical: 8 }}>
              Messages older than this vanish for everyone in the plan, including messages already sent. Useful if someone might look at your phone.
            </Text>
            <Chips options={TIMERS} value={String(room.message_ttl_minutes ?? 'off')} onChange={setTimer} />
            <Button title="Close" variant="ghost" onPress={() => setTimerOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
