import { SecretSpot } from '@/components/SecretSpot';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Button, Card, Field, ListRow, Muted, Progress, Screen, SectionTitle, Segmented, styles } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors, EXPENSE_CATEGORIES } from '@/lib/constants';
import { money, monthName, monthRange, toNumber } from '@/lib/format';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { Budget, Scope } from '@/lib/types';

type Period = 'monthly' | 'yearly';
const OVERALL = '__overall__';

export default function BudgetPlanner() {
  const { family, session, isAdmin } = useFamily();
  const uid = session!.user.id;
  const cur = family.currency;
  const [period, setPeriod] = useState<Period>('monthly');
  const [scope, setScope] = useState<Scope>('family');
  const [ym, setYm] = useState(() => ({ y: new Date().getFullYear(), m: new Date().getMonth() + 1 }));
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const canEdit = scope === 'personal' || isAdmin;

  const fetchBudgets = (y: number, m: number | null) => {
    let q = supabase.from('budgets').select('*').eq('family_id', family.id).eq('scope', scope).eq('year', y);
    q = m == null ? q.is('month', null) : q.eq('month', m);
    if (scope === 'personal') q = q.eq('created_by', uid);
    return q;
  };

  const { data, reload } = useFocusData<{ budgets: Budget[]; spent: Record<string, number> }>(
    async () => {
      const range = period === 'monthly' ? monthRange(ym.y, ym.m) : { from: `${ym.y}-01-01`, to: `${ym.y}-12-31` };
      let eq = supabase.from('expenses').select('category, amount').eq('family_id', family.id).eq('scope', scope).gte('spent_on', range.from).lte('spent_on', range.to);
      if (scope === 'personal') eq = eq.eq('created_by', uid);
      const [{ data: b }, { data: e }] = await Promise.all([fetchBudgets(ym.y, period === 'monthly' ? ym.m : null), eq]);
      const spent: Record<string, number> = { [OVERALL]: 0 };
      for (const row of (e ?? []) as { category: string; amount: number }[]) {
        spent[row.category] = (spent[row.category] ?? 0) + Number(row.amount);
        spent[OVERALL] += Number(row.amount);
      }
      return { budgets: (b ?? []) as Budget[], spent };
    },
    [family.id, period, scope, ym.y, ym.m],
    { budgets: [], spent: {} },
  );

  const budgetFor = (cat: string) => data.budgets.find((b) => (cat === OVERALL ? b.category == null : b.category === cat));

  function startEdit(cat: string) {
    if (!canEdit) return Alert.alert('Admins only', 'Only the head of the family or an admin can set family budgets. You can set your own personal budget.');
    setEditing(cat);
    const b = budgetFor(cat);
    setDraft(b ? String(b.amount) : '');
  }

  async function saveEdit() {
    if (!editing) return;
    const existing = budgetFor(editing);
    const value = draft.trim() === '' ? null : toNumber(draft);
    if (value != null && !(value >= 0)) return Alert.alert('Enter a valid amount');
    setBusy(true);
    let error;
    if (value == null) {
      if (existing) ({ error } = await supabase.from('budgets').delete().eq('id', existing.id));
    } else if (existing) {
      ({ error } = await supabase.from('budgets').update({ amount: value }).eq('id', existing.id));
    } else {
      ({ error } = await supabase.from('budgets').insert({
        family_id: family.id,
        scope,
        year: ym.y,
        month: period === 'monthly' ? ym.m : null,
        category: editing === OVERALL ? null : editing,
        amount: value,
      }));
    }
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    setEditing(null);
    reload();
  }

  async function copyPrevious() {
    const prev = period === 'monthly' ? new Date(ym.y, ym.m - 2, 1) : new Date(ym.y - 1, 0, 1);
    const { data: old } = await fetchBudgets(prev.getFullYear(), period === 'monthly' ? prev.getMonth() + 1 : null);
    const rows = ((old ?? []) as Budget[]).filter((o) => !data.budgets.some((b) => b.category === o.category));
    if (!rows.length) return Alert.alert('Nothing to copy', `No new budgets found in the previous ${period === 'monthly' ? 'month' : 'year'}.`);
    const { error } = await supabase.from('budgets').insert(
      rows.map((r) => ({ family_id: family.id, scope, year: ym.y, month: period === 'monthly' ? ym.m : null, category: r.category, amount: r.amount })),
    );
    if (error) return Alert.alert('Could not copy', error.message);
    reload();
  }

  const shift = (d: number) =>
    setYm(({ y, m }) => {
      if (period === 'yearly') return { y: y + d, m };
      const date = new Date(y, m - 1 + d, 1);
      return { y: date.getFullYear(), m: date.getMonth() + 1 };
    });

  const overall = budgetFor(OVERALL);
  const categoryTotal = data.budgets.filter((b) => b.category).reduce((s, b) => s + Number(b.amount), 0);
  const rows = EXPENSE_CATEGORIES.filter((c) => budgetFor(c) || (data.spent[c] ?? 0) > 0);
  const unused = EXPENSE_CATEGORIES.filter((c) => !rows.includes(c));

  const renderRow = (cat: string, label: string) => {
    const b = budgetFor(cat);
    const spent = data.spent[cat] ?? 0;
    if (editing === cat) {
      return (
        <View key={cat} style={{ paddingVertical: 8 }}>
          <Field label={`${label} budget`} value={draft} onChangeText={setDraft} keyboardType="decimal-pad" autoFocus placeholder="Leave empty to remove" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Cancel" variant="ghost" style={{ flex: 1 }} onPress={() => setEditing(null)} />
            <Button title="Save" style={{ flex: 1 }} loading={busy} onPress={saveEdit} />
          </View>
        </View>
      );
    }
    return (
      <Pressable key={cat} onPress={() => startEdit(cat)} style={{ paddingVertical: 10 }}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={{ fontWeight: '600', fontSize: 15 }}>{label}</Text>
          <Text style={{ color: b && spent > Number(b.amount) ? colors.danger : colors.muted }}>
            {money(spent, cur)} {b ? `/ ${money(b.amount, cur)}` : '· no budget'}
          </Text>
        </View>
        {b && <Progress value={spent / Math.max(1, Number(b.amount))} />}
      </Pressable>
    );
  };

  return (
    <Screen>
      <Segmented
        value={period}
        onChange={(p) => {
          setPeriod(p);
          setEditing(null);
        }}
        options={[
          { value: 'monthly', label: 'Monthly' },
          { value: 'yearly', label: 'Yearly' },
        ]}
      />
      <Segmented
        value={scope}
        onChange={(s) => {
          setScope(s);
          setEditing(null);
        }}
        options={[
          { value: 'family', label: 'Family budget' },
          { value: 'personal', label: 'My budget' },
        ]}
      />
      <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 12 }]}>
        <Pressable onPress={() => shift(-1)} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: '700' }}>{period === 'monthly' ? `${monthName(ym.m)} ${ym.y}` : ym.y}</Text>
        <Pressable onPress={() => shift(1)} hitSlop={10}>
          <Ionicons name="chevron-forward" size={24} color={colors.primary} />
        </Pressable>
      </View>

      <Card>
        {renderRow(OVERALL, 'Overall')}
        {!overall && categoryTotal > 0 && <Muted>Category budgets add up to {money(categoryTotal, cur)}.</Muted>}
        {overall && categoryTotal > Number(overall.amount) && (
          <Muted style={{ color: colors.warning }}>Category budgets ({money(categoryTotal, cur)}) are more than the overall budget.</Muted>
        )}
      </Card>

      <SectionTitle>By category</SectionTitle>
      <Card style={{ paddingVertical: 6 }}>
        {rows.length === 0 && <Muted style={{ paddingVertical: 8 }}>No category budgets or spending yet. Add one below.</Muted>}
        {rows.map((c) => renderRow(c, c))}
        {editing && !rows.includes(editing) && editing !== OVERALL && renderRow(editing, editing)}
      </Card>

      {canEdit && (
        <>
          <SectionTitle>Add a category budget</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {unused
              .filter((c) => c !== editing)
              .map((c) => (
                <Pressable key={c} onPress={() => startEdit(c)} style={styles.chip}>
                  <Text style={styles.chipText}>+ {c}</Text>
                </Pressable>
              ))}
          </View>
          <Button title={`Copy last ${period === 'monthly' ? "month's" : "year's"} budget`} variant="ghost" icon="copy" onPress={copyPrevious} style={{ marginTop: 12 }} />
        </>
      )}
      {!canEdit && <ListRow title="Family budgets are set by admins" subtitle="Switch to “My budget” to plan your personal spending." />}
      <SecretSpot place="budget" />
    </Screen>
  );
}
