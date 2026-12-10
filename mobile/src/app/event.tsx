import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { Button, Card, Chips, DateField, Field, Loading, Muted, MultiChips, Screen, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { daysAway, EVENT_KINDS, nextOccurrence } from '@/lib/events';
import { isoDate, isValidDate, prettyDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { EventKind, FamilyEvent } from '@/lib/types';

export default function EventForm() {
  const p = useLocalSearchParams<{ id?: string; date?: string }>();
  const { family, me, members } = useFamily();
  const [loaded, setLoaded] = useState(!p.id);
  const [existing, setExisting] = useState<FamilyEvent | null>(null);

  const [kind, setKind] = useState<EventKind>('birthday');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(p.date ?? isoDate());
  const [yearly, setYearly] = useState(true);
  const [honorees, setHonorees] = useState<string[]>([]);
  const [relative, setRelative] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!p.id) return;
    supabase
      .from('events')
      .select('*')
      .eq('id', p.id)
      .single()
      .then(({ data }) => {
        const e = data as FamilyEvent | null;
        if (!e) return router.back();
        setExisting(e);
        setKind(e.kind);
        setTitle(e.title);
        setDate(e.event_date);
        setYearly(e.recurs_yearly);
        setHonorees(e.honoree_member_ids);
        setRelative(e.relative_name ?? '');
        setLocation(e.location ?? '');
        setNote(e.note ?? '');
        setLoaded(true);
      });
  }, [p.id]);

  const auto = !!(existing?.source_member_id || existing?.source_pet_id);

  function pickKind(k: EventKind) {
    setKind(k);
    setYearly(k === 'birthday' || k === 'anniversary' || k === 'festival');
  }

  async function save() {
    const name = title.trim() || defaultTitle();
    if (!name) return Alert.alert('Give the event a title');
    if (!isValidDate(date)) return Alert.alert('Enter the date as YYYY-MM-DD');
    setBusy(true);
    const row = {
      family_id: family.id,
      kind,
      title: name,
      event_date: date,
      recurs_yearly: yearly,
      honoree_member_ids: kind === 'relative' ? [] : honorees,
      relative_name: relative.trim() || null,
      location: location.trim() || null,
      note: note.trim() || null,
    };
    const { error } = p.id ? await supabase.from('events').update(row).eq('id', p.id) : await supabase.from('events').insert(row);
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    router.back();
  }

  function defaultTitle() {
    const names = honorees.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean);
    if (kind === 'anniversary' && names.length) return `${names.join(' & ')}'s anniversary`;
    if (kind === 'birthday' && names.length) return `${names[0]}'s birthday`;
    if (kind === 'relative' && relative.trim()) return relative.trim();
    return '';
  }

  function remove() {
    Alert.alert('Delete this event?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('events').delete().eq('id', p.id!);
          if (error) return Alert.alert('Could not delete', error.message);
          router.back();
        },
      },
    ]);
  }

  if (!loaded) return <Loading />;

  const next = existing ? nextOccurrence(existing) : null;
  const iAmHonoree = existing?.honoree_member_ids.includes(me.id);
  const canPlan = existing && next && existing.honoree_member_ids.length > 0 && !iAmHonoree && daysAway(next) <= 90;

  return (
    <Screen>
      <Stack.Screen options={{ title: p.id ? existing?.title ?? 'Event' : 'Add event' }} />

      {canPlan && (
        <Card style={{ backgroundColor: '#FDF2F8' }}>
          <Text style={{ fontWeight: '700', fontSize: 16 }}>🤫 Plan a surprise</Text>
          <Muted style={{ marginVertical: 4 }}>
            Start a secret chat without {existing.honoree_member_ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(' & ')}. It closes
            automatically after {prettyDate(next)}.
          </Muted>
          <Button title="Start secret planning chat" variant="secondary" onPress={() => router.push({ pathname: '/planning/new', params: { eventId: existing.id } })} />
        </Card>
      )}

      {auto ? (
        <Card>
          <Text style={{ fontWeight: '700', fontSize: 16 }}>{existing!.title}</Text>
          <Muted style={{ marginTop: 4 }}>
            {prettyDate(existing!.event_date)}. This birthday comes from the date of birth on the {existing!.source_pet_id ? 'pet' : 'member'}’s profile; edit it
            there.
          </Muted>
          <Button
            title="Open profile"
            variant="secondary"
            style={{ marginTop: 8 }}
            onPress={() =>
              existing!.source_pet_id
                ? router.push({ pathname: '/family/pet', params: { id: existing!.source_pet_id } })
                : router.push({ pathname: '/family/member', params: { id: existing!.source_member_id! } })
            }
          />
        </Card>
      ) : (
        <>
          <Chips label="Type" options={EVENT_KINDS.map((k) => ({ value: k.value, label: `${k.emoji} ${k.label}` }))} value={kind} onChange={pickKind} />
          {kind === 'relative' ? (
            <Field label="Relative / whose event" value={relative} onChangeText={setRelative} placeholder="e.g. Cousin Priya's wedding, Uncle's housewarming" />
          ) : (
            <MultiChips
              label={kind === 'anniversary' ? 'Couple' : kind === 'birthday' ? 'Whose birthday' : 'For (optional)'}
              options={members.map((m) => ({ value: m.id, label: m.name }))}
              value={honorees}
              onChange={setHonorees}
            />
          )}
          <Field label="Title" value={title} onChangeText={setTitle} placeholder={defaultTitle() || 'e.g. Diwali at grandma’s'} />
          <DateField label={kind === 'anniversary' ? 'Wedding date' : kind === 'birthday' ? 'Date of birth' : 'Date'} value={date} onChangeText={setDate} />
          <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 14 }]}>
            <Text style={styles.label}>Repeats every year</Text>
            <Switch value={yearly} onValueChange={setYearly} trackColor={{ true: colors.primary }} />
          </View>
          <Field label="Location (optional)" value={location} onChangeText={setLocation} />
          <Field label="Notes (optional)" value={note} onChangeText={setNote} multiline placeholder="Gift ideas, dress code, travel plans…" />
          <Button title="Save event" onPress={save} loading={busy} />
          {p.id && <Button title="Delete event" variant="danger" onPress={remove} style={{ marginTop: 10 }} />}
        </>
      )}
    </Screen>
  );
}
