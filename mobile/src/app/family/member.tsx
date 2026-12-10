import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Badge, Button, Card, Chips, DateField, Field, Muted, PhotoPicker, Screen, SectionTitle } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { RELATIONS } from '@/lib/constants';
import { explicitDescendants } from '@/lib/familyTree';
import { isValidDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { pickAndUploadPhoto } from '@/lib/upload';

export default function MemberForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family, me, members, refresh, isAdmin } = useFamily();
  const existing = members.find((m) => m.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [relation, setRelation] = useState<string>(existing?.relation ?? 'Son');
  const [dob, setDob] = useState(existing?.dob ?? '');
  const [parentId, setParentId] = useState<string>(existing?.parent_id ?? '');
  const [partnerId, setPartnerId] = useState<string>(existing?.partner_id ?? '');
  const [photo, setPhoto] = useState(existing?.avatar_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  async function choosePhoto() {
    setUploading(true);
    const url = await pickAndUploadPhoto(family.id);
    setUploading(false);
    if (url) setPhoto(url);
  }

  async function save() {
    if (!name.trim()) return Alert.alert('Enter a name');
    if (dob && !isValidDate(dob)) return Alert.alert('Enter the date of birth as YYYY-MM-DD');
    setBusy(true);
    const row = { name: name.trim(), relation, dob: dob || null, avatar_url: photo, parent_id: parentId || null, partner_id: partnerId || null };
    const { error } = existing
      ? await supabase.from('family_members').update(row).eq('id', existing.id)
      : await supabase.from('family_members').insert({ ...row, family_id: family.id });
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    await refresh();
    router.back();
  }

  function confirm(title: string, message: string | undefined, action: () => Promise<{ error: { message: string } | null }>, destructive = false) {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Yes',
        style: destructive ? 'destructive' : 'default',
        onPress: async () => {
          const { error } = await action();
          if (error) return Alert.alert('Something went wrong', error.message);
          await refresh();
          router.back();
        },
      },
    ]);
  }

  const isSelf = existing?.id === me.id;
  const below = existing ? explicitDescendants(members, existing.id) : new Set<string>();
  const others = members.filter((m) => m.id !== existing?.id);
  const auto = { value: '', label: 'Auto (from relation)' };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? existing.name : 'Add member' }} />
      <PhotoPicker uri={photo} name={name || '?'} onPress={choosePhoto} busy={uploading} />
      {existing?.role === 'head' && <Badge text="👑 Head of family · Admin" tone="warning" />}
      {existing?.role === 'admin' && <Badge text="Admin" />}
      <Field label="Name" value={name} onChangeText={setName} style={{ marginTop: 10 }} />
      {!isSelf && <Chips label="Relation" options={RELATIONS} value={relation} onChange={setRelation} />}
      <DateField label="Date of birth" value={dob} onChangeText={setDob} optional />
      <SectionTitle>🌳 Family tree</SectionTitle>
      <Chips
        label="Child of"
        options={[auto, ...others.filter((m) => !below.has(m.id) && m.id !== partnerId).map((m) => ({ value: m.id, label: m.name }))]}
        value={parentId}
        onChange={setParentId}
      />
      <Chips
        label="Partner"
        options={[auto, ...others.filter((m) => m.id !== parentId).map((m) => ({ value: m.id, label: m.name }))]}
        value={partnerId}
        onChange={setPartnerId}
      />
      <Muted style={{ marginBottom: 14 }}>Pick one parent; their partner shows as the other parent. Leave on Auto and the tree uses the relation.</Muted>
      <Button title="Save" onPress={save} loading={busy} />

      {existing && !existing.user_id && (
        <Card style={{ marginTop: 16 }}>
          <Muted>
            {existing.name} isn’t on the app yet. Share the invite code: when they sign up and join, they can pick “{existing.name}” to link this
            profile.
          </Muted>
          <Button title="Invite" variant="secondary" icon="share-social" onPress={() => router.push('/family/invite')} />
        </Card>
      )}

      {isAdmin && existing && !isSelf && (
        <>
          <SectionTitle>Admin</SectionTitle>
          {existing.user_id && existing.role !== 'head' && (
            <Button
              title="Make head of family"
              icon="ribbon"
              variant="secondary"
              onPress={() =>
                confirm(
                  `Make ${existing.name} the head?`,
                  'The head is the main admin. You will stay an admin.',
                  async () => await supabase.rpc('set_family_head', { p_member: existing.id }),
                )
              }
            />
          )}
          {existing.user_id && existing.role === 'member' && (
            <Button
              title="Make admin"
              variant="secondary"
              style={{ marginTop: 10 }}
              onPress={() =>
                confirm('Make admin?', `${existing.name} will be able to remove members, set family budgets and invite people.`, async () =>
                  await supabase.from('family_members').update({ role: 'admin' }).eq('id', existing.id),
                )
              }
            />
          )}
          {existing.role === 'admin' && (
            <Button
              title="Remove admin rights"
              variant="secondary"
              style={{ marginTop: 10 }}
              onPress={() =>
                confirm('Remove admin rights?', undefined, async () =>
                  await supabase.from('family_members').update({ role: 'member' }).eq('id', existing.id),
                )
              }
            />
          )}
          {existing.role !== 'head' && (
            <Button
              title="Remove from family"
              variant="danger"
              style={{ marginTop: 10 }}
              onPress={() =>
                confirm(
                  `Remove ${existing.name}?`,
                  existing.user_id ? 'They will lose access to the family on the app.' : 'Their past expenses stay, without a name.',
                  async () => await supabase.from('family_members').delete().eq('id', existing.id),
                  true,
                )
              }
            />
          )}
        </>
      )}
    </Screen>
  );
}
