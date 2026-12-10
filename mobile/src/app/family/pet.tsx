import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Chips, DateField, Field, PhotoPicker, Screen } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { PET_SPECIES } from '@/lib/constants';
import { isValidDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { pickAndUploadPhoto } from '@/lib/upload';

export default function PetForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family, pets, refresh } = useFamily();
  const existing = pets.find((p) => p.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [species, setSpecies] = useState(existing?.species ?? 'Dog');
  const [breed, setBreed] = useState(existing?.breed ?? '');
  const [dob, setDob] = useState(existing?.dob ?? '');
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
    if (!name.trim()) return Alert.alert("Enter your pet's name");
    if (dob && !isValidDate(dob)) return Alert.alert('Enter the birthday as YYYY-MM-DD');
    setBusy(true);
    const row = { name: name.trim(), species, breed: breed.trim() || null, dob: dob || null, avatar_url: photo };
    const { error } = existing
      ? await supabase.from('pets').update(row).eq('id', existing.id)
      : await supabase.from('pets').insert({ ...row, family_id: family.id });
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    await refresh();
    router.back();
  }

  function remove() {
    Alert.alert(`Remove ${existing!.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('pets').delete().eq('id', existing!.id);
          if (error) return Alert.alert('Could not remove', error.message);
          await refresh();
          router.back();
        },
      },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? existing.name : 'Add pet' }} />
      <PhotoPicker uri={photo} name={name || '?'} icon={photo ? undefined : 'paw'} onPress={choosePhoto} busy={uploading} />
      <Field label="Name" value={name} onChangeText={setName} />
      <Chips label="Species" options={PET_SPECIES} value={species} onChange={setSpecies} />
      <Field label="Breed (optional)" value={breed} onChangeText={setBreed} />
      <DateField label="Birthday" value={dob} onChangeText={setDob} optional />
      <Button title="Save" onPress={save} loading={busy} />
      {existing && (
        <>
          <Button
            title="Add pet expense"
            variant="secondary"
            icon="wallet"
            style={{ marginTop: 10 }}
            onPress={() => router.push({ pathname: '/expense', params: { petId: existing.id } })}
          />
          <Button title="Remove pet" variant="danger" onPress={remove} style={{ marginTop: 10 }} />
        </>
      )}
    </Screen>
  );
}
