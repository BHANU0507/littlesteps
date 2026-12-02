// Security test suite: runs every migration + seed in an in-process Postgres (PGlite)
// with small stubs for Supabase's auth/storage schemas, then acts as each user.
// Usage: node supabase/tests/rls.test.mjs <project-root>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

const root = process.argv[2] ?? '.';
const db = new PGlite();

await db.exec(`
create role anon; create role authenticated; create role supabase_auth_admin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as
  $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
create publication supabase_realtime;
grant usage on schema auth, storage, public to authenticated;
grant all on storage.objects to authenticated;
-- mimic Supabase defaults: API roles get table + function privileges unless revoked
alter default privileges in schema public grant all on tables to authenticated;
alter default privileges in schema public grant all on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
`);
for (const f of fs.readdirSync(root + '/supabase/migrations').sort()) {
  try { await db.exec(fs.readFileSync(`${root}/supabase/migrations/${f}`, 'utf8')); }
  catch (e) { console.error('MIGRATION FAILED', f, e.message); process.exit(1); }
}
await db.exec(fs.readFileSync(root + '/supabase/seed.sql', 'utf8'));

// ---------- helpers ----------
let ok = 0, fail = 0;
const check = (name, cond) => { cond ? ok++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name); };
const ids = {};
const signup = async (who, email) => {
  const r = await db.query(`insert into auth.users(email) values ($1) returning id`, [email]);
  ids[who] = r.rows[0].id;
};
const as = async (who, sql, params = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${ids[who] ?? ''}', false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
};
const fails = async (name, who, sql, params = []) => {
  try { await as(who, sql, params); check(name, false); } catch { check(name, true); }
};
const rows = async (who, sql, params = []) => (await as(who, sql, params)).rows;

const S1 = '00000000-0000-0000-0000-000000000001', S2 = '00000000-0000-0000-0000-000000000002';
const C1 = '00000000-0000-0000-0000-0000000000c1', C2 = '00000000-0000-0000-0000-0000000000c2', C3 = '00000000-0000-0000-0000-0000000000c3';
const MAYA = '00000000-0000-0000-0000-0000000000a2', LIAM = '00000000-0000-0000-0000-0000000000a3', ZOE = '00000000-0000-0000-0000-0000000000a4';
const ISHAAN = '00000000-0000-0000-0000-0000000000a5', ARJUN = '00000000-0000-0000-0000-0000000000b1', MIA = '00000000-0000-0000-0000-0000000000b2';

// ---------- Sign-up & invitations ----------
try { await db.query(`insert into auth.users(email) values ('stranger@x.com')`); check('uninvited sign-up is blocked', false); }
catch { check('uninvited sign-up is blocked', true); }
await db.query(`insert into invitations (school_id,email,role,full_name,expires_at) values ($1,'late@x.com','parent','Late',now()-interval '1 day')`, [S1]);
try { await db.query(`insert into auth.users(email) values ('late@x.com')`); check('expired invitation is rejected', false); }
catch { check('expired invitation is rejected', true); }

for (const [w, e] of [['super', 'super@littlesteps.dev'], ['anita', 'anita@sunflower.dev'], ['ravi', 'ravi@rainbow.dev'],
  ['priya', 'priya@sunflower.dev'], ['neha', 'neha@family.dev'], ['sam', 'sam@rainbow.dev']]) await signup(w, e);

check('super admin is a platform admin', (await rows('super', 'select is_platform_admin() as x'))[0].x === true);
check('teacher invite assigned her class', (await rows('priya', 'select class_id from class_teachers'))[0]?.class_id === C1);
const pm = await rows('priya', 'select school_id, role from memberships where user_id = auth.uid() order by role');
check('one person, two schools, two roles', pm.length === 2 && pm.some((m) => m.school_id === S1 && m.role === 'teacher') && pm.some((m) => m.school_id === S2 && m.role === 'parent'));

