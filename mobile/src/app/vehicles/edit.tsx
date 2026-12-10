import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Button, Chips, DateField, Field, Loading, PhotoPicker, Screen, Segmented } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { FUEL_TYPES } from '@/lib/constants';
import { isValidDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Vehicle, VehicleKind } from '@/lib/types';
import { pickAndUploadPhoto } from '@/lib/upload';

export default function VehicleForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family, members } = useFamily();
  const [loaded, setLoaded] = useState(!id);
  const [kind, setKind] = useState<VehicleKind>('two_wheeler');
  const [name, setName] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [reg, setReg] = useState('');
  const [fuel, setFuel] = useState('Petrol');
  const [owner, setOwner] = useState<string | null>(null);
  const [insurance, setInsurance] = useState('');
  const [service, setService] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    supabase
      .from('vehicles')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        const v = data as Vehicle | null;
        if (!v) return router.back();
        setKind(v.kind);
        setName(v.name);
        setMake(v.make ?? '');
        setModel(v.model ?? '');
        setReg(v.reg_number ?? '');
        setFuel(v.fuel_type);
        setOwner(v.owner_member_id);
        setInsurance(v.insurance_due ?? '');
        setService(v.service_due ?? '');
        setPhoto(v.photo_url);
        setLoaded(true);
      });
  }, [id]);

  async function choosePhoto() {
    setUploading(true);
    const url = await pickAndUploadPhoto(family.id);
    setUploading(false);
    if (url) setPhoto(url);
  }

  async function save() {
    if (!name.trim()) return Alert.alert('Give the vehicle a name', 'e.g. "Dad\'s Activa" or "Swift".');
    for (const [label, d] of [
      ['insurance', insurance],
      ['service', service],
    ] as const) {
      if (d && !isValidDate(d)) return Alert.alert(`Enter the ${label} due date as YYYY-MM-DD`);
    }
    setBusy(true);
    const row = {
      family_id: family.id,
      kind,
      name: name.trim(),
      make: make.trim() || null,
      model: model.trim() || null,
      reg_number: reg.trim().toUpperCase() || null,
      fuel_type: fuel,
      owner_member_id: owner,
      insurance_due: insurance || null,
      service_due: service || null,
      photo_url: photo,
    };
    const { error } = id ? await supabase.from('vehicles').update(row).eq('id', id) : await supabase.from('vehicles').insert(row);
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    router.back();
  }

  function remove() {
    Alert.alert('Delete this vehicle?', 'Its fuel and service expenses stay in your expense history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('vehicles').delete().eq('id', id!);
          if (error) return Alert.alert('Could not delete', error.message);
          router.dismissTo('/vehicles');
        },
      },
    ]);
  }

  if (!loaded) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? 'Edit vehicle' : 'Add vehicle' }} />
      <PhotoPicker uri={photo} name={name || '?'} icon={photo ? undefined : kind === 'car' ? 'car-sport' : 'bicycle'} onPress={choosePhoto} busy={uploading} />
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'two_wheeler', label: '2 Wheeler' },
          { value: 'car', label: 'Car' },
        ]}
      />
      <Field label="Name" value={name} onChangeText={setName} placeholder={kind === 'car' ? 'Family car' : "Dad's bike"} />
      <Field label="Make (optional)" value={make} onChangeText={setMake} placeholder={kind === 'car' ? 'Maruti, Hyundai, Tata…' : 'Honda, TVS, Bajaj…'} />
      <Field label="Model (optional)" value={model} onChangeText={setModel} />
      <Field label="Registration number (optional)" value={reg} onChangeText={setReg} autoCapitalize="characters" placeholder="TN 01 AB 1234" />
      <Chips label="Fuel" options={FUEL_TYPES} value={fuel} onChange={setFuel} />
      <Chips label="Owner / main rider" options={members.map((m) => ({ value: m.id, label: m.name }))} value={owner} onChange={(v) => setOwner(v === owner ? null : v)} />
      <DateField label="Insurance renewal" value={insurance} onChangeText={setInsurance} optional />
      <DateField label="Next service" value={service} onChangeText={setService} optional />
      <Button title="Save" onPress={save} loading={busy} />
      {id && <Button title="Delete vehicle" variant="danger" onPress={remove} style={{ marginTop: 10 }} />}
    </Screen>
  );
}
