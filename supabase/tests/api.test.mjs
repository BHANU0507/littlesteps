// API layer tests: every server function is called as the right and the wrong person.
// Usage: node supabase/tests/api.test.mjs <project-root>
import { setup, signupSeedUsers, S1, S2, C1, C2, C3, MAYA, LIAM, ARJUN } from './harness.mjs';

const h = await setup(process.argv[2] ?? '.');
const { db, ids, check, signup, rows, one, fails, done } = h;
await signupSeedUsers(h);

// ---------- my_context ----------
const pc = (await one('priya', 'select my_context() as c')).c;
check('my_context: profile name', pc.profile.full_name === 'Priya Iyer');
check('my_context: two schools with roles', pc.schools.length === 2 && pc.schools.some((s) => s.slug === 'rainbow' && s.roles.includes('parent')));
check('my_context: includes school settings', pc.schools.find((s) => s.slug === 'sunflower').settings.accent_color === '#FFB400');
check('my_context: rainbow modules without learning', !pc.schools.find((s) => s.slug === 'rainbow').settings.modules.includes('learning'));
check('my_context: super flag', (await one('super', 'select my_context() as c')).c.platform_admin === true);
await fails('my_context: anonymous blocked', 'anon', 'select my_context()', [], '42501');

// ---------- invitation_preview (public) ----------
const tok = (await db.query(`insert into invitations (school_id,email,role,full_name) values ($1,'kiran.parent@mail.com','parent','Kiran') returning token`, [S1])).rows[0].token;
const pv = (await one('anon', 'select invitation_preview($1) as p', [tok])).p;
check('preview works without login', pv.valid === true && pv.school_name === 'Sunflower Kids' && pv.role === 'parent');
check('preview hides the full email', pv.email_hint === 'ki•••@mail.com');
check('preview: unknown token', (await one('anon', 'select invitation_preview($1) as p', ['x'.repeat(64)])).p.valid === false);
check('preview: short token rejected', (await one('anon', 'select invitation_preview($1) as p', ['abc'])).p.reason === 'not_found');

// ---------- Platform admin ----------
const created = (await one('super', `select platform_create_school('Lotus Montessori','lotus','lata@lotus.dev','Lata Rao','Asia/Kolkata','IN','starter',40,8) as r`)).r;
check('super creates a school + admin invite', !!created.school_id && !!created.invitation_id);
check('new school starts on trial', (await one('super', 'select status from schools where id=$1', [created.school_id])).status === 'trial');
check('admin invitation email event emitted', (await db.query(`select 1 from events where type='invitation.insert' and subject_id=$1`, [created.invitation_id])).rows.length === 1);
await fails('duplicate short name rejected', 'super', `select platform_create_school('Lotus 2','lotus','a@b.dev','A')`, [], '23505');
await fails('bad short name rejected', 'super', `select platform_create_school('X','No Spaces!','a@b.dev','A')`, [], '22023');
await fails('bad timezone rejected', 'super', `select platform_create_school('X','xyz-school','a@b.dev','A','Mars/Base')`, [], '22023');
await fails('bad admin email rejected', 'super', `select platform_create_school('Xyz School','xyz-school','not-an-email','A')`, [], '22023', /valid email/);
await fails('too-short school name rejected nicely', 'super', `select platform_create_school('X','xyz-school','a@b.dev','A')`, [], '22023', /at least 2/);
await fails('school admin cannot create schools', 'anita', `select platform_create_school('X','abc-school','a@b.dev','A')`, [], '42501');
await fails('parent cannot create schools', 'neha', `select platform_create_school('X','abc-school','a@b.dev','A')`, [], '42501');

await signup('lata', 'lata@lotus.dev');
const lc = (await one('lata', 'select my_context() as c')).c;
check('invited admin lands in her new school', lc.schools.length === 1 && lc.schools[0].roles.includes('school_admin'));

const ov = await rows('super', 'select * from platform_schools_overview()');
const sun = ov.find((s) => s.slug === 'sunflower');
check('overview lists all schools with counts', ov.length === 3 && sun.children === 5 && sun.staff === 2 && sun.parents === 1);
check('overview shows school admin emails', sun.admin_emails.includes('anita@sunflower.dev'));
await fails('overview is super-admin only', 'anita', 'select * from platform_schools_overview()', [], '42501');