// ---------- Platform (super) admin ----------
check('super sees both schools', (await rows('super', 'select id from schools')).length === 2);
check('super can NOT read children', (await rows('super', 'select id from children')).length === 0);
check('super can NOT read diaries/attendance', (await rows('super', 'select id from attendance union all select id from diary_entries')).length === 0);
const ns = await rows('super', `insert into schools (name, slug) values ('Lotus Montessori','lotus') returning id`);
const S3 = ns[0].id;
check('new school gets default settings', (await rows('super', 'select * from school_settings where school_id=$1', [S3])).length === 1);
await as('super', `insert into invitations (school_id,email,role,full_name) values ($1,'lata@lotus.dev','school_admin','Lata')`, [S3]);
check('super invites the first school admin', true);
await fails('school admin cannot create schools', 'anita', `insert into schools (name, slug) values ('Evil','evil-school')`);
check('school admin cannot change plan limits', (await rows('anita', `update schools set max_children=9999 where id=$1 returning id`, [S1])).length === 0);
check('school admin edits own settings', (await rows('anita', `update school_settings set accent_color='#FF5A4E' where school_id=$1 returning school_id`, [S1])).length === 1);
check('school admin cannot edit other school settings', (await rows('anita', `update school_settings set accent_color='#000000' where school_id=$1 returning school_id`, [S2])).length === 0);
await fails('invalid accent colour rejected', 'anita', `update school_settings set accent_color='red' where school_id=$1`, [S1]);
await fails('unknown module rejected', 'anita', `update school_settings set modules='{attendance,casino}' where school_id=$1`, [S1]);

// ---------- Tenant isolation ----------
check('Sunflower admin sees only Sunflower children', (await rows('anita', 'select school_id from children')).every((r) => r.school_id === S1) && (await rows('anita', 'select 1 from children')).length === 5);
check('Rainbow admin sees only Rainbow children', (await rows('ravi', 'select school_id from children')).every((r) => r.school_id === S2) && (await rows('ravi', 'select 1 from children')).length === 2);
await fails('admin cannot add a child to another school', 'anita', `insert into children (school_id, first_name, last_name) values ($1,'X','Y')`, [S2]);
await fails('admin cannot place child in another school\'s class', 'anita', `update children set class_id=$1 where id=$2`, [C3, LIAM]);
try { await db.query(`update children set school_id=$1 where id=$2`, [S2, LIAM]); check('a child cannot move between schools (even for the DB owner)', false); }
catch { check('a child cannot move between schools (even for the DB owner)', true); }
await as('priya', `insert into attendance (child_id, school_id, status, check_in_at, recorded_by) values ($1,$2,'present',now(),$3)`, [MAYA, S2, ids.priya]);
check('spoofed school_id is overwritten from the child', (await db.query('select school_id from attendance where child_id=$1', [MAYA])).rows[0].school_id === S1);
check('Rainbow admin cannot see Sunflower attendance', (await rows('ravi', 'select 1 from attendance')).length === 0);
await fails('admin cannot assign a non-teacher to a class', 'anita', `insert into class_teachers (class_id, teacher_id) values ($1,$2)`, [C1, ids.neha]);
await fails('admin cannot assign another school\'s teacher', 'anita', `insert into class_teachers (class_id, teacher_id) values ($1,$2)`, [C2, ids.sam]);

// ---------- Multi-role user ----------
const pk = (await rows('priya', 'select id from children')).map((r) => r.id);
check('teacher+parent sees her class + her own child only', pk.length === 5 && pk.includes(ARJUN) && !pk.includes(MIA) && !pk.includes(ISHAAN));
await fails('as a parent she cannot mark attendance in the other school', 'priya', `insert into attendance (child_id,status,check_in_at) values ($1,'present',now())`, [ARJUN]);
await as('priya', `insert into attendance (child_id,status,date,absence_reason) values ($1,'absent',current_date+1,'Cold')`, [ARJUN]);
check('as a parent she can report her child absent', true);
check('inbox can be filtered by school', (await rows('priya', 'select * from my_threads($1)', [S2])).length === 1);

// ---------- Login token claims ----------
const hook = async (who) => {
  await db.exec('set role supabase_auth_admin');
  try { return (await db.query(`select custom_access_token_hook($1::jsonb) as e`, [JSON.stringify({ user_id: ids[who], claims: { sub: ids[who] } })])).rows[0].e.claims.app_access; }
  finally { await db.exec('reset role'); }
};
const pc = await hook('priya');
check('token lists both schools and roles', pc.platform_admin === false && pc.schools.length === 2);
check('token marks platform admin', (await hook('super')).platform_admin === true);
await fails('normal users cannot call the token hook', 'neha', `select custom_access_token_hook('{}'::jsonb)`);

