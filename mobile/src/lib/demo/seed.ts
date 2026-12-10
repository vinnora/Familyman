 
/** Sample family for demo mode. All dates are relative to today so the demo always looks "live". */
import { isoDate } from '../format';

export type Tables = Record<string, Record<string, any>[]>;

export const DEMO_USERS = [
  { id: 'u-ravi-0000-0000-000000000001', name: 'Ravi Kumar', email: 'ravi@demo.family', role: 'Head of family · Dad' },
  { id: 'u-priya-000-0000-000000000002', name: 'Priya Kumar', email: 'priya@demo.family', role: 'Mom' },
  { id: 'u-arjun-000-0000-000000000003', name: 'Arjun', email: 'arjun@demo.family', role: 'Son, college' },
  { id: 'u-meera-000-0000-000000000004', name: 'Meera', email: 'meera@demo.family', role: 'Daughter (birthday today!)' },
];

const FID = 'f-kumar-0000-0000-000000000001';
const M = { ravi: 'm-ravi', priya: 'm-priya', arjun: 'm-arjun', meera: 'm-meera', grandma: 'm-grandma', suresh: 'm-suresh', kavya: 'm-kavya', diya: 'm-diya' };
const [RAVI, PRIYA, ARJUN, MEERA] = DEMO_USERS.map((u) => u.id) as [string, string, string, string];

let n = 0;
const id = (p: string) => `${p}-${(++n).toString().padStart(6, '0')}`;

