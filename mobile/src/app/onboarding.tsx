import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Chips, Field, H1, ListRow, Muted, Screen, SectionTitle, Segmented, styles } from '@/components/ui';
import { useApp } from '@/context/AppContext';
import { colors, RELATIONS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';

type Draft = { name: string; relation: string };
type Preview = { family_id: string; family_name: string; member_id: string | null; member_name: string | null; relation: string | null };

export default function Onboarding() {
  const params = useLocalSearchParams<{ code?: string }>();
  const { profile, refresh, signOut } = useApp();
  const [mode, setMode] = useState<'create' | 'join'>(params.code ? 'join' : 'create');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen>
        <H1>Welcome{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''} 👋</H1>
        <Muted style={{ marginBottom: 16 }}>Set up your family to start tracking expenses, bills and savings together.</Muted>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'create', label: 'Create a family' },
            { value: 'join', label: 'Join with code' },
          ]}
        />
        {mode === 'create' ? <CreateFamily onDone={refresh} /> : <JoinFamily initialCode={params.code ?? ''} onDone={refresh} />}
        <Button title="Sign out" variant="ghost" onPress={signOut} style={{ marginTop: 20 }} />
      </Screen>
    </SafeAreaView>
  );
}

function CreateFamily({ onDone }: { onDone: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<Draft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function submit() {
    if (!name.trim()) return Alert.alert('Give your family a name', 'For example "The Kumar Family".');
    setBusy(true);
    const { error } = await supabase.rpc('create_family', {
      p_name: name.trim(),
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      p_members: drafts.filter((d) => d.name.trim()).map((d) => ({ name: d.name.trim(), relation: d.relation })),
    });
    if (error) {
      setBusy(false);
      return Alert.alert('Could not create family', error.message);
    }
    await onDone();
  }

  return (
    <>
      <Card>
        <Field label="Family name" value={name} onChangeText={setName} placeholder="The Kumar Family" />
        <Muted>You will be the head of the family and its admin. A family chat group is created automatically.</Muted>
      </Card>

      <SectionTitle action={{ label: '+ Add member', onPress: () => setDrafts((d) => [...d, { name: '', relation: 'Spouse' }]) }}>
        Family members
      </SectionTitle>
      {drafts.length === 0 && <Muted style={{ marginBottom: 12 }}>Add your spouse, kids and parents now, or later from the Family screen. Photos can be added later.</Muted>}
      {drafts.map((d, i) => (
        <Card key={i}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={styles.label}>Member {i + 1}</Text>
            <Pressable onPress={() => setDrafts((all) => all.filter((_, j) => j !== i))} hitSlop={10}>
              <Ionicons name="close-circle" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <Field label="Name" value={d.name} onChangeText={(v) => update(i, { name: v })} />
          <Chips label="Relation" options={RELATIONS} value={d.relation} onChange={(v) => update(i, { relation: v })} />
        </Card>
      ))}
      <Button title="Create family" onPress={submit} loading={busy} icon="home" />
    </>
  );
}

function JoinFamily({ initialCode, onDone }: { initialCode: string; onDone: () => Promise<void> }) {
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<Preview[] | null>(null);
  const [claim, setClaim] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function lookUp() {
    if (code.trim().length < 6) return Alert.alert('Enter the invite code your family head shared');
    setBusy(true);
    const { data, error } = await supabase.rpc('preview_invite', { p_code: code.trim() });
    setBusy(false);
    if (error) return Alert.alert('Error', error.message);
    if (!data?.length) return Alert.alert('Invalid code', 'No family found for this code. Check it with your family head.');
    setPreview(data);
    setClaim(null);
  }

  async function join() {
    setBusy(true);
    const { error } = await supabase.rpc('join_family', { p_code: code.trim(), p_claim_member: claim });
    if (error) {
      setBusy(false);
      return Alert.alert('Could not join', error.message);
    }
    await onDone();
  }

  const claimable = (preview ?? []).filter((p) => p.member_id);

  return (
    <>
      <Card>
        <Field
          label="Invite code"
          value={code}
          onChangeText={(v) => {
            setCode(v.toUpperCase());
            setPreview(null);
          }}
          autoCapitalize="characters"
          placeholder="e.g. 7F3A9C2B"
        />
        {!preview && <Button title="Find family" onPress={lookUp} loading={busy} />}
      </Card>

      {preview && (
        <>
          <Card>
            <Muted>You are joining</Muted>
            <Text style={{ fontSize: 20, fontWeight: '700', marginTop: 2 }}>{preview[0]!.family_name}</Text>
          </Card>
          {claimable.length > 0 && (
            <>
              <SectionTitle>Which one is you?</SectionTitle>
              <Card>
                {claimable.map((p) => (
                  <ListRow
                    key={p.member_id}
                    title={p.member_name ?? ''}
                    subtitle={p.relation ?? undefined}
                    onPress={() => setClaim(p.member_id)}
                    right={<Ionicons name={claim === p.member_id ? 'radio-button-on' : 'radio-button-off'} size={22} color={colors.primary} />}
                  />
                ))}
                <ListRow
                  title="I'm not listed"
                  subtitle="Add me as a new member"
                  onPress={() => setClaim(null)}
                  right={<Ionicons name={claim === null ? 'radio-button-on' : 'radio-button-off'} size={22} color={colors.primary} />}
                />
              </Card>
            </>
          )}
          <Button title="Join family" onPress={join} loading={busy} icon="enter" />
        </>
      )}
    </>
  );
}