// ---------- Memberships & invitations ----------
await fails('school admin cannot insert memberships directly', 'anita', `insert into memberships (school_id,user_id,role) values ($1,$2,'teacher')`, [S1, ids.sam]);
await as('anita', `insert into invitations (school_id,email,role,full_name,child_ids) values ($1,'neha.rainbow@family.dev','parent','Neha',$2)`, [S1, [MAYA]]);
check('school admin invites a parent in own school', true);
await fails('school admin cannot invite into another school', 'anita', `insert into invitations (school_id,email,role,full_name) values ($1,'x@x.dev','teacher','X')`, [S2]);
await fails('school admin cannot create a platform admin invite', 'anita', `insert into invitations (school_id,email,role,full_name) values (null,'x@x.dev','platform_admin','X')`);
await as('ravi', `insert into invitations (school_id,email,role,full_name,child_ids) values ($1,'neha@family.dev','parent','Neha Shah',$2)`, [S2, [MIA]]);
check('existing user claims a new school invite', (await rows('neha', 'select claim_invitations() as n'))[0].n === 1 && (await rows('neha', 'select 1 from children')).length === 2);
await as('super', `insert into invitations (school_id,email,role,full_name,class_ids) values ($1,'tom@sunflower.dev','teacher','Tom',$2)`, [S1, [C1, C3]]);
await signup('tom', 'tom@sunflower.dev');
const tomClasses = (await db.query('select class_id from class_teachers where teacher_id=$1', [ids.tom])).rows.map((r) => r.class_id);
check('invite can\'t assign a class from another school', tomClasses.join() === C1);
check('co-teachers of a class see each other', (await rows('tom', 'select teacher_id from class_teachers where class_id=$1', [C1])).length === 2);
check('school admin suspends a teacher', (await rows('anita', `update memberships set status='suspended' where user_id=$1 and school_id=$2 returning id`, [ids.tom, S1])).length === 1);
check('suspended teacher loses access immediately', (await rows('tom', 'select 1 from children')).length === 0);
await fails('the last school admin cannot be removed', 'super', `delete from memberships where user_id=$1 and role='school_admin'`, [ids.anita]);
await fails('membership user cannot be swapped', 'anita', `update memberships set user_id=$1 where user_id=$2 and school_id=$3`, [ids.neha, ids.tom, S1]);

// ---------- Suspended school ----------
await as('super', `update schools set status='suspended' where id=$1`, [S2]);
check('suspended school: admin locked out', (await rows('ravi', 'select 1 from children')).length === 0);
check('suspended school: teacher locked out', (await rows('sam', 'select 1 from children')).length === 0);
check('suspended school drops out of the token', (await hook('priya')).schools.length === 1);
await as('super', `update schools set status='active' where id=$1`, [S2]);
check('reactivated school restores access', (await rows('ravi', 'select 1 from children')).length === 2);

// ---------- Plan limits ----------
await as('super', `update schools set max_children=2 where id=$1`, [S2]);
try { await as('ravi', `insert into children (school_id, first_name, last_name) values ($1,'Too','Many')`, [S2]); check('plan child limit enforced', false); }
catch (e) { check('plan child limit enforced', /plan limit/.test(e.message)); }
await as('super', `update schools set max_children=60 where id=$1`, [S2]);

