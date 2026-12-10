import type { Frequency, HidePlace } from './types';

export const colors = {
  primary: '#4F46E5',
  primarySoft: '#EEF2FF',
  bg: '#F5F6FA',
  card: '#FFFFFF',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  success: '#059669',
  successSoft: '#D1FAE5',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
};

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Food & Dining',
  'Bills & Utilities',
  'Fuel',
  'Vehicle Maintenance',
  'Rent & Housing',
  'Education',
  'Health',
  'Shopping',
  'Travel',
  'Entertainment',
  'Pets',
  'Gifts',
  'Personal Care',
  'Other',
];

export const BILL_CATEGORIES = [
  'Mobile Recharge',
  'TV / DTH Recharge',
  'Electricity (EB)',
  'Credit Card',
  'Internet / Broadband',
  'Water',
  'Gas / LPG',
  'Rent',
  'Insurance',
  'Loan EMI',
  'School Fees',
  'Subscription',
  'Other',
];

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'bimonthly', label: 'Every 2 months' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Every 6 months' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'once', label: 'One time' },
];

export const RELATIONS = [
  'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister',
  'Grandfather', 'Grandmother', 'Grandson', 'Granddaughter',
  'Father-in-law', 'Mother-in-law', 'Son-in-law', 'Daughter-in-law', 'Brother-in-law', 'Sister-in-law',
  'Uncle', 'Aunt', 'Nephew', 'Niece', 'Cousin', 'Other',
];
export const PET_SPECIES = ['Dog', 'Cat', 'Bird', 'Fish', 'Rabbit', 'Other'];
export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'];

/** Disappearing-message timers for secret planning chats (minutes). */
export const TIMERS = [
  { value: 'off', label: 'Off' },
  { value: '60', label: '1 hour' },
  { value: '1440', label: '24 hours' },
  { value: '10080', label: '7 days' },
];
export const timerLabel = (m: number | null | undefined) => TIMERS.find((t) => t.value === String(m ?? 'off'))?.label ?? 'Off';

/** Where a secret plan's (participants-only) entry point can be hidden. */
export const HIDE_PLACES: { value: HidePlace; label: string; hint: string }[] = [
  { value: 'calendar', label: 'Calendar', hint: 'a small lock at the bottom of the Calendar' },
  { value: 'chat', label: 'Chat', hint: 'a Secret plans switch at the top of Chat' },
  { value: 'more', label: 'More', hint: 'a small lock at the bottom of More' },
  { value: 'budget', label: 'Budget planner', hint: 'a small lock at the bottom of the Budget planner' },
  { value: 'savings', label: 'Savings & wallet', hint: 'a small lock at the bottom of Savings & wallet' },
  { value: 'vehicles', label: 'Vehicles', hint: 'a small lock at the bottom of Vehicles' },
];
export const placeOf = (r: { hide_in?: HidePlace | null }): HidePlace => r.hide_in ?? 'calendar';

/** Ionicons name per expense category. */
export const CATEGORY_ICONS: Record<string, string> = {
  Groceries: 'cart',
  'Food & Dining': 'restaurant',
  'Bills & Utilities': 'receipt',
  Fuel: 'speedometer',
  'Vehicle Maintenance': 'construct',
  'Rent & Housing': 'home',
  Education: 'school',
  Health: 'medkit',
  Shopping: 'bag-handle',
  Travel: 'airplane',
  Entertainment: 'film',
  Pets: 'paw',
  Gifts: 'gift',
  'Personal Care': 'sparkles',
  Other: 'ellipsis-horizontal',
};
