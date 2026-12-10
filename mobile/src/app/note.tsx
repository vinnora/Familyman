import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Avatar, Button, Chips, Muted, Screen, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { activeMentionQuery, findMentions, handleFor, NOTE_COLORS } from '@/lib/mentions';
import { supabase } from '@/lib/supabase';

const KEEP = [
  { value: '12', label: 'Today' },
  { value: '72', label: '3 days' },
  { value: '168', label: '1 week' },
];

export default function NoteForm() {
  const { family, me, members, session } = useFamily();
  const [body, setBody] = useState('');
  const [color, setColor] = useState('yellow');
  const [keep, setKeep] = useState('72');
  const [busy, setBusy] = useState(false);

  const others = members.filter((m) => m.id !== me.id);
  const query = activeMentionQuery(body);
  const suggestions =
    query === null ? [] : others.filter((m) => handleFor(m, members).toLowerCase().startsWith(query.toLowerCase()) || m.name.toLowerCase().includes(query.toLowerCase()));
  const mentioned = findMentions(body, members);

  function insertMention(id: string) {
    const m = members.find((x) => x.id === id)!;
    setBody((b) => b.replace(/@([A-Za-z0-9]*)$/, '') + '@' + handleFor(m, members) + ' ');
  }

  function tapChip(id: string) {
    const m = members.find((x) => x.id === id)!;
    if (mentioned.includes(id)) return;
    setBody((b) => (b && !b.endsWith(' ') ? b + ' ' : b) + '@' + handleFor(m, members) + ' ');
  }

  async function post() {
    const text = body.trim();
    if (!text) return Alert.alert('Write something first');
    setBusy(true);
    const { error } = await supabase.from('notes').insert({
      family_id: family.id,
      author_id: session!.user.id,
      body: text,
      mention_member_ids: findMentions(text, members),
      color,
      expires_at: new Date(Date.now() + Number(keep) * 3600_000).toISOString(),
    });
    setBusy(false);
    if (error) return Alert.alert('Could not post', error.message);
    router.back();
  }

  const c = NOTE_COLORS[color]!;

  return (
    <Screen>
      <Text style={styles.label}>Tag someone</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {others.map((m) => (
          <Pressable key={m.id} onPress={() => tapChip(m.id)} style={[styles.chip, styles.row, mentioned.includes(m.id) && styles.chipActive]}>
            <Avatar uri={m.avatar_url} name={m.name} size={20} />
            <Text style={[styles.chipText, { marginLeft: 6 }, mentioned.includes(m.id) && { color: '#fff' }]}>@{handleFor(m, members)}</Text>
          </Pressable>
        ))}
      </View>

      <View style={{ backgroundColor: c.bg, borderTopWidth: 6, borderTopColor: c.edge, borderRadius: 12, padding: 14, minHeight: 160 }}>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus
          maxLength={500}
          placeholder={'@Mom, I will be late from college today. Catch you later!'}
          placeholderTextColor="#A8A29E"
          style={{ fontSize: 17, color: colors.text, minHeight: 130, textAlignVertical: 'top' }}
        />
      </View>
      {suggestions.length > 0 && (
        <View style={{ backgroundColor: '#fff', borderRadius: 12, marginTop: 6, borderWidth: 1, borderColor: colors.border }}>
          {suggestions.map((m) => (
            <Pressable key={m.id} onPress={() => insertMention(m.id)} style={[styles.row, { padding: 10 }]}>
              <Avatar uri={m.avatar_url} name={m.name} size={28} />
              <Text style={{ marginLeft: 10, fontWeight: '600' }}>{m.name}</Text>
              <Muted style={{ marginLeft: 6 }}>@{handleFor(m, members)}</Muted>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 10, marginVertical: 14 }}>
        {Object.entries(NOTE_COLORS).map(([key, v]) => (
          <Pressable
            key={key}
            onPress={() => setColor(key)}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: v.bg, borderWidth: color === key ? 3 : 1, borderColor: v.edge }}
          />
        ))}
      </View>
      <Chips label="Keep on the board for" options={KEEP} value={keep} onChange={setKeep} />
      <Muted style={{ marginBottom: 10 }}>Everyone in the family can see sticky notes. Tagged people get it highlighted on their home screen.</Muted>
      <Button title="Stick it" icon="pin" onPress={post} loading={busy} />
    </Screen>
  );
}
