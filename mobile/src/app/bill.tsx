import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Button, Card, Chips, DateField, Field, ListRow, Loading, Muted, Screen, SectionTitle } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { BILL_CATEGORIES, FREQUENCIES } from '@/lib/constants';
import { confirmPayBill } from '@/lib/bills';
import { isoDate, isValidDate, money, prettyDate, toNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Bill, BillPayment, Frequency } from '@/lib/types';

async function fetchBill(id: string) {
  const [{ data: b }, { data: pays }] = await Promise.all([
    supabase.from('bills').select('*').eq('id', id).single(),
    supabase.from('bill_payments').select('*').eq('bill_id', id).order('paid_on', { ascending: false }).limit(24),
  ]);
  return { b, pays };
}

export default function BillForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family, members } = useFamily();
  const [bill, setBill] = useState<Bill | null>(null);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [loaded, setLoaded] = useState(!id);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Mobile Recharge');
  const [provider, setProvider] = useState('');
  const [accountRef, setAccountRef] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [due, setDue] = useState(isoDate());
  const [assigned, setAssigned] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function apply({ b, pays }: Awaited<ReturnType<typeof fetchBill>>) {
    if (!b) {
      Alert.alert('Bill not found');
      return router.back();
    }
    const x = b as Bill;
    setBill(x);
    setName(x.name);
    setCategory(x.category);
    setProvider(x.provider ?? '');
    setAccountRef(x.account_ref ?? '');
    setAmount(String(x.amount));
    setFrequency(x.frequency);
    setDue(x.next_due_date);
    setAssigned(x.assigned_member_id);
    setPayments((pays ?? []) as BillPayment[]);
    setLoaded(true);
  }

  useEffect(() => {
    if (id) fetchBill(id).then(apply);
     
  }, [id]);

  const load = () => (id ? fetchBill(id).then(apply) : Promise.resolve());

  async function save() {
    if (!name.trim()) return Alert.alert('Give the bill a name', 'e.g. "Jio – Dad\'s phone" or "TNEB house".');
    const amt = toNumber(amount);
    if (!(amt >= 0) || amount.trim() === '') return Alert.alert('Enter the usual amount (you can change it when paying)');
    if (!isValidDate(due)) return Alert.alert('Enter the next due date as YYYY-MM-DD');
    setBusy(true);
    const row = {
      family_id: family.id,
      name: name.trim(),
      category,
      provider: provider.trim() || null,
      account_ref: accountRef.trim() || null,
      amount: amt,
      frequency,
      next_due_date: due,
      assigned_member_id: assigned,
      active: true,
    };
    const { error } = id ? await supabase.from('bills').update(row).eq('id', id) : await supabase.from('bills').insert(row);
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    router.back();
  }

  function remove() {
    Alert.alert('Delete this bill?', 'Past payments stay in your expenses.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('bills').delete().eq('id', id!);
          if (error) return Alert.alert('Could not delete', error.message);
          router.back();
        },
      },
    ]);
  }

  if (!loaded) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? 'Edit bill' : 'Add bill' }} />
      {bill?.active && (
        <Card>
          <Muted>Next due {prettyDate(bill.next_due_date)}</Muted>
          <Text style={{ fontSize: 22, fontWeight: '800', marginVertical: 4 }}>{money(bill.amount, family.currency)}</Text>
          <Button title="Mark as paid" icon="checkmark-circle" onPress={() => confirmPayBill(bill, family.currency, load)} />
          <Button
            title="Pay a different amount…"
            variant="ghost"
            onPress={() => router.push({ pathname: '/expense', params: { billId: bill.id } })}
          />
        </Card>
      )}
      <Chips label="Type" options={BILL_CATEGORIES} value={category} onChange={setCategory} />
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Airtel – Mom's phone" />
      <Field label="Provider (optional)" value={provider} onChangeText={setProvider} placeholder="Jio, Tata Play, TNEB, HDFC…" />
      <Field label="Number / account (optional)" value={accountRef} onChangeText={setAccountRef} placeholder="Mobile no., consumer no., card last 4…" />
      <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" />
      <Chips label="Repeats" options={FREQUENCIES} value={frequency} onChange={setFrequency} />
      <DateField label="Next due date" value={due} onChangeText={setDue} />
      <Chips label="Who pays (optional)" options={members.map((m) => ({ value: m.id, label: m.name }))} value={assigned} onChange={(v) => setAssigned(v === assigned ? null : v)} />
      <Button title="Save bill" onPress={save} loading={busy} />
      {id && <Button title="Delete bill" variant="danger" onPress={remove} style={{ marginTop: 10 }} />}

      {payments.length > 0 && (
        <>
          <SectionTitle>Payment history</SectionTitle>
          <Card>
            {payments.map((pm) => (
              <ListRow
                key={pm.id}
                title={money(pm.amount, family.currency)}
                subtitle={`Paid ${prettyDate(pm.paid_on)} · was due ${prettyDate(pm.due_date)}`}
                right={<View />}
              />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
