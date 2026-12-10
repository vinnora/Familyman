import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert, Pressable, ScrollView, Text } from 'react-native';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { useFocusData } from '@/lib/hooks';
import { NOTE_COLORS, splitMentions } from '@/lib/mentions';
import { supabase } from '@/lib/supabase';
import type { Note } from '@/lib/types';
import { SectionTitle } from './ui';

function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function NotesBoard() {
  const { family, me, members, session } = useFamily();
  const uid = session!.user.id;

  const { data: notes, reload } = useFocusData<Note[]>(
    async () => {
      const { data } = await supabase
        .from('notes')
        .select('*')
        .eq('family_id', family.id)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(30);
      return (data ?? []) as Note[];
    },
    [family.id],
    [],
  );

  // Live updates when someone sticks a new note.
  useEffect(() => {
    const ch = supabase
      .channel(`notes-${family.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes', filter: `family_id=eq.${family.id}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family.id]);

  // Notes for me (not yet acknowledged) first.
  const forMe = (n: Note) => n.mention_member_ids.includes(me.id) && !n.seen_by_member_ids.includes(me.id);
  const sorted = [...notes].sort((a, b) => Number(forMe(b)) - Number(forMe(a)));
  const author = (uid_: string | null) => members.find((m) => m.user_id === uid_);

  async function ack(n: Note) {
    const { error } = await supabase.rpc('ack_note', { p_note: n.id });
    if (error) Alert.alert('Error', error.message);
    reload();
  }

  function remove(n: Note) {
    Alert.alert('Remove this note?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('notes').delete().eq('id', n.id);
          reload();
        },
      },
    ]);
  }

  return (
    <>
      <SectionTitle action={{ label: '+ Note', onPress: () => router.push('/note') }}>Sticky notes</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 6, paddingRight: 16 }}>
        {sorted.length === 0 && (
          <Pressable
            onPress={() => router.push('/note')}
            style={{ width: 220, padding: 14, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border }}
          >
            <Text style={{ fontWeight: '600', color: colors.text }}>Leave a quick note</Text>
            <Text style={{ color: colors.muted, marginTop: 4 }}>“@Son, left your dinner on the dining table.”</Text>
          </Pressable>
        )}
        {sorted.map((n) => {
          const c = NOTE_COLORS[n.color] ?? NOTE_COLORS.yellow!;
          const a = author(n.author_id);
          const mine = n.author_id === uid;
          const highlight = forMe(n);
          const seenBy = n.seen_by_member_ids.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean);
          return (
            <Pressable
              key={n.id}
              onLongPress={() => (mine ? remove(n) : undefined)}
              style={{
                width: 220,
                minHeight: 140,
                backgroundColor: c.bg,
                borderTopWidth: 6,
                borderTopColor: c.edge,
                borderRadius: 10,
                padding: 12,
                transform: [{ rotate: n.id.charCodeAt(0) % 2 ? '-1deg' : '1deg' }],
                borderWidth: highlight ? 2 : 0,
                borderColor: colors.primary,
                shadowColor: '#000',
                shadowOpacity: 0.08,
                shadowRadius: 4,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              }}
            >
              {highlight && <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary, marginBottom: 4 }}>FOR YOU</Text>}
              <Text style={{ fontSize: 15, color: colors.text, flexGrow: 1 }}>
                {splitMentions(n.body, members).map((s, i) => (
                  <Text key={i} style={s.mention ? { fontWeight: '800', color: colors.primary } : undefined}>
                    {s.text}
                  </Text>
                ))}
              </Text>
              <Text style={{ fontSize: 12, color: '#78716C', marginTop: 8 }}>
                — {mine ? 'You' : a?.name ?? 'Someone'}, {ago(n.created_at)}
              </Text>
              {seenBy.length > 0 && <Text style={{ fontSize: 11, color: '#78716C' }}>✓ Seen by {seenBy.join(', ')}</Text>}
              {highlight && (
                <Pressable onPress={() => ack(n)} style={{ marginTop: 8, backgroundColor: '#fff', borderRadius: 8, paddingVertical: 6, alignItems: 'center' }}>
                  <Text style={{ fontWeight: '700', color: colors.primary }}>👍 Got it</Text>
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}
