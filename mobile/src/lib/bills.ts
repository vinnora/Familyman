import { Alert } from 'react-native';
import { money } from './format';
import { supabase } from './supabase';
import type { Bill } from './types';

/** Asks for confirmation, then pays the bill (records an expense + advances the due date). */
export function confirmPayBill(bill: Bill, currency: string, onDone: () => void) {
  Alert.alert(`Mark "${bill.name}" as paid?`, `${money(bill.amount, currency)} will be added to family expenses for today.`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Paid',
      onPress: async () => {
        const { error } = await supabase.rpc('pay_bill', { p_bill: bill.id, p_amount: bill.amount });
        if (error) Alert.alert('Could not mark as paid', error.message);
        onDone();
      },
    },
  ]);
}

/** Rough monthly cost of a bill, for totals. */
export function monthlyEquivalent(b: Bill): number {
  const a = Number(b.amount);
  switch (b.frequency) {
    case 'monthly':
      return a;
    case 'bimonthly':
      return a / 2;
    case 'quarterly':
      return a / 3;
    case 'half_yearly':
      return a / 6;
    case 'yearly':
      return a / 12;
    default:
      return 0;
  }
}
