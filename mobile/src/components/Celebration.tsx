import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { celebrationTitle, kindInfo, occursOn } from '@/lib/events';
import { isoDate } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { FamilyEvent, Wish } from '@/lib/types';
import { Avatar } from './ui';

const CONFETTI = ['🎉', '🎈', '✨', '🎊', '💐', '🥳'];

/** Shown on the home screen when today is a family event; everyone posts wishes. */
export function Celebration() {
  const { family } = useFamily();
  const today = isoDate();

  const { data, reload } = useFocusData<{ events: FamilyEvent[]; wishes: Wish[] }>(
    async () => {
      const { data: ev } = await supabase.from('events').select('*').eq('family_id', family.id).in('kind', ['birthday', 'anniversary', 'festival', 'other']);
      const todays = ((ev ?? []) as FamilyEvent[]).filter((e) => occursOn(e, today));
      if (!todays.length) return { events: [], wishes: [] };
      const { data: w } = await supabase
        .from('wishes')
        .select('*')
        .in(
          'event_id',
          todays.map((e) => e.id),
        )
        .eq('occurs_on', today)
        .order('created_at');
      return { events: todays, wishes: (w ?? []) as Wish[] };
    },
    [family.id, today],
    { events: [], wishes: [] },
  );

  useEffect(() => {
    const ch = supabase
      .channel(`wishes-${family.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wishes', filter: `family_id=eq.${family.id}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family.id]);

  if (!data.events.length) return null;

  return (
    <>
      {data.events.map((e) => (
        <EventCard key={e.id} event={e} wishes={data.wishes.filter((w) => w.event_id === e.id)} onPosted={reload} />
      ))}
    </>
  );
}

function EventCard({ event, wishes, onPosted }: { event: FamilyEvent; wishes: Wish[]; onPosted: () => void }) {
    const { family, me, members, session } = useFamily();
    const today = isoDate();
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const info = kindInfo(event.kind);
    const heroes = event.honoree_member_ids.map((id) => members.find((m) => m.id === id)).filter(Boolean);
    const iAmHero = event.honoree_member_ids.includes(me.id);
    const author = (uid: string | null) => members.find((m) => m.user_id === uid);

    async function post() {
      const body = text.trim();
      if (!body) return;
      setBusy(true);
      const { error } = await supabase.from('wishes').insert({ family_id: family.id, event_id: event.id, occurs_on: today, body, author_id: session!.user.id });
      setBusy(false);
      if (error) return Alert.alert('Could not post', error.message);
      setText('');
      onPosted();
    }

    return (
      <View style={{ backgroundColor: info.color, borderRadius: 20, padding: 16, marginBottom: 14, overflow: 'hidden' }}>
        <Text style={{ fontSize: 22, letterSpacing: 6, textAlign: 'center' }}>{CONFETTI.join(' ')}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 10, gap: -10 }}>
          {heroes.map((h) => (
            <View key={h!.id} style={{ borderWidth: 3, borderColor: '#fff', borderRadius: 40 }}>
              <Avatar uri={h!.avatar_url} name={h!.name} size={68} />
            </View>
          ))}
          {heroes.length === 0 && <Text style={{ fontSize: 48 }}>{info.emoji}</Text>}
        </View>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 10 }}>
          {info.emoji} {celebrationTitle(event, members, today)}
        </Text>
        {iAmHero && <Text style={{ color: '#fff', textAlign: 'center', marginTop: 4, opacity: 0.9 }}>Your family is celebrating you today 💖</Text>}

        <View style={{ backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 14, padding: 12, marginTop: 14 }}>
          <Text style={{ fontWeight: '700', marginBottom: 6 }}>
            Wishes {wishes.length > 0 ? `(${wishes.length})` : ''}
          </Text>
          {wishes.length === 0 && <Text style={{ color: colors.muted, marginBottom: 6 }}>Be the first to wish!</Text>}
          {wishes.map((w) => {
            const a = author(w.author_id);
            return (
              <View key={w.id} style={{ flexDirection: 'row', marginBottom: 8 }}>
                <Avatar uri={a?.avatar_url} name={a?.name ?? '?'} size={28} />
                <View style={{ marginLeft: 8, flex: 1 }}>
                  <Text style={{ fontWeight: '700', fontSize: 13 }}>{a?.name ?? 'Family'}</Text>
                  <Text style={{ fontSize: 15 }}>{w.body}</Text>
                </View>
              </View>
            );
          })}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={iAmHero ? 'Say thanks…' : 'Write your wish…'}
                placeholderTextColor="#9CA3AF"
                maxLength={500}
                style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 }}
              />
              <Pressable onPress={post} disabled={busy || !text.trim()} style={{ marginLeft: 8, backgroundColor: info.color, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 }}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
              </Pressable>
            </View>
        </View>
      </View>
    );
}