await fails('plan cannot drop below current usage', 'super', `select platform_update_plan($1,'tiny',2,5)`, [S1], '22023', /already has 5/);
await h.as('super', `select platform_update_plan($1,'growth',120,25)`, [S1]);
check('super upgrades a plan', (await one('super', 'select plan, max_children from schools where id=$1', [S1])).max_children === 120);
await fails('school admin cannot change plan', 'anita', `select platform_update_plan($1,'free',999,99)`, [S1], '42501');
await h.as('super', `select platform_set_school_status($1,'suspended')`, [created.school_id]);
check('super suspends a school', (await one('lata', 'select my_context() as c')).c.schools.length === 0);
await h.as('super', `select platform_set_school_status($1,'active')`, [created.school_id]);
await fails('status: unknown school', 'super', `select platform_set_school_status($1,'active')`, ['00000000-0000-0000-0000-000000000999'], 'P0002');
const pai = (await one('super', `select platform_invite_admin('co-founder@littlesteps.dev','Co Founder') as id`)).id;
check('super invites another super admin', !!pai);
await fails('school admin cannot invite super admins', 'anita', `select platform_invite_admin('x@x.dev','X')`, [], '42501');

// ---------- School dashboard & settings ----------
await h.as('priya', `insert into attendance (child_id,status,check_in_at) values ($1,'present',now()),($2,'present',now())`, [MAYA, LIAM]);
const dash = (await one('anita', 'select school_dashboard($1) as d', [S1])).d;
check('dashboard counts', dash.children === 5 && dash.classes === 2 && dash.teachers === 1 && dash.present_today === 2, dash);
check('check-in is stored on the school\'s local date', (await db.query(`select bool_and(date = school_today(school_id)) ok from attendance`)).rows[0].ok === true);
check('dashboard flags children without a parent', dash.children_without_guardian === 4);
await fails('dashboard: other school blocked', 'anita', 'select school_dashboard($1)', [S2], '42501');
await fails('dashboard: teacher blocked', 'priya', 'select school_dashboard($1)', [S1], '42501');

await h.as('anita', `select update_school_settings($1,'{"accent_color":"#14B8A6","modules":["attendance","diary","chat"],"school_day_start":"08:30"}')`, [S1]);
const st = await one('anita', 'select accent_color, modules, school_day_start from school_settings where school_id=$1', [S1]);
check('settings saved', st.accent_color === '#14B8A6' && st.modules.length === 3 && st.school_day_start === '08:30:00');
await fails('settings: unknown key rejected', 'anita', `select update_school_settings($1,'{"plan":"free"}')`, [S1], '22023');
await fails('settings: bad colour rejected', 'anita', `select update_school_settings($1,'{"accent_color":"blue"}')`, [S1], '22023');
await fails('settings: bad time rejected', 'anita', `select update_school_settings($1,'{"school_day_end":"half past"}')`, [S1], '22023');
await fails('settings: logo outside branding folder', 'anita', `select update_school_settings($1,'{"logo_path":"elsewhere/x.png"}')`, [S1], '22023');
await fails('settings: other school blocked', 'anita', `select update_school_settings($1,'{"accent_color":"#000000"}')`, [S2], '42501');

// ---------- Classes ----------
const newClass = (await one('anita', `select create_class($1,'KG-3 Tulips','2026-27','Room 4') as id`, [S1])).id;
check('admin creates a class', !!newClass);
await fails('duplicate class name rejected', 'anita', `select create_class($1,'KG-3 Tulips','2026-27')`, [S1], '23505');
await fails('class needs a year', 'anita', `select create_class($1,'KG-4','')`, [S1], '22023');
await fails('cannot create class in another school', 'anita', `select create_class($1,'Hack','2026-27')`, [S2], '42501');
await h.as('anita', `select update_class($1, null, 'Room 5', null)`, [newClass]);
check('update class keeps name when null', (await one('anita', 'select name, room from classes where id=$1', [newClass])).name === 'KG-3 Tulips');
await h.as('anita', `select assign_teacher($1,$2,true)`, [newClass, ids.priya]);
check('assign teacher to class', (await rows('priya', 'select 1 from class_teachers where class_id=$1 and teacher_id=$2', [newClass, ids.priya])).length === 1);
await fails('cannot assign a parent as teacher', 'anita', `select assign_teacher($1,$2)`, [newClass, ids.neha], '22023');
await h.as('anita', `select unassign_teacher($1,$2)`, [newClass, ids.priya]);
check('unassign teacher', (await db.query('select 1 from class_teachers where class_id=$1', [newClass])).rows.length === 0);

