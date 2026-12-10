 
/**
 * Offline demo backend: an in-memory (AsyncStorage-persisted) stand-in for the
 * subset of the Supabase client this app uses. It mirrors the server rules that
 * matter for the demo: personal expenses are private, and secret planning chats are
 * hidden from the people being celebrated and closed after their end date.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isoDate } from '../format';
import { buildSeed, DEMO_USERS, type Tables } from './seed';

type Row = Record<string, any>;
type Result = { data: any; error: { message: string } | null };

const STORE_KEY = 'familyman-demo-v3';

export const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y!, m! - 1, d! + n));
};
const addMonths = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y!, m! - 1 + n + 1, 0).getDate();
  return isoDate(new Date(y!, m! - 1 + n, Math.min(d!, last)));
};

function nextOccurrence(e: Row, from: string): string {
  if (!e.recurs_yearly) return e.event_date;
  const [, m, d] = e.event_date.split('-').map(Number);
  const y = Number(from.slice(0, 4));
  for (const yy of [y, y + 1]) {
    const last = new Date(yy, m, 0).getDate();
    const s = isoDate(new Date(yy, m - 1, Math.min(d, last)));
    if (s >= from) return s;
  }
  return e.event_date;
}

type Sub = { table: string; event: string; filter?: [string, string]; cb: (p: any) => void };

class DemoChannel {
  subs: Sub[] = [];
  constructor(private client: DemoClient) {}
  on(_type: string, opts: { event: string; table: string; filter?: string }, cb: (p: any) => void) {
    const m = opts.filter ? /^(\w+)=eq\.(.+)$/.exec(opts.filter) : null;
    this.subs.push({ table: opts.table, event: opts.event, filter: m ? [m[1]!, m[2]!] : undefined, cb });
    return this;
  }
  subscribe() {
    this.client.channels.add(this);
    return this;
  }
}

class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private filters: ((r: Row) => boolean)[] = [];
  private orders: [string, boolean][] = [];
  private limitN: number | null = null;
  private payload: any;
  private returning = false;
  private singleMode: 'one' | 'maybe' | null = null;

  constructor(
    private client: DemoClient,
    private table: string,
  ) {}

  select() {
    if (this.op !== 'select') this.returning = true;
    return this;
  }
  insert(v: any) {
    this.op = 'insert';
    this.payload = v;
    return this;
  }
  update(v: any) {
    this.op = 'update';
    this.payload = v;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  eq(c: string, v: any) {
    this.filters.push((r) => r[c] === v);
    return this;
  }
  neq(c: string, v: any) {
    this.filters.push((r) => r[c] !== v);
    return this;
  }
  gt(c: string, v: any) {
    this.filters.push((r) => r[c] != null && r[c] > v);
    return this;
  }
  gte(c: string, v: any) {
    this.filters.push((r) => r[c] != null && r[c] >= v);
    return this;
  }
  lt(c: string, v: any) {
    this.filters.push((r) => r[c] != null && r[c] < v);
    return this;
  }
  lte(c: string, v: any) {
    this.filters.push((r) => r[c] != null && r[c] <= v);
    return this;
  }
  in(c: string, vs: any[]) {
    this.filters.push((r) => vs.includes(r[c]));
    return this;
  }
  is(c: string, v: null) {
    this.filters.push((r) => (v === null ? r[c] == null : r[c] === v));
    return this;
  }
  not(c: string, op: string, v: any) {
    if (op === 'is' && v === null) this.filters.push((r) => r[c] != null);
    return this;
  }
  order(c: string, o?: { ascending?: boolean }) {
    this.orders.push([c, o?.ascending !== false]);
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.singleMode = 'one';
    return this;
  }
  maybeSingle() {
    this.singleMode = 'maybe';
    return this;
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.run().then(ok, bad);
  }

  private async run(): Promise<Result> {
    await this.client.ready;
    try {
      const data = this.exec();
      return { data, error: null };
    } catch (e: any) {
      return { data: null, error: { message: e?.message ?? String(e) } };
    }
  }

  private matches(): Row[] {
    const uid = this.client.uid;
    return this.client.rows(this.table).filter((r) => this.client.visible(this.table, r, uid) && this.filters.every((f) => f(r)));
  }

  private shape(rows: Row[]) {
    if (this.singleMode === 'one') {
      if (rows.length !== 1) throw new Error(rows.length ? 'Multiple rows returned' : 'Row not found');
      return { ...rows[0] };
    }
    if (this.singleMode === 'maybe') return rows[0] ? { ...rows[0] } : null;
    return rows.map((r) => ({ ...r }));
  }

  private exec() {
    const c = this.client;
    if (this.op === 'select') {
      let rows = this.matches();
      if (this.orders.length) {
        rows = [...rows].sort((a, b) => {
          for (const [col, asc] of this.orders) {
            const x = a[col];
            const y = b[col];
            if (x === y) continue;
            if (x == null) return 1;
            if (y == null) return -1;
            const cmp = typeof x === 'boolean' ? Number(x) - Number(y) : x < y ? -1 : 1;
            return asc ? cmp : -cmp;
          }
          return 0;
        });
      }
      if (this.limitN != null) rows = rows.slice(0, this.limitN);
      return this.shape(rows);
    }
    if (this.op === 'insert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((v: Row) => c.insertRow(this.table, v));
      c.persist();
      return this.returning ? this.shape(list) : null;
    }
    if (this.op === 'update') {
      const rows = this.matches();
      for (const r of rows) c.updateRow(this.table, r, this.payload);
      c.persist();
      return this.returning ? this.shape(rows) : null;
    }
    const rows = this.matches();
    for (const r of rows) c.deleteRow(this.table, r);
    c.persist();
    return null;
  }
}

export class DemoClient {
  tables: Tables = {} as Tables;
  uid: string | null = null;
  ready: Promise<void>;
  channels = new Set<DemoChannel>();
  private authListeners = new Set<(event: string, session: any) => void>();

  constructor() {
    this.ready = this.load();
  }

  // ---------- storage ----------
  private async load() {
    try {
      const raw = await AsyncStorage.getItem(STORE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        this.tables = saved.tables;
        this.uid = saved.uid;
        return;
      }
    } catch {}
    this.seed();
  }

  private seed() {
    this.tables = buildSeed();
    this.uid = DEMO_USERS[0]!.id;
    this.persist();
  }

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  persist() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      AsyncStorage.setItem(STORE_KEY, JSON.stringify({ tables: this.tables, uid: this.uid })).catch(() => {});
    }, 300);
  }

  rows(t: string): Row[] {
    return ((this.tables as any)[t] ??= []);
  }

  // ---------- row-level rules (mirror of the SQL policies) ----------
  private myMember(uid: string | null) {
    return uid ? this.rows('family_members').find((m) => m.user_id === uid) : undefined;
  }
  private familyToday() {
    return isoDate();
  }
  canUseRoom(roomId: string, uid: string | null) {
    const room = this.rows('planning_rooms').find((r) => r.id === roomId);
    if (!room || !uid) return false;
    return room.ends_on >= this.familyToday() && this.rows('planning_room_members').some((m) => m.room_id === roomId && m.user_id === uid);
  }
  /** Disappearing messages: older than the room's timer. */
  messageExpired(m: Row) {
    if (m.is_system) return false;
    const ttl = this.rows('planning_rooms').find((r) => r.id === m.room_id)?.message_ttl_minutes;
    return !!ttl && Date.now() - new Date(m.created_at).getTime() > ttl * 60000;
  }

  visible(table: string, r: Row, uid: string | null): boolean {
    const me = this.myMember(uid);
    const fid = me?.family_id;
    switch (table) {
      case 'profiles':
        return true;
      case 'families':
        return r.id === fid;
      case 'family_members':
        return r.family_id === fid || r.user_id === uid;
      case 'expenses':
      case 'budgets':
        return r.family_id === fid && (r.scope === 'family' || r.created_by === uid);
      case 'planning_rooms':
        return this.canUseRoom(r.id, uid);
      case 'planning_room_members':
        return this.canUseRoom(r.room_id, uid);
      case 'planning_messages':
        return this.canUseRoom(r.room_id, uid) && !this.messageExpired(r);
      default:
        return r.family_id === fid;
    }
  }

  // ---------- writes, with the same defaults and side effects as the database ----------
  insertRow(table: string, v: Row): Row {
    const now = new Date().toISOString();
    const uid = this.uid;
    const defaults: Record<string, Row> = {
      family_members: { user_id: null, relation: null, dob: null, avatar_url: null, role: 'member', parent_id: null, partner_id: null },
      pets: { species: 'Dog', breed: null, dob: null, avatar_url: null },
      expenses: { scope: 'family', category: 'Other', note: null, spent_on: isoDate(), member_id: null, vehicle_id: null, pet_id: null, bill_id: null, litres: null, odometer: null, created_by: uid },
      bills: { category: 'Other', provider: null, account_ref: null, amount: 0, frequency: 'monthly', assigned_member_id: null, active: true, created_by: uid },
      budgets: { scope: 'family', month: null, category: null, created_by: uid },
      savings_goals: { target_date: null, member_id: null, created_by: uid },
      wallet_transactions: { goal_id: null, note: null, txn_date: isoDate(), member_id: null, created_by: uid },
      messages: { sender_id: uid, is_system: false },
      vehicles: { make: null, model: null, reg_number: null, fuel_type: 'Petrol', owner_member_id: null, photo_url: null, insurance_due: null, service_due: null },
      events: { kind: 'other', recurs_yearly: true, honoree_member_ids: [], relative_name: null, location: null, note: null, source_member_id: null, source_pet_id: null, created_by: uid },
      wishes: { author_id: uid },
      notes: { author_id: uid, mention_member_ids: [], seen_by_member_ids: [], color: 'yellow', expires_at: new Date(Date.now() + 3 * 86400000).toISOString() },
      planning_messages: { sender_id: uid, is_system: false },
      planning_rooms: { hide_in: 'calendar', message_ttl_minutes: null },
    };
    if (table === 'planning_messages' && !v.is_system && !this.canUseRoom(v.room_id, uid)) throw new Error('This planning chat is closed');
    if (table === 'expenses' && !(Number(v.amount) > 0)) throw new Error('Amount must be more than zero');
    const row: Row = { id: uuid(), created_at: now, ...(defaults[table] ?? {}), ...v };
    if (table === 'family_members') this.checkLinks(row);
    this.rows(table).push(row);
    if (table === 'family_members' && row.partner_id) this.syncPartner(row);
    this.afterWrite(table, row);
    this.emit(table, 'INSERT', row, null);
    return row;
  }

  updateRow(table: string, r: Row, patch: Row) {
    const old = { ...r };
    if (table === 'family_members') this.checkLinks({ ...r, ...patch });
    Object.assign(r, patch);
    if (table === 'family_members' && 'partner_id' in patch && (r.partner_id ?? null) !== (old.partner_id ?? null)) this.syncPartner(r);
    this.afterWrite(table, r);
    this.emit(table, 'UPDATE', r, old);
  }

  /** Same rules as the check_member_links trigger. */
  private checkLinks(m: Row) {
    const all = this.rows('family_members');
    const same = (id: string) => all.some((x) => x.id === id && x.family_id === m.family_id);
    if (m.parent_id) {
      if (m.parent_id === m.id) throw new Error('A person cannot be their own parent');
      if (!same(m.parent_id)) throw new Error('Parent must be in the same family');
      let cur: string | null = m.parent_id;
      for (let hops = 0; cur && hops < 100; hops++) {
        if (cur === m.id) throw new Error('That would make someone their own ancestor');
        cur = all.find((x) => x.id === cur)?.parent_id ?? null;
      }
    }
    if (m.partner_id) {
      if (m.partner_id === m.id) throw new Error('A person cannot be their own partner');
      if (!same(m.partner_id)) throw new Error('Partner must be in the same family');
      if (m.partner_id === m.parent_id) throw new Error('A parent cannot also be the partner');
    }
  }

  /** Partner links stay mutual (sync_partner trigger). */
  private syncPartner(m: Row) {
    for (const x of this.rows('family_members')) {
      if (x.id === m.id) continue;
      if (x.partner_id === m.id && x.id !== m.partner_id) x.partner_id = null;
      if (m.partner_id && x.partner_id === m.partner_id) x.partner_id = null;
      if (x.id === m.partner_id) x.partner_id = m.id;
    }
  }

  deleteRow(table: string, r: Row) {
    const list = this.rows(table);
    const i = list.indexOf(r);
    if (i >= 0) list.splice(i, 1);
    const cascade = (t: string, pred: (x: Row) => boolean) => {
      for (const x of this.rows(t).filter(pred)) this.deleteRow(t, x);
    };
    if (table === 'planning_rooms') {
      cascade('planning_room_members', (x) => x.room_id === r.id);
      cascade('planning_messages', (x) => x.room_id === r.id);
    }
    if (table === 'savings_goals') cascade('wallet_transactions', (x) => x.goal_id === r.id);
    if (table === 'events') cascade('wishes', (x) => x.event_id === r.id);
    if (table === 'bills') cascade('bill_payments', (x) => x.bill_id === r.id);
    if (table === 'family_members') {
      cascade('events', (x) => x.source_member_id === r.id);
      for (const m of this.rows('family_members')) {
        if (m.parent_id === r.id) m.parent_id = null;
        if (m.partner_id === r.id) m.partner_id = null;
      }
    }
    if (table === 'pets') cascade('events', (x) => x.source_pet_id === r.id);
    this.emit(table, 'DELETE', null, r);
  }

  /** Birthday events follow each member's / pet's date of birth (like the SQL triggers). */
  private afterWrite(table: string, r: Row) {
    if (table !== 'family_members' && table !== 'pets') return;
    const key = table === 'pets' ? 'source_pet_id' : 'source_member_id';
    const events = this.rows('events');
    const existing = events.find((e) => e[key] === r.id);
    if (!r.dob) {
      if (existing) events.splice(events.indexOf(existing), 1);
      return;
    }
    const title = table === 'pets' ? `${r.name}'s birthday 🐾` : `${r.name}'s birthday`;
    if (existing) Object.assign(existing, { title, event_date: r.dob });
    else
      events.push({
        id: uuid(),
        family_id: r.family_id,
        kind: 'birthday',
        title,
        event_date: r.dob,
        recurs_yearly: true,
        honoree_member_ids: table === 'pets' ? [] : [r.id],
        relative_name: null,
        location: null,
        note: null,
        source_member_id: table === 'pets' ? null : r.id,
        source_pet_id: table === 'pets' ? r.id : null,
        created_by: null,
        created_at: new Date().toISOString(),
      });
  }

  private emit(table: string, event: string, row: Row | null, old: Row | null) {
    const subject = row ?? old!;
    for (const ch of this.channels) {
      for (const s of ch.subs) {
        if (s.table !== table || (s.event !== '*' && s.event !== event)) continue;
        if (s.filter && String(subject[s.filter[0]]) !== s.filter[1]) continue;
        if (row && !this.visible(table, row, this.uid)) continue;
        setTimeout(() => s.cb({ eventType: event, new: row ?? {}, old: old ?? {} }), 0);
      }
    }
  }

  // ---------- public API used by the app ----------
  from(table: string) {
    return new Query(this, table);
  }

  channel() {
    return new DemoChannel(this);
  }

  removeChannel(ch: DemoChannel) {
    this.channels.delete(ch);
    return Promise.resolve('ok');
  }

  storage = {
    from: () => ({
      upload: async () => ({ data: null, error: null }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
    }),
  };

  private session() {
    if (!this.uid) return null;
    const p = this.rows('profiles').find((x) => x.id === this.uid);
    return { access_token: 'demo', user: { id: this.uid, email: p?.email ?? 'demo@familyman.app' } };
  }

  private setUser(uid: string | null) {
    this.uid = uid;
    this.persist();
    const s = this.session();
    for (const l of this.authListeners) l(uid ? 'SIGNED_IN' : 'SIGNED_OUT', s);
  }

  auth = {
    getSession: async () => {
      await this.ready;
      return { data: { session: this.session() }, error: null };
    },
    onAuthStateChange: (cb: (event: string, session: any) => void) => {
      this.authListeners.add(cb);
      return { data: { subscription: { unsubscribe: () => this.authListeners.delete(cb) } } };
    },
    signInWithPassword: async ({ email }: { email: string; password: string }) => {
      await this.ready;
      const p = this.rows('profiles').find((x) => x.email?.toLowerCase() === email.toLowerCase());
      this.setUser(p ? p.id : DEMO_USERS[0]!.id);
      return { data: { session: this.session() }, error: null };
    },
    signUp: async ({ email, options }: { email: string; password: string; options?: { data?: Row } }) => {
      await this.ready;
      const id = uuid();
      this.rows('profiles').push({ id, email, full_name: options?.data?.full_name ?? '', phone: options?.data?.phone ?? null, avatar_url: null, created_at: new Date().toISOString() });
      this.setUser(id);
      return { data: { session: this.session(), user: { id } }, error: null };
    },
    signOut: async () => {
      this.setUser(null);
      return { error: null };
    },
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    startAutoRefresh: () => {},
    stopAutoRefresh: () => {},
  };

  // ---------- demo controls ----------
  demo = {
    users: () => DEMO_USERS,
    switchTo: (uid: string) => this.setUser(uid),
    reset: async () => {
      this.seed();
      this.setUser(DEMO_USERS[0]!.id);
    },
  };

  // ---------- server functions ----------
  async rpc(name: string, a: Row = {}): Promise<Result> {
    await this.ready;
    try {
      const data = this.call(name, a);
      this.persist();
      return { data, error: null };
    } catch (e: any) {
      return { data: null, error: { message: e?.message ?? String(e) } };
    }
  }

  private call(name: string, a: Row): any {
    const uid = this.uid;
    if (!uid) throw new Error('Not signed in');
    const me = this.myMember(uid);
    const isAdmin = me?.role === 'head' || me?.role === 'admin';
    const profile = this.rows('profiles').find((p) => p.id === uid);
    const sys = (family_id: string, body: string) => this.insertRow('messages', { family_id, sender_id: null, body, is_system: true });

    switch (name) {
      case 'create_family': {
        if (me) throw new Error('You already belong to a family');
        const fam = this.insertRow('families', { name: a.p_name, currency: 'INR', timezone: a.p_timezone ?? 'Asia/Kolkata', invite_code: uuid().slice(0, 8).toUpperCase(), created_by: uid });
        this.insertRow('family_members', { family_id: fam.id, user_id: uid, name: profile?.full_name || 'Me', relation: 'Self', role: 'head' });
        for (const m of a.p_members ?? []) if (m.name) this.insertRow('family_members', { family_id: fam.id, name: m.name, relation: m.relation ?? null });
        sys(fam.id, `${a.p_name} family group created by ${profile?.full_name || 'the head'}`);
        return fam.id;
      }
      case 'preview_invite': {
        const fam = this.rows('families').find((f) => f.invite_code === String(a.p_code).trim().toUpperCase());
        if (!fam) return [];
        const free = this.rows('family_members').filter((m) => m.family_id === fam.id && !m.user_id);
        if (!free.length) return [{ family_id: fam.id, family_name: fam.name, member_id: null, member_name: null, relation: null }];
        return free.map((m) => ({ family_id: fam.id, family_name: fam.name, member_id: m.id, member_name: m.name, relation: m.relation }));
      }
      case 'join_family': {
        if (me) throw new Error('You already belong to a family');
        const fam = this.rows('families').find((f) => f.invite_code === String(a.p_code).trim().toUpperCase());
        if (!fam) throw new Error('Invalid invite code');
        if (a.p_claim_member) {
          const m = this.rows('family_members').find((x) => x.id === a.p_claim_member && x.family_id === fam.id && !x.user_id);
          if (!m) throw new Error('That member is already linked to someone');
          m.user_id = uid;
        } else this.insertRow('family_members', { family_id: fam.id, user_id: uid, name: profile?.full_name || 'New member' });
        sys(fam.id, `${profile?.full_name || 'A new member'} joined the family`);
        return fam.id;
      }
      case 'set_family_head': {
        const target = this.rows('family_members').find((m) => m.id === a.p_member);
        if (!target || !isAdmin || target.family_id !== me!.family_id) throw new Error('Only a family admin can change the head');
        if (!target.user_id) throw new Error('The new head must have joined the app');
        for (const m of this.rows('family_members')) if (m.family_id === target.family_id && m.role === 'head') m.role = 'admin';
        target.role = 'head';
        sys(target.family_id, `${target.name} is now the head of the family`);
        return null;
      }
      case 'regenerate_invite_code': {
        if (!isAdmin) throw new Error('Only admins can do this');
        const fam = this.rows('families').find((f) => f.id === a.p_family)!;
        fam.invite_code = uuid().slice(0, 8).toUpperCase();
        return fam.invite_code;
      }
      case 'pay_bill': {
        const b = this.rows('bills').find((x) => x.id === a.p_bill && x.family_id === me?.family_id);
        if (!b) throw new Error('Bill not found');
        const amt = Number(a.p_amount ?? b.amount);
        const paidOn = a.p_paid_on ?? isoDate();
        const e = this.insertRow('expenses', { family_id: b.family_id, scope: 'family', amount: amt, category: 'Bills & Utilities', note: b.name, spent_on: paidOn, bill_id: b.id, member_id: b.assigned_member_id });
        this.insertRow('bill_payments', { bill_id: b.id, family_id: b.family_id, amount: amt, paid_on: paidOn, due_date: b.next_due_date, expense_id: e.id, paid_by: uid });
        const months = { monthly: 1, bimonthly: 2, quarterly: 3, half_yearly: 6, yearly: 12 }[b.frequency as string];
        if (months) b.next_due_date = addMonths(b.next_due_date, months);
        else b.active = false;
        return e.id;
      }
      case 'leave_family': {
        if (!me) return null;
        if (me.role === 'head' && this.rows('family_members').some((m) => m.family_id === me.family_id && m.user_id && m.id !== me.id))
          throw new Error('Choose a new head before leaving');
        me.user_id = null;
        me.role = 'member';
        this.setUser(uid);
        return null;
      }
      case 'ack_note': {
        const n = this.rows('notes').find((x) => x.id === a.p_note);
        if (!n || !me) throw new Error('Note not found');
        if (!n.seen_by_member_ids.includes(me.id)) n.seen_by_member_ids = [...n.seen_by_member_ids, me.id];
        this.emit('notes', 'UPDATE', n, n);
        return null;
      }
      case 'create_planning_room': {
        if (!me) throw new Error('Join a family first');
        const today = this.familyToday();
        let honorees: string[] = a.p_honorees ?? [];
        if (a.p_event) {
          const ev = this.rows('events').find((e) => e.id === a.p_event && e.family_id === me.family_id);
          if (!ev) throw new Error('Event not found');
          honorees = [...new Set([...honorees, ...ev.honoree_member_ids])];
          const next = nextOccurrence(ev, today);
          if (a.p_ends_on > next) throw new Error(`A planning chat must end on or before the event date (${next})`);
        }
        if (!a.p_ends_on || a.p_ends_on < today) throw new Error('Pick an end date from today onwards');
        if (a.p_ends_on > addDays(today, 90)) throw new Error('Planning chats can last at most 90 days');
        if (honorees.includes(me.id)) throw new Error('You cannot plan a surprise for yourself');
        const room = this.insertRow('planning_rooms', { family_id: me.family_id, event_id: a.p_event ?? null, title: String(a.p_title).trim(), ends_on: a.p_ends_on, honoree_member_ids: honorees, created_by: uid });
        this.insertRow('planning_room_members', { room_id: room.id, user_id: uid });
        for (const m of this.rows('family_members'))
          if ((a.p_members ?? []).includes(m.id) && m.family_id === me.family_id && m.user_id && m.user_id !== uid && !honorees.includes(m.id))
            this.insertRow('planning_room_members', { room_id: room.id, user_id: m.user_id });
        this.insertRow('planning_messages', { room_id: room.id, sender_id: null, is_system: true, body: `${me.name} started this secret plan. It closes automatically after ${a.p_ends_on}.` });
        return room.id;
      }
      case 'add_planning_members': {
        if (!this.canUseRoom(a.p_room, uid)) throw new Error('This planning chat is closed');
        const room = this.rows('planning_rooms').find((r) => r.id === a.p_room)!;
        for (const m of this.rows('family_members'))
          if (a.p_members.includes(m.id) && m.user_id && !room.honoree_member_ids.includes(m.id) && !this.rows('planning_room_members').some((x) => x.room_id === room.id && x.user_id === m.user_id))
            this.insertRow('planning_room_members', { room_id: room.id, user_id: m.user_id });
        return null;
      }
      case 'purge_expired_planning_rooms': {
        const today = this.familyToday();
        const old = this.rows('planning_rooms').filter((r) => r.ends_on < today);
        for (const r of old) this.deleteRow('planning_rooms', r);
        for (const m of this.rows('planning_messages').filter((x) => this.messageExpired(x))) this.deleteRow('planning_messages', m);
        return old.length;
      }
      case 'set_room_place': {
        if (!this.canUseRoom(a.p_room, uid)) throw new Error('This planning chat is closed');
        if (!['calendar', 'chat', 'more', 'budget', 'savings', 'vehicles'].includes(a.p_place)) throw new Error('Unknown place');
        const room = this.rows('planning_rooms').find((r) => r.id === a.p_room)!;
        room.hide_in = a.p_place;
        this.emit('planning_rooms', 'UPDATE', room, room);
        return null;
      }
      case 'set_room_disappearing': {
        if (!this.canUseRoom(a.p_room, uid)) throw new Error('This planning chat is closed');
        if (a.p_minutes != null && ![60, 1440, 10080].includes(a.p_minutes)) throw new Error('Choose 1 hour, 24 hours or 7 days');
        const room = this.rows('planning_rooms').find((r) => r.id === a.p_room)!;
        room.message_ttl_minutes = a.p_minutes ?? null;
        this.emit('planning_rooms', 'UPDATE', room, room);
        const label = { 60: '1 hour', 1440: '24 hours', 10080: '7 days' }[a.p_minutes as 60] ;
        this.insertRow('planning_messages', {
          room_id: room.id,
          sender_id: null,
          is_system: true,
          body: a.p_minutes == null ? `${me?.name} turned off disappearing messages` : `${me?.name} turned on disappearing messages: new and old messages vanish after ${label}`,
        });
        return null;
      }
      default:
        throw new Error(`Unknown function ${name}`);
    }
  }
}
