import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Field, Muted, PhotoPicker, Screen } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { supabase } from '@/lib/supabase';
import { pickAndUploadPhoto } from '@/lib/upload';

export default function Profile() {
  const { me, profile, session, refresh } = useFamily();
  const [name, setName] = useState(profile?.full_name || me.name);
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [photo, setPhoto] = useState(me.avatar_url ?? profile?.avatar_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  async function choosePhoto() {
    setUploading(true);
    const url = await pickAndUploadPhoto(me.family_id);
    setUploading(false);
    if (url) setPhoto(url);
  }

  async function save() {
    if (!name.trim()) return Alert.alert('Enter your name');
    setBusy(true);
    const [a, b] = await Promise.all([
      supabase.from('profiles').update({ full_name: name.trim(), phone: phone.trim() || null, avatar_url: photo }).eq('id', session!.user.id),
      supabase.from('family_members').update({ name: name.trim(), avatar_url: photo }).eq('id', me.id),
    ]);
    setBusy(false);
    const error = a.error ?? b.error;
    if (error) return Alert.alert('Could not save', error.message);
    await refresh();
    router.back();
  }

  return (
    <Screen>
      <PhotoPicker uri={photo} name={name} onPress={choosePhoto} busy={uploading} />
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Muted style={{ marginBottom: 14 }}>Signed in as {session?.user.email}</Muted>
      <Button title="Save" onPress={save} loading={busy} />
    </Screen>
  );
}