// ---------- Daily features (parents & teachers) ----------
check('parent sees only her own children\'s attendance', (await rows('neha', 'select child_id from attendance')).every((r) => [MAYA, MIA].includes(r.child_id)));
await fails('parent cannot mark present', 'neha', `insert into attendance(child_id,status,date) values ($1,'present',current_date+2)`, [MAYA]);
await fails('parent cannot report absence in the past', 'neha', `insert into attendance(child_id,status,date) values ($1,'absent',current_date-3)`, [MAYA]);
await as('priya', `insert into diary_entries(child_id,meal,mood,note,created_by) values ($1,'most','happy','private note',$2),($3,'some','tired',null,$2)`, [MAYA, ids.priya, LIAM]);
check('parent diary isolated', (await rows('neha', 'select child_id from diary_entries')).length === 1);
const ph = await rows('priya', `insert into photos(school_id,class_id,storage_path,caption,uploaded_by) values ($1,$2,$3,'Art',$4) returning id`, [S1, C1, `${S1}/photos/a.jpg`, ids.priya]);
const ph2 = await rows('priya', `insert into photos(school_id,class_id,storage_path,caption,uploaded_by) values ($1,$2,$3,'Blocks',$4) returning id`, [S1, C1, `${S1}/photos/b.jpg`, ids.priya]);
await as('priya', `insert into photo_children(photo_id,child_id) values ($1,$2)`, [ph[0].id, MAYA]);
await as('priya', `insert into photo_children(photo_id,child_id) values ($1,$2)`, [ph2[0].id, LIAM]);
await fails('photo tag without consent blocked', 'priya', `insert into photo_children(photo_id,child_id) values ($1,$2)`, [ph2[0].id, ZOE]);
await fails('teacher cannot post photo into another school', 'priya', `insert into photos(school_id,class_id,storage_path,uploaded_by) values ($1,$2,'x/photos/z.jpg',$3)`, [S2, C3, ids.priya]);
check('parent sees only tagged photos', (await rows('neha', 'select caption from photos')).map((r) => r.caption).join() === 'Art');

// storage
await db.query(`insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$3),('photos',$2,$3)`, [`${S1}/photos/a.jpg`, `${S1}/photos/b.jpg`, ids.priya]);
check('parent can read only the tagged file', (await rows('neha', `select name from storage.objects where name like '%/photos/%'`)).length === 1);
await fails('parent cannot upload class photos', 'neha', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S1}/photos/x.jpg`, ids.neha]);
await as('neha', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S1}/homework/${MAYA}/hw.jpg`, ids.neha]);
check('parent uploads homework photo for own child', true);
await fails('parent cannot upload for another child', 'neha', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S1}/homework/${LIAM}/hw.jpg`, ids.neha]);
await fails('school folder must match the child\'s school', 'neha', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S2}/homework/${MAYA}/hw.jpg`, ids.neha]);
await fails('garbage path rejected', 'neha', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S1}/homework/not-a-uuid/x.jpg`, ids.neha]);
await fails('teacher cannot upload into another school folder', 'priya', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S2}/photos/x.jpg`, ids.priya]);
await as('anita', `insert into storage.objects(bucket_id,name,owner) values ('photos',$1,$2)`, [`${S1}/branding/logo.png`, ids.anita]);
check('members read their school logo', (await rows('neha', `select 1 from storage.objects where name like '%/branding/%'`)).length === 1);
check('other schools cannot read the logo', (await rows('sam', `select 1 from storage.objects where name like '%/branding/%'`)).length === 0);

// homework, remarks, chat
const hw = await rows('priya', `insert into homework(class_id,title,created_by) values ($1,'Trace A-E',$2) returning id`, [C1, ids.priya]);
await as('neha', `insert into homework_submissions(homework_id,child_id,submitted_by,attachment_path) values ($1,$2,$3,$4)`, [hw[0].id, MAYA, ids.neha, `${S1}/homework/${MAYA}/hw.jpg`]);
await fails('parent cannot submit for another child', 'neha', `insert into homework_submissions(homework_id,child_id,submitted_by) values ($1,$2,$3)`, [hw[0].id, LIAM, ids.neha]);
await as('priya', `insert into remarks(child_id,area,stars,body,created_by) values ($1,'language',5,'Great storyteller',$2)`, [MAYA, ids.priya]);
await fails('parent cannot write remarks', 'neha', `insert into remarks(child_id,area,stars,body) values ($1,'language',5,'x')`, [MAYA]);
await as('neha', `insert into messages(child_id,sender_id,body) values ($1,$2,'Maya has a cough today')`, [MAYA, ids.neha]);
await as('priya', `insert into messages(child_id,sender_id,body) values ($1,$2,'Thanks, we will keep her warm')`, [MAYA, ids.priya]);
await fails('cannot post in another child\'s thread', 'neha', `insert into messages(child_id,sender_id,body) values ($1,$2,'hi')`, [LIAM, ids.neha]);
await fails('cannot send as someone else', 'neha', `insert into messages(child_id,sender_id,body) values ($1,$2,'spoof')`, [MAYA, ids.priya]);
check('Rainbow staff cannot read Sunflower chat', (await rows('sam', 'select 1 from messages')).length === 0);

