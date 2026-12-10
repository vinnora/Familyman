import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { prettyDate, timeOfDay } from '@/lib/format';
import { splitMentions } from '@/lib/mentions';
import { supabase } from '@/lib/supabase';
import { Avatar } from './ui';

const PAGE = 50;

type ChatMessage = { id: string; sender_id: string | null; body: string; is_system: boolean; created_at: string };

/**
 * A realtime chat over a messages table filtered by one column
 * (family chat: messages.family_id, planning chat: planning_messages.room_id).
 */
export function ChatThread({
  table,
  column,
  value,
  header,
  accent = colors.primary,
  placeholder = 'Message your family…',
  disabled,
  ttlMinutes,
  onActivity,
  keyboardOffset = 90,
}: {
  table: 'messages' | 'planning_messages';
  column: 'family_id' | 'room_id';
  value: string;
  header?: ReactNode;
  accent?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Disappearing messages: hide messages older than this. */
  ttlMinutes?: number | null;
  onActivity?: () => void;
  /** Height above the chat (stack header) for keyboard avoidance. */
  keyboardOffset?: number;
}) {
  const { members, session } = useFamily();
  const myId = session!.user.id;
  const [messages, setMessages] = useState<ChatMessage[]>([]); // newest first (inverted list)
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  // Re-check timers every 30s so messages vanish while the chat is open.
  useEffect(() => {
    if (!ttlMinutes) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [ttlMinutes]);
  const shown = ttlMinutes ? messages.filter((m) => m.is_system || now - new Date(m.created_at).getTime() < ttlMinutes * 60_000) : messages;

  useEffect(() => {
    let alive = true;
    supabase
      .from(table)
      .select('*')
      .eq(column, value)
      .order('created_at', { ascending: false })
      .limit(PAGE)
      .then(({ data }) => {
        if (!alive) return;
        setMessages((data ?? []) as ChatMessage[]);
        setHasMore((data ?? []).length === PAGE);
      });

    const channel = supabase
      .channel(`${table}-${value}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `${column}=eq.${value}` }, (payload) => {
        const m = payload.new as ChatMessage;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [m, ...prev]));
      })
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [table, column, value]);

  async function loadOlder() {
    if (!hasMore || messages.length === 0) return;
    const oldest = messages[messages.length - 1]!.created_at;
    const { data } = await supabase.from(table).select('*').eq(column, value).lt('created_at', oldest).order('created_at', { ascending: false }).limit(PAGE);
    setMessages((prev) => [...prev, ...((data ?? []) as ChatMessage[])]);
    setHasMore((data ?? []).length === PAGE);
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    onActivity?.();
    setSending(true);
    setText('');
    const { data, error } = await supabase
      .from(table)
      .insert({ [column]: value, body, sender_id: myId })
      .select()
      .single();
    setSending(false);
    if (error) {
      setText(body);
      return;
    }
    setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [data as ChatMessage, ...prev]));
  }

  const sender = (uid: string | null) => members.find((m) => m.user_id === uid);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={keyboardOffset}>
      {header}
      <FlatList
        inverted
        data={shown}
        keyExtractor={(m) => m.id}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        contentContainerStyle={{ padding: 12 }}
        renderItem={({ item: m, index }) => {
          const older = shown[index + 1];
          const newDay = !older || older.created_at.slice(0, 10) !== m.created_at.slice(0, 10);
          const day = newDay ? <Text style={{ alignSelf: 'center', color: colors.muted, fontSize: 12, marginVertical: 8 }}>{prettyDate(m.created_at.slice(0, 10))}</Text> : null;
          if (m.is_system) {
            return (
              <View>
                <View style={{ alignSelf: 'center', backgroundColor: '#E9EAF0', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, marginVertical: 4, maxWidth: '90%' }}>
                  <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{m.body}</Text>
                </View>
                {day}
              </View>
            );
          }
          const mine = m.sender_id === myId;
          const who = sender(m.sender_id);
          return (
            <View>
              <View style={{ flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'flex-end', marginVertical: 3 }}>
                {!mine && <Avatar uri={who?.avatar_url} name={who?.name ?? '?'} size={28} />}
                <View
                  style={{
                    maxWidth: '78%',
                    marginHorizontal: 8,
                    backgroundColor: mine ? accent : '#fff',
                    borderRadius: 16,
                    borderBottomRightRadius: mine ? 4 : 16,
                    borderBottomLeftRadius: mine ? 16 : 4,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  {!mine && <Text style={{ fontSize: 12, fontWeight: '700', color: accent, marginBottom: 2 }}>{who?.name ?? 'Former member'}</Text>}
                  <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 15 }}>
                    {splitMentions(m.body, members).map((s, i) => (
                      <Text key={i} style={s.mention ? { fontWeight: '800' } : undefined}>
                        {s.text}
                      </Text>
                    ))}
                  </Text>
                  <Text style={{ color: mine ? 'rgba(255,255,255,0.75)' : colors.muted, fontSize: 10, alignSelf: 'flex-end', marginTop: 2 }}>{timeOfDay(m.created_at)}</Text>
                </View>
              </View>
              {day}
            </View>
          );
        }}
      />
      {!disabled && (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', padding: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
          <TextInput
            value={text}
            onChangeText={(v) => {
              setText(v);
              onActivity?.();
            }}
            placeholder={placeholder}
            placeholderTextColor="#9CA3AF"
            multiline
            style={{ flex: 1, maxHeight: 120, backgroundColor: colors.bg, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 }}
          />
          <Pressable
            onPress={send}
            disabled={!text.trim()}
            style={{ marginLeft: 8, backgroundColor: text.trim() ? accent : colors.border, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="send" size={18} color="#fff" />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
