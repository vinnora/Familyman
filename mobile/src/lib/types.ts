export type Role = 'head' | 'admin' | 'member';
export type Scope = 'family' | 'personal';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
}

export interface Family {
  id: string;
  name: string;
  currency: string;
  invite_code: string;
  created_by: string;
}

export interface Member {
  id: string;
  family_id: string;
  user_id: string | null;
  name: string;
  relation: string | null;
  dob: string | null;
  avatar_url: string | null;
  role: Role;
  /** Family tree: "child of". Empty = worked out from relation. */
  parent_id?: string | null;
  /** Family tree: spouse/partner (kept mutual by the database). */
  partner_id?: string | null;
}

export interface Pet {
  id: string;
  family_id: string;
  name: string;
  species: string;
  breed: string | null;
  dob: string | null;
  avatar_url: string | null;
}

export type VehicleKind = 'two_wheeler' | 'car';

export interface Vehicle {
  id: string;
  family_id: string;
  name: string;
  kind: VehicleKind;
  make: string | null;
  model: string | null;
  reg_number: string | null;
  fuel_type: string;
  owner_member_id: string | null;
  photo_url: string | null;
  insurance_due: string | null;
  service_due: string | null;
}

export interface Expense {
  id: string;
  family_id: string;
  scope: Scope;
  amount: number;
  category: string;
  note: string | null;
  spent_on: string;
  member_id: string | null;
  vehicle_id: string | null;
  pet_id: string | null;
  bill_id: string | null;
  litres: number | null;
  odometer: number | null;
  created_by: string;
}

export type Frequency = 'monthly' | 'bimonthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'once';

export interface Bill {
  id: string;
  family_id: string;
  name: string;
  category: string;
  provider: string | null;
  account_ref: string | null;
  amount: number;
  frequency: Frequency;
  next_due_date: string;
  assigned_member_id: string | null;
  active: boolean;
}

export interface BillPayment {
  id: string;
  bill_id: string;
  amount: number;
  paid_on: string;
  due_date: string;
}

export interface Budget {
  id: string;
  family_id: string;
  scope: Scope;
  year: number;
  month: number | null;
  category: string | null;
  amount: number;
}

export interface SavingsGoal {
  id: string;
  family_id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  member_id: string | null;
}

export interface WalletTxn {
  id: string;
  family_id: string;
  goal_id: string | null;
  kind: 'deposit' | 'withdraw';
  amount: number;
  note: string | null;
  txn_date: string;
  member_id: string | null;
}

export interface Message {
  id: string;
  family_id: string;
  sender_id: string | null;
  body: string;
  is_system: boolean;
  created_at: string;
}

export type EventKind = 'birthday' | 'anniversary' | 'relative' | 'festival' | 'other';

export interface FamilyEvent {
  id: string;
  family_id: string;
  kind: EventKind;
  title: string;
  event_date: string;
  recurs_yearly: boolean;
  honoree_member_ids: string[];
  relative_name: string | null;
  location: string | null;
  note: string | null;
  source_member_id: string | null;
  source_pet_id: string | null;
}

export interface Wish {
  id: string;
  event_id: string;
  occurs_on: string;
  author_id: string | null;
  body: string;
  created_at: string;
}

export interface Note {
  id: string;
  family_id: string;
  author_id: string | null;
  body: string;
  mention_member_ids: string[];
  seen_by_member_ids: string[];
  color: string;
  expires_at: string;
  created_at: string;
}

export interface PlanningRoom {
  id: string;
  family_id: string;
  event_id: string | null;
  title: string;
  ends_on: string;
  honoree_member_ids: string[];
  created_by: string | null;
  message_ttl_minutes: number | null;
  hide_in?: HidePlace;
}

export type HidePlace = 'calendar' | 'chat' | 'more' | 'budget' | 'savings' | 'vehicles';

export interface PlanningMessage {
  id: string;
  room_id: string;
  sender_id: string | null;
  body: string;
  is_system: boolean;
  created_at: string;
}