// ---------- Children ----------
const kid = (await one('anita', `select add_child($1,'Rohan','Gupta',$2,'2022-03-14',true,'Eggs') as id`, [S1, C2])).id;
check('admin adds a child', !!kid);
await fails('child in another school\'s class rejected', 'anita', `select add_child($1,'A','B',$2)`, [S1, C3], '22023');
await fails('future date of birth rejected', 'anita', `select add_child($1,'A','B',null,'2099-01-01')`, [S1], '22023');
await fails('empty name rejected', 'anita', `select add_child($1,'  ','B')`, [S1], '22023');
await h.as('anita', `select update_child($1,'{"class_id":"${C1}","allergies":"Eggs, milk"}')`, [kid]);
check('update child (move class, allergies)', (await one('anita', 'select class_id, allergies from children where id=$1', [kid])).class_id === C1);
await fails('update child: forbidden field', 'anita', `select update_child($1,'{"school_id":"${S2}"}')`, [kid], '22023');
await fails('update child: other school class', 'anita', `select update_child($1,'{"class_id":"${C3}"}')`, [kid], '22023');
await fails('update child: teacher blocked', 'priya', `select update_child($1,'{"allergies":"x"}')`, [kid], '42501');
await h.as('anita', `select update_child($1,'{"status":"graduated"}')`, [kid]);
check('graduate a child', (await one('anita', 'select status from children where id=$1', [kid])).status === 'graduated');

// ---------- Invitations & members ----------
const inv = (await one('anita', `select invite_member($1,'Meera.Teacher@Mail.com','Meera Pillai','teacher',$2) as r`, [S1, [C2]])).r;
check('invite a teacher (email normalised)', !!inv.invitation_id && (await db.query('select email from invitations where id=$1', [inv.invitation_id])).rows[0].email === 'meera.teacher@mail.com');
const again = (await one('anita', `select invite_member($1,'meera.teacher@mail.com','Meera Pillai','teacher',$2) as r`, [S1, [C1]])).r;
check('second invite merges into the first', again.invitation_id === inv.invitation_id && again.merged === true);
check('merged invite has both classes', (await db.query('select cardinality(class_ids) n from invitations where id=$1', [inv.invitation_id])).rows[0].n === 2);
await fails('invite with another school\'s class rejected', 'anita', `select invite_member($1,'x@mail.com','X','teacher',$2)`, [S1, [C3]], '22023');
await fails('invite with another school\'s child rejected', 'anita', `select invite_member($1,'x@mail.com','X','parent','{}',$2)`, [S1, [ARJUN]], '22023');
await fails('invite as platform admin rejected', 'anita', `select invite_member($1,'x@mail.com','X','platform_admin')`, [S1], '22023');
await fails('invite into other school blocked', 'anita', `select invite_member($1,'x@mail.com','X','teacher')`, [S2], '42501');
await fails('teacher cannot invite', 'priya', `select invite_member($1,'x@mail.com','X','parent')`, [S1], '42501');
const linked = (await one('anita', `select invite_member($1,'neha@family.dev','Neha Shah','parent','{}',$2) as r`, [S1, [LIAM]])).r;
check('existing parent: child linked directly, no new invite', linked.already_member === true && linked.linked_children === 1);
check('…and she now sees that child', (await rows('neha', 'select 1 from children where id=$1', [LIAM])).length === 1);
await fails('existing school admin cannot be re-invited as admin', 'anita', `select invite_member($1,'anita@sunflower.dev','Anita','school_admin')`, [S1], '23505');