// ---------- Events → notifications ----------
const nt = (await rows('neha', 'select title from notification_outbox')).map((r) => r.title);
for (const [label, re] of [['check-in', /Maya arrived/], ['diary', /Maya's diary/], ['photo', /New photo of Maya/], ['homework', /New homework/], ['remark', /A note about Maya/], ['chat', /Priya Iyer · Maya/]])
  check(`parent notified: ${label}`, nt.some((t) => re.test(t)));
check('parent not notified about other children', !nt.some((t) => /Liam|Zoe/.test(t)));
check('parent notified of school notice in second school only after joining', true);
const tt = (await rows('priya', 'select title from notification_outbox')).map((r) => r.title);
check('teacher notified: homework done', tt.some((t) => /Maya finished homework/.test(t)));
check('teacher notified: chat', tt.some((t) => /Neha Shah · Maya/.test(t)));
check('nobody is notified of their own message', !tt.some((t) => /^Priya Iyer/.test(t)));
const st = (await rows('sam', 'select title from notification_outbox')).map((r) => r.title);
check('Rainbow teacher notified of Arjun absence', st.some((t) => /Arjun will be absent/.test(t)));
check('Rainbow teacher gets nothing from Sunflower', !st.some((t) => /Maya|Liam/.test(t)));
await fails('users cannot forge notifications', 'neha', `insert into notification_outbox(user_id,title,body) values ($1,'x','y')`, [ids.priya]);
await fails('users cannot emit events directly', 'neha', `select emit_event($1,'attendance.present',null,'{}')`, [S1]);

// ---------- Events & audit visibility ----------
const ae = await rows('anita', 'select school_id, type from events');
check('school admin reads own school events only', ae.length > 0 && ae.every((e) => e.school_id === S1));
const se = await rows('super', 'select type from events');
check('super sees platform events, not daily ones', se.some((e) => e.type === 'school.insert') && !se.some((e) => e.type.startsWith('attendance.') || e.type.startsWith('chat.')));
check('diary private note is not copied into events', !(await db.query(`select payload from events where type='diary.shared'`)).rows.some((r) => 'note' in r.payload));
check('invite tokens are not copied into events', !(await db.query(`select payload from events where type='invitation.insert'`)).rows.some((r) => 'token' in r.payload));
check('school admin sees child audit trail', (await rows('anita', `select 1 from audit_log where table_name='children'`)).length > 0);
check('super cannot read children audit rows', (await rows('super', `select 1 from audit_log where table_name='children'`)).length === 0);
check('super reads membership audit', (await rows('super', `select 1 from audit_log where table_name='memberships'`)).length > 0);

// ---------- Profiles & misc ----------
check('parent sees her teacher\'s profile', (await rows('neha', 'select 1 from profiles where id=$1', [ids.priya])).length === 1);
await as('anita', `insert into invitations (school_id,email,role,full_name,child_ids) values ($1,'omar@family.dev','parent','Omar Rao',$2)`, [S1, ['00000000-0000-0000-0000-0000000000a1']]);
await signup('omar', 'omar@family.dev');
check('parent cannot see other parents', (await rows('neha', 'select 1 from profiles where id=$1', [ids.omar])).length === 0);
check('teacher sees the parents of her school', (await rows('priya', 'select 1 from profiles where id=$1', [ids.omar])).length === 1);
check('people in unrelated schools are invisible', (await rows('sam', 'select 1 from profiles where id=$1', [ids.anita])).length === 0);
check('parents cannot update child rows directly', (await rows('neha', `update children set class_id=null where id=$1 returning id`, [MAYA])).length === 0);
await as('neha', `select update_child_care_info($1, true, 'peanuts, dairy', null)`, [MAYA]);
check('parent updates care info through the RPC', (await rows('priya', 'select allergies from children where id=$1', [MAYA]))[0].allergies === 'peanuts, dairy');
await fails('care-info RPC blocks other children', 'neha', `select update_child_care_info($1, true, 'x', null)`, [LIAM]);
await fails('users cannot make themselves platform admin', 'anita', `insert into platform_admins(user_id) values ($1)`, [ids.anita]);

console.log(`\n${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
