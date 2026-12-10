import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Button, Card, Chips, DateField, Field, Loading, Muted, Screen, Segmented } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { BILL_CATEGORIES, colors, EXPENSE_CATEGORIES, FREQUENCIES } from '@/lib/constants';
import { dueLabel, isoDate, isValidDate, money, toNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Bill, Expense, Frequency, Scope, Vehicle } from '@/lib/types';

const PERIOD_MONTHS: Record<Frequency, number> = { monthly: 1, bimonthly: 2, quarterly: 3, half_yearly: 6, yearly: 12, once: 0 };
function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y!, m! - 1 + n + 1, 0).getDate();
  return isoDate(new Date(y!, m! - 1 + n, Math.min(d!, last)));
}

type BillMode = 'none' | 'existing' | 'new';

/**
 * Add / edit an expense.
 * Params: id (edit), scope, vehicleId + kind=fuel|maintenance (vehicle log), petId, billId (pay that bill).
 * A family expense can carry a bill: pay an existing bill, or turn it into a new recurring bill.
 */
export default function ExpenseForm() {
  const p = useLocalSearchParams<{ id?: string; scope?: Scope; vehicleId?: string; kind?: 'fuel' | 'maintenance'; petId?: string; billId?: string }>();
  const { family, me, members, pets, session, isAdmin } = useFamily();

  const [loaded, setLoaded] = useState(!p.id);
  const [scope, setScope] = useState<Scope>(p.scope ?? 'family');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(p.kind === 'fuel' ? 'Fuel' : p.kind === 'maintenance' ? 'Vehicle Maintenance' : p.petId ? 'Pets' : 'Groceries');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDate());
  const [memberId, setMemberId] = useState<string | null>(me.id);
  const [vehicleId, setVehicleId] = useState<string | null>(p.vehicleId ?? null);
  const [petId, setPetId] = useState<string | null>(p.petId ?? null);
  const [litres, setLitres] = useState('');
  const [odometer, setOdometer] = useState('');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Bill attachment
  const [bills, setBills] = useState<Bill[]>([]);
  const [billMode, setBillMode] = useState<BillMode>(p.billId ? 'existing' : 'none');
  const [billId, setBillId] = useState<string | null>(p.billId ?? null);
  const [linkedBill, setLinkedBill] = useState<Bill | null>(null);
  const [billCategory, setBillCategory] = useState('Mobile Recharge');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [nextDue, setNextDue] = useState('');
  const [provider, setProvider] = useState('');
  const [accountRef, setAccountRef] = useState('');

  useEffect(() => {
    supabase
      .from('vehicles')
      .select('*')
      .eq('family_id', family.id)
      .order('created_at')
      .then(({ data }) => setVehicles((data ?? []) as Vehicle[]));
    supabase
      .from('bills')
      .select('*')
      .eq('family_id', family.id)
      .order('next_due_date')
      .then(({ data }) => {
        const all = (data ?? []) as Bill[];
        setBills(all.filter((b) => b.active));
        const pre = all.find((b) => b.id === p.billId);
        if (pre) {
          setAmount(String(pre.amount));
          setCategory('Bills & Utilities');
          setNote(pre.name);
          setMemberId(pre.assigned_member_id ?? me.id);
        }
      });
    if (!p.id) return;
    supabase
      .from('expenses')
      .select('*')
      .eq('id', p.id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          Alert.alert('Not found');
          return router.back();
        }
        const e = data as Expense;
        setScope(e.scope);
        setAmount(String(e.amount));
        setCategory(e.category);
        setNote(e.note ?? '');
        setDate(e.spent_on);
        setMemberId(e.member_id);
        setVehicleId(e.vehicle_id);
        setPetId(e.pet_id);
        setLitres(e.litres != null ? String(e.litres) : '');
        setOdometer(e.odometer != null ? String(e.odometer) : '');
        setOwner(e.created_by);
        if (e.bill_id)
          supabase
            .from('bills')
            .select('*')
            .eq('id', e.bill_id)
            .maybeSingle()
            .then(({ data: b }) => setLinkedBill((b as Bill | null) ?? null));
        setLoaded(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, family.id]);

  const canEdit = !p.id || owner === session?.user.id || (scope === 'family' && isAdmin);
  const isVehicleCost = category === 'Fuel' || category === 'Vehicle Maintenance';

  async function save() {
    const amt = toNumber(amount);
    if (!(amt > 0)) return Alert.alert('Enter an amount greater than zero');
    if (!isValidDate(date)) return Alert.alert('Enter the date as YYYY-MM-DD');
    if (isVehicleCost && !vehicleId && vehicles.length > 0) return Alert.alert('Pick the vehicle for this cost');
    const withBill = scope === 'family' && !linkedBill ? billMode : 'none';
    if (withBill === 'existing' && !billId) return Alert.alert('Pick the bill you are paying');
    const due = nextDue || (frequency === 'once' ? '' : addMonths(date, PERIOD_MONTHS[frequency]));
    if (withBill === 'new' && frequency !== 'once' && !isValidDate(due)) return Alert.alert('Enter the next due date as YYYY-MM-DD');
    setBusy(true);
    const row = {
      family_id: family.id,
      scope,
      amount: amt,
      category,
      note: note.trim() || null,
      spent_on: date,
      member_id: memberId,
      vehicle_id: isVehicleCost ? vehicleId : null,
      pet_id: category === 'Pets' ? petId : null,
      litres: category === 'Fuel' && litres ? toNumber(litres) : null,
      odometer: isVehicleCost && odometer ? Math.round(toNumber(odometer)) : null,
    };
    let error: { message: string } | null = null;
    if (p.id) {
      ({ error } = await supabase.from('expenses').update(row).eq('id', p.id));
      if (!error && withBill !== 'none') error = await linkBill(p.id, amt, due);
    } else if (withBill === 'existing') {
      // Paying a bill records the expense and moves the bill to its next due date.
      const res = await supabase.rpc('pay_bill', { p_bill: billId, p_amount: amt, p_paid_on: date });
      error = res.error;
      if (!error) ({ error } = await supabase.from('expenses').update({ category, note: row.note, member_id: memberId }).eq('id', res.data as string));
    } else if (withBill === 'new') {
      const name = note.trim() || billCategory;
      const { data: bill, error: billErr } = await supabase
        .from('bills')
        .insert({ family_id: family.id, name, category: billCategory, provider: provider.trim() || null, account_ref: accountRef.trim() || null, amount: amt, frequency, next_due_date: frequency === 'once' ? date : due, assigned_member_id: memberId, active: frequency !== 'once' })
        .select()
        .single();
      error = billErr;
      if (!error) {
        const ins = await supabase.from('expenses').insert({ ...row, bill_id: bill.id }).select().single();
        error = ins.error;
        if (!error) await supabase.from('bill_payments').insert({ bill_id: bill.id, family_id: family.id, amount: amt, paid_on: date, due_date: date, expense_id: ins.data.id });
      }
    } else {
      ({ error } = await supabase.from('expenses').insert(row));
    }
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    router.back();
  }

  // Attach a bill to an expense that was saved earlier without one.
  async function linkBill(expenseId: string, amt: number, due: string) {
    let bill = bills.find((b) => b.id === billId) ?? null;
    if (billMode === 'new') {
      const res = await supabase
        .from('bills')
        .insert({ family_id: family.id, name: note.trim() || billCategory, category: billCategory, provider: provider.trim() || null, account_ref: accountRef.trim() || null, amount: amt, frequency, next_due_date: frequency === 'once' ? date : due, assigned_member_id: memberId, active: frequency !== 'once' })
        .select()
        .single();
      if (res.error) return res.error;
      bill = res.data as Bill;
    } else if (bill) {
      // Count this as the payment for the bill's current due date and move it on.
      const next = bill.frequency === 'once' ? bill.next_due_date : addMonths(bill.next_due_date, PERIOD_MONTHS[bill.frequency]);
      const upd = await supabase.from('bills').update({ next_due_date: next, active: bill.frequency !== 'once' }).eq('id', bill.id);
      if (upd.error) return upd.error;
    }
    if (!bill) return { message: 'Pick the bill you are paying' };
    const dueDate = billMode === 'new' ? date : bill.next_due_date;
    const { error } = await supabase.from('expenses').update({ bill_id: bill.id }).eq('id', expenseId);
    if (error) return error;
    await supabase.from('bill_payments').insert({ bill_id: bill.id, family_id: family.id, amount: amt, paid_on: date, due_date: dueDate, expense_id: expenseId });
    return null;
  }
  async function unlinkBill() {
    if (!p.id) return;
    const { error } = await supabase.from('expenses').update({ bill_id: null }).eq('id', p.id);
    if (error) return Alert.alert('Could not remove', error.message);
    setLinkedBill(null);
    setBillMode('none');
  }

  function remove() {
    Alert.alert('Delete this expense?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('expenses').delete().eq('id', p.id!);
          if (error) return Alert.alert('Could not delete', error.message);
          router.back();
        },
      },
    ]);
  }

  if (!loaded) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: p.id ? 'Edit expense' : p.kind === 'fuel' ? 'Add fuel' : p.kind === 'maintenance' ? 'Add service cost' : 'Add expense' }} />
      <Segmented
        value={scope}
        onChange={setScope}
        options={[
          { value: 'family', label: 'Family' },
          { value: 'personal', label: '🔒 Only me' },
        ]}
      />
      <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" autoFocus={!p.id} editable={canEdit} />
      <Chips label="Category" options={EXPENSE_CATEGORIES} value={category} onChange={setCategory} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="What was it for?" editable={canEdit} />
      <DateField label="Date" value={date} onChangeText={setDate} />
      <Chips
        label={scope === 'family' ? 'For / paid by' : 'For'}
        options={members.map((m) => ({ value: m.id, label: m.name }))}
        value={memberId}
        onChange={setMemberId}
      />

      {isVehicleCost &&
        (vehicles.length ? (
          <>
            <Chips label="Vehicle" options={vehicles.map((v) => ({ value: v.id, label: v.name }))} value={vehicleId} onChange={setVehicleId} />
            {category === 'Fuel' && <Field label="Litres / kWh (optional)" value={litres} onChangeText={setLitres} keyboardType="decimal-pad" />}
            <Field label="Odometer km (optional)" value={odometer} onChangeText={setOdometer} keyboardType="number-pad" />
          </>
        ) : (
          <Muted style={{ marginBottom: 14 }}>Add a vehicle under More → Vehicles to track fuel and service costs per vehicle.</Muted>
        ))}

      {category === 'Pets' && pets.length > 0 && (
        <Chips label="Pet" options={pets.map((pt) => ({ value: pt.id, label: pt.name }))} value={petId} onChange={setPetId} />
      )}

      {scope === 'family' && p.id && linkedBill && (
        <Card style={{ backgroundColor: '#F9FAFB' }}>
          <Text style={{ fontWeight: '700' }}>🧾 Bill payment: {linkedBill.name}</Text>
          <Muted>Next due {dueLabel(linkedBill.next_due_date).toLowerCase()} · {money(linkedBill.amount, family.currency)}</Muted>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Button title="Open bill" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/bill', params: { id: linkedBill.id } })} />
            {canEdit && <Button title="Remove link" variant="secondary" style={{ flex: 1 }} onPress={unlinkBill} />}
          </View>
        </Card>
      )}

      {scope === 'family' && !linkedBill && canEdit && (
        <Card style={{ borderWidth: 1, borderColor: billMode === 'none' ? 'transparent' : colors.primarySoft }}>
          <Text style={{ fontWeight: '700', marginBottom: 8 }}>🧾 Attach a bill</Text>
          <Segmented
            value={billMode}
            onChange={(m) => {
              setBillMode(m);
              if (m !== 'none') setCategory('Bills & Utilities');
            }}
            options={[
              { value: 'none', label: 'No bill' },
              { value: 'existing', label: 'Pay a bill' },
              { value: 'new', label: 'New recurring' },
            ]}
          />
          {billMode === 'existing' &&
            (bills.length ? (
              <>
                <Chips
                  options={bills.map((b) => ({ value: b.id, label: `${b.name} · ${dueLabel(b.next_due_date).toLowerCase()}` }))}
                  value={billId}
                  onChange={(id) => {
                    setBillId(id);
                    const b = bills.find((x) => x.id === id);
                    if (b) {
                      if (!amount) setAmount(String(b.amount));
                      if (!note) setNote(b.name);
                      if (b.assigned_member_id) setMemberId(b.assigned_member_id);
                    }
                  }}
                />
                <Muted>{p.id ? 'Saving links this expense as the bill’s payment and moves it to its next due date.' : 'Saving marks this bill as paid and moves it to its next due date.'}</Muted>
              </>
            ) : (
              <Muted>No bills yet. Choose “New recurring” to make this one.</Muted>
            ))}
          {billMode === 'new' && (
            <>
              <Chips label="Bill type" options={BILL_CATEGORIES} value={billCategory} onChange={setBillCategory} />
              <Chips label="Repeats" options={FREQUENCIES} value={frequency} onChange={(f) => { setFrequency(f); setNextDue(''); }} />
              {frequency !== 'once' && (
                <DateField label="Next due date" value={nextDue || (isValidDate(date) ? addMonths(date, PERIOD_MONTHS[frequency]) : '')} onChangeText={setNextDue} />
              )}
              <Field label="Provider (optional)" value={provider} onChangeText={setProvider} placeholder="Jio, Tata Play, TNEB, HDFC…" />
              <Field label="Number / account (optional)" value={accountRef} onChangeText={setAccountRef} placeholder="Mobile no., consumer no., card last 4…" />
              <Muted>The note above becomes the bill’s name. You’ll get a reminder a day before each due date.</Muted>
            </>
          )}
          {billMode === 'none' && <Muted>For recharges, EB, credit cards, EMIs and other repeating payments.</Muted>}
        </Card>
      )}
      <View style={{ height: 4 }} />

      {canEdit ? (
        <>
          <Button title="Save" onPress={save} loading={busy} />
          {p.id && <Button title="Delete" variant="danger" onPress={remove} style={{ marginTop: 10 }} />}
        </>
      ) : (
        <Muted>Only the person who added this expense or a family admin can change it.</Muted>
      )}
    </Screen>
  );
}