await h.as('anita', 'select revoke_invitation($1)', [inv.invitation_id]);
try { await db.query(`insert into auth.users(email) values ('meera.teacher@mail.com')`); check('revoked invite cannot be used', false); }
catch { check('revoked invite cannot be used', true); }
await fails('revoke twice → not found', 'anita', 'select revoke_invitation($1)', [inv.invitation_id], 'P0002');

const inv2 = (await one('anita', `select invite_member($1,'omar@family.dev','Omar Rao','parent','{}',$2) as r`, [S1, ['00000000-0000-0000-0000-0000000000a1']])).r.invitation_id;
const oldTok = (await db.query('select token from invitations where id=$1', [inv2])).rows[0].token;
await h.as('anita', 'select resend_invitation($1)', [inv2]);
const newTok = (await db.query('select token from invitations where id=$1', [inv2])).rows[0].token;
check('resend makes a new link', newTok !== oldTok);
check('resend emits an email event', (await db.query(`select 1 from events where type='invitation.resent' and subject_id=$1`, [inv2])).rows.length === 1);
check('old link stops working', (await one('anon', 'select invitation_preview($1) as p', [oldTok])).p.valid === false);
await db.query('update invitations set last_emailed_at = now() where id=$1', [inv2]);
await fails('resend is rate limited', 'anita', 'select resend_invitation($1)', [inv2], '22023', /couple of minutes/);
await fails('teacher cannot resend', 'priya', 'select resend_invitation($1)', [inv2], '42501');

const mem = await rows('anita', 'select * from school_members($1)', [S1]);
const priyaM = mem.find((m) => m.email === 'priya@sunflower.dev');
check('member list with emails, classes and children', !!priyaM && priyaM.classes.includes('KG-1 Sunflowers') && mem.find((m) => m.email === 'neha@family.dev').children.length === 2);
check('member list only shows this school', mem.every((m) => m.email !== 'sam@rainbow.dev'));
await fails('member list: teacher blocked', 'priya', 'select * from school_members($1)', [S1], '42501');
await h.as('anita', `select set_member_status($1,'suspended')`, [priyaM.membership_id]);
check('suspend teacher via API', (await rows('priya', 'select 1 from children where school_id=$1', [S1])).length === 0);
await h.as('anita', `select set_member_status($1,'active')`, [priyaM.membership_id]);
const anitaM = mem.find((m) => m.email === 'anita@sunflower.dev');
await fails('admin cannot suspend herself', 'anita', `select set_member_status($1,'suspended')`, [anitaM.membership_id], '22023');
await fails('admin cannot remove herself', 'anita', 'select remove_member($1)', [anitaM.membership_id], '22023');
await fails('other school admin cannot remove', 'ravi', 'select remove_member($1)', [priyaM.membership_id], '42501');

await signup('omar', 'omar@family.dev');
const omarM = (await rows('anita', 'select * from school_members($1)', [S1])).find((m) => m.email === 'omar@family.dev');
await h.as('anita', 'select remove_member($1)', [omarM.membership_id]);
check('remove parent also removes child links', (await db.query('select 1 from child_guardians where guardian_id=$1', [ids.omar])).rows.length === 0);
await fails('link guardian who is not a member', 'anita', 'select link_guardian($1,$2)', [MAYA, ids.omar], '22023');
await h.as('anita', `select link_guardian($1,$2,'mother')`, [LIAM, ids.neha]);
check('link guardian sets relationship', (await db.query('select relationship from child_guardians where child_id=$1 and guardian_id=$2', [LIAM, ids.neha])).rows[0].relationship === 'mother');
await h.as('anita', 'select unlink_guardian($1,$2)', [LIAM, ids.neha]);
check('unlink guardian', (await rows('neha', 'select 1 from children where id=$1', [LIAM])).length === 0);

