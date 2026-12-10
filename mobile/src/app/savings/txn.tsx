import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Chips, DateField, Field, Screen, Segmented } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { isoDate, isValidDate, toNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';

export default function WalletTxnForm() {
  const p = useLocalSearchParams<{ kind?: 'deposit' | 'withdraw'; goalId?: string }>();
  const { family, me, members } = useFamily();
  const [kind, setKind] = useState<'deposit' | 'withdraw'>(p.kind ?? 'deposit');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDate());
  const [memberId, setMemberId] = useState<string>(me.id);
  const [busy, setBusy] = useState(false);

  async function save() {
    const amt = toNumber(amount);
    if (!(amt > 0)) return Alert.alert('Enter an amount greater than zero');
    if (!isValidDate(date)) return Alert.alert('Enter the date as YYYY-MM-DD');
    setBusy(true);
    const { error } = await supabase.from('wallet_transactions').insert({
      family_id: family.id,
      goal_id: p.goalId ?? null,
      kind,
      amount: amt,
      note: note.trim() || null,
      txn_date: date,
      member_id: memberId,
    });
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: p.goalId ? 'Savings goal' : 'Family wallet' }} />
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'deposit', label: p.goalId ? 'Save money' : 'Add money' },
          { value: 'withdraw', label: 'Take out' },
        ]}
      />
      <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" autoFocus />
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder={kind === 'deposit' ? 'Salary, gift, bonus…' : 'What was it used for?'} />
      <DateField label="Date" value={date} onChangeText={setDate} />
      <Chips label="By" options={members.map((m) => ({ value: m.id, label: m.name }))} value={memberId} onChange={setMemberId} />
      <Button title="Save" onPress={save} loading={busy} />
    </Screen>
  );
}