export function buildSeed(): Tables {
  n = 0;
  const now = new Date();
  const today = isoDate(now);
  const day = (offset: number) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
  // Same month/day as `offset` days from now, `yearsAgo` years back (for birthdays & anniversaries).
  const anniv = (offset: number, yearsAgo: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return isoDate(new Date(d.getFullYear() - yearsAgo, d.getMonth(), d.getDate()));
  };
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const at = (offsetDays: number, hour: number, min = 0) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, hour, min).toISOString();

  const t: Tables = {};

  t.profiles = DEMO_USERS.map((u) => ({ id: u.id, email: u.email, full_name: u.name, phone: null, avatar_url: null, created_at: at(-120, 10) }));

  t.families = [{ id: FID, name: 'The Kumar Family', currency: 'INR', timezone: 'Asia/Kolkata', invite_code: 'KUMAR2026', created_by: RAVI, created_at: at(-120, 10) }];

  t.family_members = [
    { id: M.ravi, family_id: FID, user_id: RAVI, name: 'Ravi', relation: 'Self', dob: anniv(95, 48), avatar_url: null, role: 'head' },
    { id: M.priya, family_id: FID, user_id: PRIYA, name: 'Priya', relation: 'Spouse', dob: anniv(12, 44), avatar_url: null, role: 'admin' },
    { id: M.arjun, family_id: FID, user_id: ARJUN, name: 'Arjun', relation: 'Son', dob: anniv(160, 19), avatar_url: null, role: 'member' },
    { id: M.meera, family_id: FID, user_id: MEERA, name: 'Meera', relation: 'Daughter', dob: anniv(0, 16), avatar_url: null, role: 'member' },
    { id: M.grandma, family_id: FID, user_id: null, name: 'Lakshmi Paati', relation: 'Mother', dob: anniv(48, 74), avatar_url: null, role: 'member' },
    { id: M.suresh, family_id: FID, user_id: null, name: 'Suresh', relation: 'Brother', dob: anniv(210, 45), avatar_url: null, role: 'member', partner_id: M.kavya },
    { id: M.kavya, family_id: FID, user_id: null, name: 'Kavya', relation: 'Sister-in-law', dob: anniv(250, 41), avatar_url: null, role: 'member', partner_id: M.suresh },
    { id: M.diya, family_id: FID, user_id: null, name: 'Diya', relation: 'Niece', dob: anniv(300, 9), avatar_url: null, role: 'member' },
  ].map((m) => ({ parent_id: null, partner_id: null, ...m, created_at: at(-120, 10) }));

  const BRUNO = 'p-bruno';
  t.pets = [{ id: BRUNO, family_id: FID, name: 'Bruno', species: 'Dog', breed: 'Indie', dob: anniv(70, 4), avatar_url: null, created_at: at(-100, 9) }];

  // ---------------- Events (birthdays come from DOBs, like the DB trigger) ----------------
  const ev = (e: any) => ({ id: id('e'), family_id: FID, recurs_yearly: true, honoree_member_ids: [], relative_name: null, location: null, note: null, source_member_id: null, source_pet_id: null, created_by: RAVI, created_at: at(-90, 10), ...e });
  const bdays = t.family_members.map((m) =>
    ev({ kind: 'birthday', title: `${m.name}'s birthday`, event_date: m.dob, honoree_member_ids: [m.id], source_member_id: m.id, created_by: null }),
  );
  const MEERA_BDAY = bdays.find((e) => e.source_member_id === M.meera)!.id;
  const PRIYA_BDAY = bdays.find((e) => e.source_member_id === M.priya)!.id;
  t.events = [
    ...bdays,
    ev({ kind: 'birthday', title: "Bruno's birthday 🐾", event_date: t.pets[0]!.dob, source_pet_id: BRUNO, created_by: null }),
    ev({ kind: 'anniversary', title: 'Ravi & Priya’s wedding anniversary', event_date: anniv(25, 21), honoree_member_ids: [M.ravi, M.priya], note: 'Book a table at the usual place.' }),
    ev({ kind: 'relative', title: "Cousin Anjali's wedding", event_date: day(40), recurs_yearly: false, relative_name: 'Anjali (Priya’s cousin)', location: 'Madurai', note: 'Train tickets booked for the 3 days before. Gift: silver lamp set.' }),
    ev({ kind: 'relative', title: "Uncle Suresh's housewarming", event_date: day(9), recurs_yearly: false, relative_name: 'Suresh Mama', location: 'Tambaram' }),
    ev({ kind: 'festival', title: 'Pongal at Paati’s place', event_date: day(33), recurs_yearly: false, location: 'Kumbakonam' }),
  ];

  // Wishes on Meera's birthday today
  t.wishes = [
    { id: id('w'), family_id: FID, event_id: MEERA_BDAY, occurs_on: today, author_id: PRIYA, body: 'Happy sweet 16, kanna! Love you to the moon and back 💖', created_at: at(0, 6, 5) },
    { id: id('w'), family_id: FID, event_id: MEERA_BDAY, occurs_on: today, author_id: ARJUN, body: 'Happy birthday sis 🎂 cake is mine this time 😜', created_at: at(0, 7, 30) },
  ];

  // ---------------- Sticky notes ----------------
  const note = (a: any) => ({ id: id('n'), family_id: FID, seen_by_member_ids: [], color: 'yellow', expires_at: new Date(Date.now() + 2 * 86400000).toISOString(), ...a });
  t.notes = [
    note({ author_id: ARJUN, body: '@Ravi Hi Appa, I am taking the Activa to college today, please take the car 🙏', mention_member_ids: [M.ravi], color: 'blue', created_at: hoursAgo(1) }),
    note({ author_id: ARJUN, body: '@Priya I will be late from college today. Catch you later!', mention_member_ids: [M.priya], color: 'green', created_at: hoursAgo(3) }),
    note({ author_id: PRIYA, body: '@Arjun left your dinner on the dining table 🍛 heat it for 2 mins.', mention_member_ids: [M.arjun], seen_by_member_ids: [M.arjun], color: 'pink', created_at: hoursAgo(20) }),
    note({ author_id: RAVI, body: 'Gas cylinder booked, delivery tomorrow morning. Someone please be home 🏠', mention_member_ids: [], color: 'orange', created_at: hoursAgo(26) }),
  ];

  // ---------------- Family chat ----------------
  const msg = (sender: string | null, body: string, ts: string) => ({ id: id('c'), family_id: FID, sender_id: sender, body, is_system: sender === null, created_at: ts });
  t.messages = [
    msg(null, 'The Kumar Family family group created by Ravi Kumar', at(-120, 10)),
    msg(null, 'Priya Kumar joined the family', at(-119, 9)),
    msg(null, 'Arjun joined the family', at(-119, 18)),
    msg(null, 'Meera joined the family', at(-118, 20)),
    msg(PRIYA, 'EB bill came today, ₹1,840. I will pay it on the weekend.', at(-3, 19, 12)),
    msg(RAVI, 'Ok. Also the Swift service is due next month, I have added it in the app.', at(-3, 19, 20)),
    msg(ARJUN, 'Appa can I get ₹500 for the college fest? 🙏', at(-1, 17, 2)),
    msg(RAVI, 'Added to your pocket money. Spend wisely 😄', at(-1, 17, 15)),
    msg(PRIYA, 'Happy birthday Meera!! 🎂🎉 Dinner outside tonight, everyone be home by 7.', at(0, 6, 1)),
    msg(MEERA, 'Thank you Amma ❤️❤️', at(0, 7, 45)),
  ];

  // ---------------- Secret planning chat: Priya's birthday in 12 days, hidden from Priya ----------------
  const ROOM = 'r-priya-surprise';
  t.planning_rooms = [{ id: ROOM, family_id: FID, event_id: PRIYA_BDAY, title: "🎂 Amma's birthday surprise", ends_on: day(12), message_ttl_minutes: 10080, hide_in: 'calendar', honoree_member_ids: [M.priya], created_by: RAVI, created_at: at(-2, 21) }];
  t.planning_room_members = [RAVI, ARJUN, MEERA].map((u) => ({ room_id: ROOM, user_id: u, added_at: at(-2, 21) }));
  const pm = (sender: string | null, body: string, ts: string) => ({ id: id('pm'), room_id: ROOM, sender_id: sender, body, is_system: sender === null, created_at: ts });
  t.planning_messages = [
    pm(null, `Ravi started this secret plan. It closes automatically after ${day(12)}.`, at(-2, 21)),
    pm(null, 'Ravi turned on disappearing messages: new and old messages vanish after 7 days', at(-2, 21, 1)),
    pm(RAVI, "Amma's birthday is coming up. Let's do a surprise dinner at home + call her school friends 🤫", at(-2, 21, 2)),
    pm(MEERA, 'I will make the photo collage!! Need old photos from Paati', at(-2, 21, 10)),
    pm(ARJUN, "I'll order the cake. Red velvet? She loved it last time", at(-1, 22, 30)),
    pm(RAVI, 'Perfect. Budget ₹5,000 total. Keep it quiet 😄', at(-1, 22, 41)),
  ];

  // ---------------- Vehicles ----------------
  const ACTIVA = 'v-activa';
  const SWIFT = 'v-swift';
  t.vehicles = [
    { id: ACTIVA, family_id: FID, name: 'Honda Activa', kind: 'two_wheeler', make: 'Honda', model: 'Activa 6G', reg_number: 'TN 09 AB 1234', fuel_type: 'Petrol', owner_member_id: M.priya, photo_url: null, insurance_due: day(20), service_due: day(55), created_at: at(-100, 9) },
    { id: SWIFT, family_id: FID, name: 'Family Swift', kind: 'car', make: 'Maruti Suzuki', model: 'Swift VXi', reg_number: 'TN 01 CD 5678', fuel_type: 'Petrol', owner_member_id: M.ravi, photo_url: null, insurance_due: day(140), service_due: day(12), created_at: at(-100, 9) },
  ];

  // ---------------- Expenses ----------------
  const ex = (o: number, amount: number, category: string, note: string, member: string, by: string, extra: any = {}) => ({
    id: id('x'), family_id: FID, scope: 'family', amount, category, note, spent_on: day(o), member_id: member, vehicle_id: null, pet_id: null, bill_id: null, litres: null, odometer: null, created_by: by, created_at: at(o, 12), ...extra,
  });
  const fuel = (o: number, v: string, amount: number, litres: number, odo: number, by: string, member: string) =>
    ex(o, amount, 'Fuel', v === SWIFT ? 'Petrol, Swift' : 'Petrol, Activa', member, by, { vehicle_id: v, litres, odometer: odo });
  t.expenses = [
    ex(0, 1850, 'Food & Dining', 'Birthday cake & snacks for Meera', M.meera, PRIYA),
    ex(0, 2400, 'Gifts', 'Gift for Meera (headphones)', M.meera, RAVI),
    ex(-1, 500, 'Education', 'College fest pocket money', M.arjun, RAVI),
    ex(-1, 645, 'Groceries', 'Vegetables & fruits, Uzhavar Sandhai', M.priya, PRIYA),
    ex(-2, 3240, 'Groceries', 'Monthly provisions, DMart', M.priya, PRIYA),
    ex(-3, 420, 'Health', 'Paati BP tablets', M.grandma, ARJUN),
    ex(-4, 1250, 'Pets', 'Bruno: dog food 3kg', M.ravi, RAVI, { pet_id: BRUNO }),
    ex(-5, 860, 'Food & Dining', 'Sunday biryani order', M.ravi, RAVI),
    ex(-6, 1499, 'Shopping', 'School shoes, Meera', M.meera, PRIYA),
    ex(-8, 980, 'Groceries', 'Milk card (Aavin), monthly', M.priya, PRIYA),
    ex(-9, 350, 'Entertainment', 'Movie, Arjun & friends', M.arjun, ARJUN),
    ex(-11, 2200, 'Health', 'Dental check-up, Ravi', M.ravi, RAVI),
    ex(-13, 760, 'Personal Care', 'Salon', M.priya, PRIYA),
    ex(-15, 4100, 'Groceries', 'Monthly provisions', M.priya, PRIYA),
    ex(-18, 1200, 'Travel', 'Cab to airport (Ravi office trip)', M.ravi, RAVI),
    ex(-21, 2400, 'Vehicle Maintenance', 'Activa general service + oil change', M.priya, PRIYA, { vehicle_id: ACTIVA, odometer: 18420 }),
    ex(-26, 650, 'Pets', 'Bruno: vaccination', M.ravi, MEERA, { pet_id: BRUNO }),
    ex(-34, 3900, 'Groceries', 'Monthly provisions', M.priya, PRIYA),
    ex(-38, 5800, 'Vehicle Maintenance', 'Swift: new battery', M.ravi, RAVI, { vehicle_id: SWIFT, odometer: 41210 }),
    ex(-45, 1800, 'Shopping', 'Diwali clothes balance', M.arjun, PRIYA),
    fuel(-2, SWIFT, 3000, 29.1, 42980, RAVI, M.ravi),
    fuel(-16, SWIFT, 3000, 29.4, 42560, RAVI, M.ravi),
    fuel(-31, SWIFT, 2500, 24.6, 42145, RAVI, M.ravi),
    fuel(-47, SWIFT, 3000, 29.8, 41760, RAVI, M.ravi),
    fuel(-1, ACTIVA, 400, 3.9, 18920, ARJUN, M.arjun),
    fuel(-10, ACTIVA, 450, 4.4, 18710, PRIYA, M.priya),
    fuel(-22, ACTIVA, 420, 4.1, 18440, PRIYA, M.priya),
    fuel(-35, ACTIVA, 400, 3.9, 18205, PRIYA, M.priya),
    // Personal (private) expenses
    ex(-2, 180, 'Food & Dining', 'Filter coffee & vada with team', M.ravi, RAVI, { scope: 'personal' }),
    ex(-7, 2999, 'Shopping', 'Running shoes', M.ravi, RAVI, { scope: 'personal' }),
    ex(-12, 649, 'Entertainment', 'Cricket streaming subscription', M.ravi, RAVI, { scope: 'personal' }),
    ex(-4, 1350, 'Shopping', 'Saree blouse stitching', M.priya, PRIYA, { scope: 'personal' }),
    ex(-3, 220, 'Food & Dining', 'Canteen', M.arjun, ARJUN, { scope: 'personal' }),
  ];

  // ---------------- Bills ----------------
  const bill = (b: any) => ({ id: id('b'), family_id: FID, provider: null, account_ref: null, assigned_member_id: null, active: true, created_by: RAVI, created_at: at(-100, 9), ...b });
  t.bills = [
    bill({ name: 'Airtel: Priya mobile', category: 'Mobile Recharge', provider: 'Airtel', account_ref: '98400 •••21', amount: 399, frequency: 'monthly', next_due_date: day(-1), assigned_member_id: M.priya }),
    bill({ name: 'Jio: Ravi mobile', category: 'Mobile Recharge', provider: 'Jio', account_ref: '90030 •••88', amount: 299, frequency: 'monthly', next_due_date: day(2), assigned_member_id: M.ravi }),
    bill({ name: 'Jio: Arjun mobile', category: 'Mobile Recharge', provider: 'Jio', amount: 239, frequency: 'monthly', next_due_date: day(11), assigned_member_id: M.arjun }),
    bill({ name: 'Home loan EMI', category: 'Loan EMI', provider: 'SBI', amount: 18500, frequency: 'monthly', next_due_date: day(4), assigned_member_id: M.ravi }),
    bill({ name: 'Tata Play DTH', category: 'TV / DTH Recharge', provider: 'Tata Play', account_ref: 'Sub ID 1023•••', amount: 350, frequency: 'monthly', next_due_date: day(6), assigned_member_id: M.priya }),
    bill({ name: 'TNEB: house', category: 'Electricity (EB)', provider: 'TANGEDCO', account_ref: 'Consumer no. 09-123-•••', amount: 1840, frequency: 'bimonthly', next_due_date: day(5), assigned_member_id: M.priya }),
    bill({ name: 'HDFC credit card', category: 'Credit Card', provider: 'HDFC Bank', account_ref: '•••• 4417', amount: 12450, frequency: 'monthly', next_due_date: day(9), assigned_member_id: M.ravi }),
    bill({ name: 'ACT Fibernet', category: 'Internet / Broadband', provider: 'ACT', amount: 799, frequency: 'monthly', next_due_date: day(14), assigned_member_id: M.ravi }),
    bill({ name: 'Meera school fees (Term 3)', category: 'School Fees', amount: 15000, frequency: 'quarterly', next_due_date: day(30), assigned_member_id: M.ravi }),
    bill({ name: 'LIC policy: Ravi', category: 'Insurance', provider: 'LIC', amount: 24000, frequency: 'yearly', next_due_date: day(75), assigned_member_id: M.ravi }),
  ];
  const jio = t.bills.find((b) => b.name === 'Jio: Ravi mobile')!;
  const card = t.bills.find((b) => b.name === 'HDFC credit card')!;
  t.bill_payments = [
    { id: id('bp'), bill_id: jio.id, family_id: FID, amount: 299, paid_on: day(-27), due_date: day(-26), expense_id: null, paid_by: RAVI, created_at: at(-27, 9) },
    { id: id('bp'), bill_id: jio.id, family_id: FID, amount: 299, paid_on: day(-58), due_date: day(-57), expense_id: null, paid_by: RAVI, created_at: at(-58, 9) },
    { id: id('bp'), bill_id: card.id, family_id: FID, amount: 9870, paid_on: day(-22), due_date: day(-21), expense_id: null, paid_by: RAVI, created_at: at(-22, 9) },
  ];
  for (const p of t.bill_payments) {
    const b = t.bills.find((x) => x.id === p.bill_id)!;
    t.expenses.push(ex(Math.round((new Date(p.paid_on).getTime() - new Date(today).getTime()) / 86400000), p.amount, 'Bills & Utilities', b.name, b.assigned_member_id, RAVI, { bill_id: b.id }));
  }

  // ---------------- Budgets ----------------
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const prev = new Date(y, m - 2, 1);
  const budget = (year: number, month: number | null, category: string | null, amount: number, scope = 'family', by = RAVI) => ({ id: id('bg'), family_id: FID, scope, year, month, category, amount, created_by: by, created_at: at(-60, 9) });
  const monthly = (year: number, month: number) => [
    budget(year, month, null, 75000),
    budget(year, month, 'Groceries', 12000),
    budget(year, month, 'Food & Dining', 5000),
    budget(year, month, 'Fuel', 7000),
    budget(year, month, 'Bills & Utilities', 36000),
    budget(year, month, 'Shopping', 4000),
    budget(year, month, 'Health', 3000),
  ];
  t.budgets = [
    ...monthly(y, m),
    ...monthly(prev.getFullYear(), prev.getMonth() + 1),
    budget(y, null, null, 850000),
    budget(y, m, null, 6000, 'personal', RAVI),
    budget(y, m, 'Shopping', 2000, 'personal', RAVI),
  ];

  // ---------------- Savings & wallet ----------------
  const GOA = 'g-goa';
  const EMERGENCY = 'g-emergency';
  const LAPTOP = 'g-laptop';
  t.savings_goals = [
    { id: GOA, family_id: FID, name: 'Goa family trip 🏖️', target_amount: 80000, target_date: day(150), member_id: null, created_by: RAVI, created_at: at(-90, 9) },
    { id: EMERGENCY, family_id: FID, name: 'Emergency fund', target_amount: 200000, target_date: null, member_id: null, created_by: RAVI, created_at: at(-200, 9) },
    { id: LAPTOP, family_id: FID, name: 'Laptop for Meera', target_amount: 60000, target_date: day(100), member_id: M.meera, created_by: PRIYA, created_at: at(-60, 9) },
  ];
  const tx = (o: number, kind: string, amount: number, note: string, goal: string | null, member: string, by: string) => ({ id: id('t'), family_id: FID, goal_id: goal, kind, amount, note, txn_date: day(o), member_id: member, created_by: by, created_at: at(o, 10) });
  t.wallet_transactions = [
    tx(-30, 'deposit', 30000, 'Salary share, household', null, M.ravi, RAVI),
    tx(-28, 'deposit', 10000, 'Salary share', null, M.priya, PRIYA),
    tx(-12, 'withdraw', 4000, 'Cash for maid & milkman', null, M.priya, PRIYA),
    tx(-1, 'withdraw', 500, 'Arjun fest money', null, M.ravi, RAVI),
    tx(-85, 'deposit', 15000, 'Started saving', GOA, M.ravi, RAVI),
    tx(-55, 'deposit', 10000, 'Bonus', GOA, M.ravi, RAVI),
    tx(-25, 'deposit', 8000, '', GOA, M.priya, PRIYA),
    tx(-190, 'deposit', 100000, 'FD matured', EMERGENCY, M.ravi, RAVI),
    tx(-40, 'deposit', 25000, '', EMERGENCY, M.ravi, RAVI),
    tx(-50, 'deposit', 12000, 'Birthday money + savings', LAPTOP, M.meera, PRIYA),
    tx(-20, 'deposit', 6000, '', LAPTOP, M.priya, PRIYA),
  ];

  return t;
}