// ---------- CSV import: children ----------
const csvKids = JSON.stringify([
  { first_name: 'Anya', last_name: 'Sen', date_of_birth: '2022-01-05', class_name: 'kg-1 sunflowers', parent_email: 'sen.family@mail.com', parent_name: 'Ritu Sen', photo_consent: true },
  { first_name: 'Kabir', last_name: 'Sen', date_of_birth: '2021-06-20', class_name: 'KG-2 Daisies', parent_email: 'sen.family@mail.com', parent_name: 'Ritu Sen' },
  { first_name: '', last_name: 'NoFirst' },
  { first_name: 'Bad', last_name: 'Date', date_of_birth: '31/05/2022' },
  { first_name: 'Wrong', last_name: 'Class', class_name: 'Moon Class' },
  { first_name: 'Maya', last_name: 'Shah' },
  { first_name: 'Bad', last_name: 'Email', parent_email: 'nope' },
]);
const dry = (await one('anita', 'select import_children($1,$2::jsonb,true) as r', [S1, csvKids])).r;
check('dry run reports 2 good rows and 5 errors', dry.created === 2 && dry.errors.length === 5, dry);
check('dry run changes nothing', (await db.query(`select 1 from children where last_name='Sen'`)).rows.length === 0);
check('errors name the row and field', dry.errors.some((e) => e.row === 4 && e.field === 'date_of_birth') && dry.errors.some((e) => e.row === 5 && e.field === 'class_name') && dry.errors.some((e) => e.row === 6 && e.field === 'duplicate'));
const real = (await one('anita', 'select import_children($1,$2::jsonb,false) as r', [S1, csvKids])).r;
check('import creates the good rows', real.created === 2 && real.parent_invites === 2);
const senInv = (await db.query(`select child_ids from invitations where email='sen.family@mail.com'`)).rows;
check('one parent invite covers both siblings', senInv.length === 1 && senInv[0].child_ids.length === 2);
await signup('ritu', 'sen.family@mail.com');
check('parent signs up and sees both children', (await rows('ritu', 'select first_name from children order by 1')).map((r) => r.first_name).join() === 'Anya,Kabir');
await fails('import into another school blocked', 'anita', `select import_children($1,'[]'::jsonb,true)`, [S2], '42501');
await fails('import must be a list', 'anita', `select import_children($1,'{"a":1}'::jsonb,true)`, [S1], '22023');
await h.as('super', `select platform_update_plan($1,'tiny',3,5)`, [S2]);
const lim = (await one('ravi', 'select import_children($1,$2::jsonb,false) as r', [S2, JSON.stringify([{ first_name: 'One', last_name: 'More' }, { first_name: 'Two', last_name: 'More' }])])).r;
check('import respects plan limit row by row', lim.created === 1 && lim.errors[0]?.field === 'plan_limit', lim);

// ---------- CSV import: people ----------
const csvPeople = JSON.stringify([
  { email: 'leela@sunflower.dev', full_name: 'Leela Das', role: 'teacher', class_names: 'KG-1 Sunflowers; KG-2 Daisies' },
  { email: 'vice@sunflower.dev', full_name: 'Vice Principal', role: 'school_admin' },
  { email: 'bad', full_name: 'Bad Email' },
  { email: 'x@sunflower.dev', full_name: 'X', role: 'janitor' },
  { email: 'y@sunflower.dev', full_name: 'Y', class_names: 'Nope' },
  { email: 'z@sunflower.dev', full_name: 'Z', role: 'platform_admin' },
]);
const pd = (await one('anita', 'select import_people($1,$2::jsonb,true) as r', [S1, csvPeople])).r;
check('people dry run: 2 ok, 4 errors', pd.invited === 2 && pd.errors.length === 4, pd);
await h.as('anita', 'select import_people($1,$2::jsonb,false)', [S1, csvPeople]);
await signup('leela', 'leela@sunflower.dev');
check('imported teacher gets both classes', (await db.query('select count(*)::int n from class_teachers where teacher_id=$1', [ids.leela])).rows[0].n === 2);
await fails('people import: teacher blocked', 'priya', `select import_people($1,'[]'::jsonb,true)`, [S1], '42501');

// ---------- Permissions on internals ----------
await fails('internal _invite not callable', 'anita', `select _invite($1,'a@b.dev','A','teacher','{}','{}')`, [S1]);
await fails('anon cannot call admin functions', 'anon', 'select school_dashboard($1)', [S1]);
await fails('anon cannot claim invitations', 'anon', 'select claim_invitations()');

process.exit(done() ? 1 : 0);
