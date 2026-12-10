import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Text } from 'react-native';
import { Button, Card, Chips, DateField, Field, Muted, MultiChips, Screen, SectionTitle } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { HIDE_PLACES, TIMERS } from '@/lib/constants';
import { daysAway, kindInfo, nextOccurrence } from '@/lib/events';
import { isoDate, isValidDate, prettyDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { FamilyEvent, HidePlace } from '@/lib/types';

const CUSTOM = '__custom__';
const MAX_DAYS = 90;

export default function NewPlan() {
  const p = useLocalSearchParams<{ eventId?: string }>();
  const { family, me, members } = useFamily();
  const [eventId, setEventId] = useState<string>(p.eventId ?? '');
  const [title, setTitle] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [honorees, setHonorees] = useState<string[]>([]);
  const [invitees, setInvitees] = useState<string[]>([]);
  const [timer, setTimer] = useState('1440');
  const [place, setPlace] = useState<HidePlace>('calendar');
  const [busy, setBusy] = useState(false);

  // Upcoming events (≤ 90 days) that celebrate someone other than me.
  const { data: events } = useFocusData<{ e: FamilyEvent; on: string }[]>(
    async () => {
      const { data } = await supabase.from('events').select('*').eq('family_id', family.id);
      return ((data ?? []) as FamilyEvent[])
        .map((e) => ({ e, on: nextOccurrence(e) }))
        .filter((x): x is { e: FamilyEvent; on: string } => !!x.on && daysAway(x.on) <= MAX_DAYS && x.e.honoree_member_ids.length > 0 && !x.e.honoree_member_ids.includes(me.id))
        .sort((a, b) => a.on.localeCompare(b.on));
    },
    [family.id],
    [],
  );

  const selected = events.find((x) => x.e.id === eventId);
  const custom = eventId === CUSTOM || (!selected && eventId === '');
  const hidden = selected ? selected.e.honoree_member_ids : honorees;
  const lastDay = selected?.on;
  const effectiveEnd = endsOn || lastDay || '';

  const candidates = useMemo(() => members.filter((m) => m.user_id && m.id !== me.id), [members, me.id]);

  function chooseEvent(id: string) {
    setEventId(id);
    const ev = events.find((x) => x.e.id === id);
    if (ev) {
      setTitle(`${kindInfo(ev.e.kind).emoji} ${ev.e.title} surprise`);
      setEndsOn(ev.on);
      setInvitees((cur) => cur.filter((x) => !ev.e.honoree_member_ids.includes(x)));
    } else {
      setEndsOn('');
    }
  }

  async function create() {
    if (!title.trim()) return Alert.alert('Name the plan', 'e.g. "Mom’s 50th surprise party"');
    if (!hidden.length) return Alert.alert('Who is the surprise for?', 'Pick the person (or couple) who must not see this chat.');
    if (hidden.includes(me.id)) return Alert.alert("You can't plan your own surprise 🙂");
    if (!isValidDate(effectiveEnd)) return Alert.alert('Pick the date this chat closes (YYYY-MM-DD)');
    const d = daysAway(effectiveEnd);
    if (d < 0) return Alert.alert('The end date must be today or later');
    if (d > MAX_DAYS) return Alert.alert(`Secret chats can last at most ${MAX_DAYS} days`);
    if (lastDay && effectiveEnd > lastDay) return Alert.alert('Too late', `This chat must close by the event day (${prettyDate(lastDay)}).`);
    if (!invitees.length) return Alert.alert('Add at least one person to plan with');
    setBusy(true);
    const { data, error } = await supabase.rpc('create_planning_room', {
      p_title: title.trim(),
      p_ends_on: effectiveEnd,
      p_event: selected ? selected.e.id : null,
      p_honorees: hidden,
      p_members: invitees.filter((i) => !hidden.includes(i)),
    });
    setBusy(false);
    if (error) return Alert.alert('Could not create', error.message);
    if (timer !== 'off') await supabase.rpc('set_room_disappearing', { p_room: data, p_minutes: Number(timer) });
    if (place !== 'calendar') await supabase.rpc('set_room_place', { p_room: data, p_place: place });
    router.replace({ pathname: '/planning/[id]', params: { id: data as string } });
  }

  return (
    <Screen>
      <Card style={{ backgroundColor: '#FDF2F8' }}>
        <Muted>
          🤫 Secret chats are only for planning events. The person being celebrated can’t see them, and every secret chat closes and is deleted after its
          end date, so no hidden groups stay around in the family.
        </Muted>
      </Card>

      <Chips
        label="What are you planning for?"
        options={[...events.map((x) => ({ value: x.e.id, label: `${kindInfo(x.e.kind).emoji} ${x.e.title} · ${prettyDate(x.on)}` })), { value: CUSTOM, label: '✏️ Something else' }]}
        value={eventId || (events.length ? null : CUSTOM)}
        onChange={chooseEvent}
      />

      <Field label="Plan name" value={title} onChangeText={setTitle} placeholder="Mom’s 50th surprise party" />

      {custom && (
        <MultiChips
          label="Keep it secret from"
          options={members.filter((m) => m.id !== me.id).map((m) => ({ value: m.id, label: m.name }))}
          value={honorees}
          onChange={(v) => {
            setHonorees(v);
            setInvitees((cur) => cur.filter((x) => !v.includes(x)));
          }}
        />
      )}

      <DateField label={lastDay ? `Chat closes after (latest ${prettyDate(lastDay)})` : 'Chat closes after (the event date)'} value={endsOn} onChangeText={setEndsOn} />
      {effectiveEnd && isValidDate(effectiveEnd) && effectiveEnd >= isoDate() && (
        <Muted style={{ marginTop: -8, marginBottom: 12 }}>Open for {daysAway(effectiveEnd) + 1} day(s). It disappears for everyone after {prettyDate(effectiveEnd)}.</Muted>
      )}

      <SectionTitle>Plan with</SectionTitle>
      {candidates.length === 0 ? (
        <Muted>Nobody else has joined the app yet. Invite your family first from More → Invite.</Muted>
      ) : (
        <MultiChips
          options={candidates.map((m) => ({ value: m.id, label: hidden.includes(m.id) ? `${m.name} (hidden)` : m.name, disabled: hidden.includes(m.id) }))}
          value={invitees}
          onChange={setInvitees}
        />
      )}
      {hidden.length > 0 && (
        <Text style={{ marginBottom: 12, color: '#BE185D' }}>
          🔒 {hidden.map((id) => members.find((m) => m.id === id)?.name).join(' & ')} will not see this chat.
        </Text>
      )}
      <Chips label="🙈 Hide it in" options={HIDE_PLACES} value={place} onChange={setPlace} />
      <Muted style={{ marginTop: -8, marginBottom: 12 }}>
        Only people in the plan will find it: {HIDE_PLACES.find((x) => x.value === place)!.hint}. Everyone else sees nothing.
      </Muted>
      <Chips label="⏱ Disappearing messages" options={TIMERS} value={timer} onChange={setTimer} />
      <Muted style={{ marginTop: -8, marginBottom: 12 }}>Messages vanish after this time. You will also set a PIN to open secret plans.</Muted>
      <Button title="Start secret chat" icon="lock-closed" onPress={create} loading={busy} />
    </Screen>
  );
}
