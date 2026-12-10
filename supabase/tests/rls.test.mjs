// Runs the FamilyMan migrations on PGlite with minimal Supabase stubs and checks key rules.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const migDir = process.argv[2];
const db = new PGlite();

const stubs = `
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $$;
create publication supabase_realtime;
`;

let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++; };

await db.exec(stubs);
for (const f of fs.readdirSync(migDir).sort()) {
  try { await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8')); console.log('applied', f); }
  catch (e) { console.log('MIGRATION ERROR in', f, '\n', e.message); process.exit(1); }
}
await db.exec(`
grant usage on schema public, auth, storage to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function auth.uid() to authenticated;
grant all on storage.objects to authenticated;
`);

const U = { dad: '11111111-1111-1111-1111-111111111111', mom: '22222222-2222-2222-2222-222222222222', son: '33333333-3333-3333-3333-333333333333', other: '44444444-4444-4444-4444-444444444444' };
for (const [n, id] of Object.entries(U)) await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [id, { full_name: n[0].toUpperCase() + n.slice(1) }]);
ok((await db.query('select count(*)::int c from profiles')).rows[0].c === 4, 'profiles created by signup trigger');

// Run SQL as an app user (RLS applies).
async function as(uid, sql, params = []) {
  await db.exec(`reset role; select set_config('request.uid', '${uid}', false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
async function fails(uid, sql, params = []) {
  try { await as(uid, sql, params); return null; } catch (e) { return e.message; }
}

const fid = (await as(U.dad, `select create_family('The Test Family', '[{"name":"Grandma","relation":"Grandparent"}]', 'Asia/Kolkata') id`)).rows[0].id;
ok(!!fid, 'dad creates family');
const head = (await as(U.dad, `select role from family_members where user_id = $1`, [U.dad])).rows[0];
ok(head?.role === 'head', 'creator is head');
const code = (await as(U.dad, 'select invite_code from families')).rows[0].invite_code;
ok(/^[0-9A-F]{8}$/.test(code), 'invite code generated: ' + code);
ok((await as(U.dad, 'select count(*)::int c from messages')).rows[0].c === 1, 'family group chat created with system message');

ok((await as(U.other, 'select count(*)::int c from families')).rows[0].c === 0, 'outsider cannot see the family');
await as(U.mom, 'select join_family($1)', [code.toLowerCase()]);
await as(U.son, 'select join_family($1)', [code]);
ok((await as(U.mom, 'select count(*)::int c from family_members')).rows[0].c === 4, 'mom and son joined via code');
ok(!!(await fails(U.son, `update family_members set role = 'head' where user_id = $1`, [U.son])), 'member cannot make himself head');

// Expenses privacy
await as(U.son, `insert into expenses (family_id, scope, amount, category) values ($1, 'personal', 100, 'Food & Dining')`, [fid]);
await as(U.son, `insert into expenses (family_id, scope, amount, category) values ($1, 'family', 250, 'Groceries')`, [fid]);
ok((await as(U.dad, 'select count(*)::int c from expenses')).rows[0].c === 1, "son's personal expense is hidden from dad; family one visible");

// Bills
const bill = (await as(U.mom, `insert into bills (family_id, name, amount, frequency, next_due_date) values ($1, 'Jio', 299, 'monthly', '2026-12-15') returning id`, [fid])).rows[0].id;
await as(U.son, 'select pay_bill($1)', [bill]);
const b2 = (await as(U.dad, 'select next_due_date::text d from bills where id = $1', [bill])).rows[0].d;
ok(b2 === '2027-01-15', 'pay_bill moves due date a month ahead: ' + b2);
ok((await as(U.dad, `select count(*)::int c from expenses where bill_id is not null`)).rows[0].c === 1, 'paying a bill records a family expense');

// Budgets: only admins set family budgets
ok(!!(await fails(U.son, `insert into budgets (family_id, scope, year, month, amount) values ($1, 'family', 2026, 12, 50000)`, [fid])), 'non-admin cannot set family budget');
await as(U.dad, `insert into budgets (family_id, scope, year, month, amount) values ($1, 'family', 2026, 12, 50000)`, [fid]);

// Head change
const momMember = (await as(U.dad, 'select id from family_members where user_id = $1', [U.mom])).rows[0].id;
await as(U.dad, 'select set_family_head($1)', [momMember]);
const roles = (await as(U.dad, 'select user_id, role from family_members where user_id is not null order by role')).rows;
ok(roles.find((r) => r.user_id === U.mom).role === 'head' && roles.find((r) => r.user_id === U.dad).role === 'admin', 'head handed over to mom; dad stays admin');

// Birthdays from DOB
const today = (await db.query(`select (now() at time zone 'Asia/Kolkata')::date::text d`)).rows[0].d;
const [ty, tm, td] = today.split('-').map(Number);
const bday = new Date(Date.UTC(ty - 50, tm - 1, td + 10)).toISOString().slice(0, 10); // mom turns 50 in 10 days
await as(U.mom, `update family_members set dob = $1 where id = $2`, [bday, momMember]);
const ev = (await as(U.dad, `select * from events where source_member_id = $1`, [momMember])).rows[0];
ok(ev?.kind === 'birthday' && ev.honoree_member_ids[0] === momMember, 'birthday event auto-created from DOB');
ok(!!(await fails(U.dad, 'delete from events where id = $1', [ev.id])) || (await as(U.dad, 'select count(*)::int c from events')).rows[0].c === 1, 'auto birthday cannot be deleted directly');

// Secret planning chat
const dadMember = (await as(U.dad, 'select id from family_members where user_id = $1', [U.dad])).rows[0].id;
const sonMember = (await as(U.dad, 'select id from family_members where user_id = $1', [U.son])).rows[0].id;
const evNext = (await db.query('select next_occurrence(e, $2::date)::text d from events e where id = $1', [ev.id, today])).rows[0].d;
ok(!!(await fails(U.dad, 'select create_planning_room($1, ($2::date + 1), $3, $4, $5)', ['Too long', evNext, ev.id, [], [sonMember]])), 'planning chat cannot outlive the event date');
ok(!!(await fails(U.dad, `select create_planning_room('No end', null, null, $1, $2)`, [[momMember], [sonMember]])), 'planning chat must have an end date');
ok(!!(await fails(U.dad, `select create_planning_room('Forever', current_date + 200, null, $1, $2)`, [[momMember], [sonMember]])), 'planning chat cannot exceed 90 days');
ok(!!(await fails(U.mom, 'select create_planning_room($1, $2::date, $3, $4, $5)', ['Self', evNext, ev.id, [], [sonMember]])), 'hero cannot plan own surprise');

const room = (await as(U.dad, 'select create_planning_room($1, $2::date, $3, $4, $5) id', ["Mom's 50th", evNext, ev.id, [], [sonMember, momMember]])).rows[0].id;
ok(!!room, 'dad creates secret chat (mom silently excluded even though passed in)');
ok((await as(U.son, 'select count(*)::int c from planning_rooms')).rows[0].c === 1, 'son sees the secret chat');
ok((await as(U.mom, 'select count(*)::int c from planning_rooms')).rows[0].c === 0, 'MOM CANNOT SEE the secret chat');
await as(U.son, `insert into planning_messages (room_id, sender_id, body) values ($1, $2, 'I will get the cake')`, [room, U.son]);
ok((await as(U.mom, 'select count(*)::int c from planning_messages')).rows[0].c === 0, 'mom cannot read secret messages');
ok(!!(await fails(U.mom, `insert into planning_messages (room_id, sender_id, body) values ($1, $2, 'hi')`, [room, U.mom])), 'mom cannot post into it');
ok(!!(await fails(U.dad, 'select add_planning_members($1, $2)', [room, [momMember]])) || (await as(U.dad, 'select count(*)::int c from planning_room_members')).rows[0].c === 2, 'mom cannot be added later');
ok(!!(await fails(U.dad, 'insert into planning_room_members (room_id, user_id) values ($1, $2)', [room, U.mom])), 'direct insert of hero blocked');

// Expiry: move end date into the past -> invisible and purged
await db.query(`update planning_rooms set ends_on = current_date - 2 where id = $1`, [room]);
ok((await as(U.son, 'select count(*)::int c from planning_rooms')).rows[0].c === 0, 'expired chat hidden from participants');
const purged = (await as(U.son, 'select purge_expired_planning_rooms() n')).rows[0].n;
ok(purged === 1 && (await db.query('select count(*)::int c from planning_messages')).rows[0].c === 0, 'expired chat and messages deleted');


// Disappearing messages
const room2 = (await as(U.dad, 'select create_planning_room($1, $2::date, $3, $4, $5) id', ['Second plan', evNext, ev.id, [], [sonMember]])).rows[0].id;
ok(!!(await fails(U.son, 'select set_room_disappearing($1, 5)', [room2])), 'invalid timer rejected');
await as(U.son, 'select set_room_disappearing($1, 60)', [room2]);
await as(U.son, `insert into planning_messages (room_id, sender_id, body) values ($1, $2, 'fresh')`, [room2, U.son]);
await db.query(`insert into planning_messages (room_id, sender_id, body, created_at) values ($1, $2, 'old', now() - interval '2 hours')`, [room2, U.son]);
const vis = (await as(U.dad, 'select body from planning_messages where room_id = $1 and not is_system', [room2])).rows.map((r) => r.body);
ok(vis.length === 1 && vis[0] === 'fresh', 'message older than the timer is hidden: ' + JSON.stringify(vis));
ok((await as(U.mom, 'select count(*)::int c from planning_messages')).rows[0].c === 0, 'mom still sees nothing');
await as(U.dad, 'select purge_expired_planning_rooms()');
ok((await db.query(`select count(*)::int c from planning_messages where body = 'old'`)).rows[0].c === 0, 'purge deletes timed-out messages');

// Hiding place
ok((await as(U.son, 'select hide_in from planning_rooms where id = $1', [room2])).rows[0].hide_in === 'calendar', 'default hiding place is calendar');
await as(U.son, `select set_room_place($1, 'budget')`, [room2]);
ok((await as(U.dad, 'select hide_in from planning_rooms where id = $1', [room2])).rows[0].hide_in === 'budget', 'participant moves the hiding place');
ok(!!(await fails(U.son, `select set_room_place($1, 'home')`, [room2])), 'unknown place rejected');
ok(!!(await fails(U.mom, `select set_room_place($1, 'chat')`, [room2])), 'hero cannot touch the plan');

// Family tree links
await as(U.son, 'update family_members set parent_id = $1 where id = $2', [dadMember, sonMember]);
await as(U.son, 'update family_members set partner_id = $1 where id = $2', [momMember, dadMember]);
ok((await as(U.mom, 'select partner_id from family_members where id = $1', [momMember])).rows[0].partner_id === dadMember, 'partner link is mutual');
ok(!!(await fails(U.dad, 'update family_members set parent_id = $1 where id = $2', [sonMember, dadMember])), 'ancestor loop rejected');
ok(!!(await fails(U.dad, 'update family_members set parent_id = id where id = $1', [dadMember])), 'own parent rejected');
const otherFam = (await db.query(`insert into families (name, created_by, invite_code) values ('Other', $1, 'OTHER123') returning id`, [U.other])).rows[0].id;
const stranger = (await db.query(`insert into family_members (family_id, name) values ($1, 'Stranger') returning id`, [otherFam])).rows[0].id;
ok(!!(await fails(U.dad, 'update family_members set parent_id = $1 where id = $2', [stranger, sonMember])), 'cross-family parent rejected');
const aunt = (await as(U.dad, `insert into family_members (family_id, name) values ($1, 'Aunt') returning id`, [fid])).rows[0].id;
await as(U.dad, 'update family_members set partner_id = $1 where id = $2', [aunt, dadMember]);
ok((await as(U.dad, 'select partner_id from family_members where id = $1', [momMember])).rows[0].partner_id === null, 'old partner unlinked when relinking');
await as(U.dad, 'update family_members set partner_id = $1 where id = $2', [momMember, dadMember]);
await as(U.dad, 'delete from family_members where id = $1', [aunt]);

// Notes & wishes
const note = (await as(U.son, `insert into notes (family_id, author_id, body, mention_member_ids) values ($1, $2, '@Dad taking your bike', $3) returning id`, [fid, U.son, [dadMember]])).rows[0].id;
await as(U.dad, 'select ack_note($1)', [note]);
ok((await as(U.dad, 'select seen_by_member_ids from notes')).rows[0].seen_by_member_ids[0] === dadMember, 'mentioned person can mark note "Got it"');
ok(!!(await fails(U.dad, `update notes set body = 'edited' where id = $1`, [note])) || (await as(U.dad, 'select body from notes')).rows[0].body !== 'edited', "others cannot edit someone's note");
await as(U.son, `insert into wishes (family_id, event_id, occurs_on, author_id, body) values ($1, $2, $3, $4, 'Happy birthday Mom!')`, [fid, ev.id, evNext, U.son]);
ok((await as(U.mom, 'select count(*)::int c from wishes')).rows[0].c === 1, 'hero sees wishes');

// Storage policy: upload into own family folder only
ok(!(await fails(U.dad, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [fid + '/a.jpg'])), 'upload to own family folder allowed');
ok(!!(await fails(U.other, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [fid + '/b.jpg'])), 'outsider upload to family folder blocked');
ok(!(await fails(U.other, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, ['users/' + U.other + '/me.jpg'])), 'upload to own user folder allowed');

console.log(failures ? `\n${failures} FAILED` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
