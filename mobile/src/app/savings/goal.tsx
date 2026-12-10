import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Button, Chips, DateField, Field, Loading, Screen } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { isValidDate, toNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { SavingsGoal } from '@/lib/types';

const FAMILY = '__family__';

export default function GoalForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family, members } = useFamily();
  const [loaded, setLoaded] = useState(!id);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [date, setDate] = useState('');
  const [forWhom, setForWhom] = useState<string>(FAMILY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    supabase
      .from('savings_goals')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        const g = data as SavingsGoal | null;
        if (!g) return router.back();
        setName(g.name);
        setTarget(String(g.target_amount));
        setDate(g.target_date ?? '');
        setForWhom(g.member_id ?? FAMILY);
        setLoaded(true);
      });
  }, [id]);

  async function save() {
    if (!name.trim()) return Alert.alert('Name your goal', 'e.g. "Goa trip" or "Emergency fund".');
    const amt = toNumber(target);
    if (!(amt > 0)) return Alert.alert('Enter a target amount');
    if (date && !isValidDate(date)) return Alert.alert('Enter the target date as YYYY-MM-DD');
    setBusy(true);
    const row = { family_id: family.id, name: name.trim(), target_amount: amt, target_date: date || null, member_id: forWhom === FAMILY ? null : forWhom };
    const { error } = id ? await supabase.from('savings_goals').update(row).eq('id', id) : await supabase.from('savings_goals').insert(row);
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    router.back();
  }

  function remove() {
    Alert.alert('Delete this goal?', 'Its deposit and withdrawal history is deleted too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('savings_goals').delete().eq('id', id!);
          if (error) return Alert.alert('Could not delete', error.message);
          router.back();
        },
      },
    ]);
  }

  if (!loaded) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? 'Edit goal' : 'New savings goal' }} />
      <Field label="Goal" value={name} onChangeText={setName} placeholder="Goa trip, new laptop, emergency fund…" />
      <Field label="Target amount" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
      <DateField label="Target date" value={date} onChangeText={setDate} optional />
      <Chips label="For" options={[{ value: FAMILY, label: 'Whole family' }, ...members.map((m) => ({ value: m.id, label: m.name }))]} value={forWhom} onChange={setForWhom} />
      <Button title="Save goal" onPress={save} loading={busy} />
      {id && <Button title="Delete goal" variant="danger" onPress={remove} style={{ marginTop: 10 }} />}
    </Screen>
  );
}
