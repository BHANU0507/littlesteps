// End-to-end test of the admin website against a mocked Supabase (no real project needed).
// Clicks through every page as a super admin, a school admin and an invited parent,
// checks the exact API calls the pages make, and saves screenshots.
//
//   npm run build -w @littlesteps/admin   (with NEXT_PUBLIC_SUPABASE_URL=https://mock.supabase.co)
//   node apps/admin/e2e/run.mjs [screenshotDir]
// Uses your installed Google Chrome (or set CHROME_PATH).
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = process.argv[2] ?? path.join(here, 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const PORT = 3123;
const BASE = `http://localhost:${PORT}`;
const SB = 'https://mock.supabase.co';

let pass = 0, fail = 0;
const check = (name, cond, extra) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${!cond && extra !== undefined ? '  → ' + JSON.stringify(extra) : ''}`); };

// ---------- mock data ----------
const S1 = '00000000-0000-0000-0000-000000000001', S2 = '00000000-0000-0000-0000-000000000002';
const C1 = '00000000-0000-0000-0000-0000000000c1', C2 = '00000000-0000-0000-0000-0000000000c2';
const U = { super: 'u-super', anita: 'u-anita', priya: 'u-priya', leela: 'u-leela', neha: 'u-neha', omar: 'u-omar' };
const iso = (minAgo = 0) => new Date(Date.now() - minAgo * 60000).toISOString();
const settings = (accent, name) => ({ display_name: name, logo_path: null, accent_color: accent, locale: 'en',
  modules: ['attendance', 'diary', 'photos', 'homework', 'remarks', 'chat', 'learning', 'notices', 'pickups'],
  diary_fields: ['meal', 'nap', 'mood', 'toilet', 'activities', 'note'], school_day_start: '08:00:00', school_day_end: '15:00:00' });
const ctx = {
  super: { profile: { id: U.super, full_name: 'Prasad Rao', phone: null, avatar_path: null, locale: 'en' }, platform_admin: true, schools: [], pending_invitations: 0 },
  anita: { profile: { id: U.anita, full_name: 'Anita Menon', phone: null, avatar_path: null, locale: 'en' }, platform_admin: false, pending_invitations: 0,
    schools: [{ id: S1, name: 'Sunflower Kids', slug: 'sunflower', status: 'active', timezone: 'America/New_York', roles: ['school_admin'], settings: settings('#FFB400', 'Sunflower Kids Academy') }] },
  neha: { profile: { id: U.neha, full_name: 'Neha Shah', phone: null, avatar_path: null, locale: 'en' }, platform_admin: false, pending_invitations: 0,
    schools: [{ id: S1, name: 'Sunflower Kids', slug: 'sunflower', status: 'active', timezone: 'America/New_York', roles: ['parent'], settings: settings('#FFB400', 'Sunflower Kids Academy') }] },
};
const overview = [
  { id: S1, name: 'Sunflower Kids', slug: 'sunflower', status: 'active', plan: 'growth', created_at: iso(60 * 24 * 40), children: 92, max_children: 150, staff: 9, max_staff: 30, parents: 120, pending_invites: 4, admin_emails: ['anita@sunflower.dev'], last_activity_at: iso(12) },
  { id: S2, name: 'Rainbow Preschool', slug: 'rainbow', status: 'trial', plan: 'starter', created_at: iso(60 * 24 * 6), children: 57, max_children: 60, staff: 6, max_staff: 15, parents: 70, pending_invites: 11, admin_emails: ['ravi@rainbow.dev'], last_activity_at: iso(60 * 5) },
  { id: 's3', name: 'Lotus Montessori', slug: 'lotus', status: 'suspended', plan: 'starter', created_at: iso(60 * 24 * 90), children: 31, max_children: 60, staff: 4, max_staff: 15, parents: 40, pending_invites: 0, admin_emails: [], last_activity_at: iso(60 * 24 * 20) },
];
const classes = [
  { id: C1, name: 'KG-1 Sunflowers', academic_year: '2026-27', room: 'Room 2', archived: false, class_teachers: [{ teacher_id: U.priya, is_lead: true }] },
  { id: C2, name: 'KG-2 Daisies', academic_year: '2026-27', room: null, archived: false, class_teachers: [] },
];
const kid = (id, f, l, cls, g, extra = {}) => ({ id, first_name: f, last_name: l, date_of_birth: '2022-03-14', class_id: cls, status: 'active', photo_consent: true, allergies: null, medical_notes: null, child_guardians: g, ...extra });
const children = [
  kid('k1', 'Aarav', 'Rao', C1, [{ guardian_id: U.omar, relationship: 'father' }]),
  kid('k2', 'Maya', 'Shah', C1, [{ guardian_id: U.neha, relationship: 'mother' }], { allergies: 'Peanuts' }),
  kid('k3', 'Liam', 'Brown', C1, []),
  kid('k4', 'Zoe', 'Kim', C2, [], { photo_consent: false }),
  kid('k5', 'Ishaan', 'Patel', null, []),
];
const members = [
  { membership_id: 'm1', user_id: U.anita, full_name: 'Anita Menon', email: 'anita@sunflower.dev', phone: null, role: 'school_admin', status: 'active', joined_at: iso(60 * 24 * 40), classes: [], children: [] },
  { membership_id: 'm2', user_id: U.priya, full_name: 'Priya Iyer', email: 'priya@sunflower.dev', phone: null, role: 'teacher', status: 'active', joined_at: iso(60 * 24 * 30), classes: ['KG-1 Sunflowers'], children: [] },
  { membership_id: 'm3', user_id: U.leela, full_name: 'Leela Das', email: 'leela@sunflower.dev', phone: null, role: 'teacher', status: 'suspended', joined_at: iso(60 * 24 * 10), classes: [], children: [] },
  { membership_id: 'm4', user_id: U.neha, full_name: 'Neha Shah', email: 'neha@family.dev', phone: null, role: 'parent', status: 'active', joined_at: iso(60 * 24 * 20), classes: [], children: ['Maya Shah'] },
  { membership_id: 'm5', user_id: U.omar, full_name: 'Omar Rao', email: 'omar@family.dev', phone: null, role: 'parent', status: 'active', joined_at: iso(60 * 24 * 18), classes: [], children: ['Aarav Rao'] },
];
const invites = [
  { id: 'i1', email: 'ritu.sen@mail.com', full_name: 'Ritu Sen', role: 'parent', created_at: iso(60 * 30), expires_at: iso(-60 * 24 * 12), last_emailed_at: iso(60 * 30), email_error: null, class_ids: [], child_ids: ['k3'] },
  { id: 'i2', email: 'meera@sunflower.dev', full_name: 'Meera Pillai', role: 'teacher', created_at: iso(60 * 50), expires_at: iso(-60 * 24 * 13), last_emailed_at: null, email_error: 'Domain not verified', class_ids: [C2], child_ids: [] },
];
const dashboard = { date: new Date().toISOString().slice(0, 10), children: 5, classes: 2, teachers: 2, parents: 2, present_today: 3, absent_today: 1, checked_out_today: 0, diaries_today: 2,
  pending_invitations: 2, children_without_guardian: 3, limits: { plan: 'growth', status: 'active', max_children: 150, max_staff: 30 } };

const calls = [];
function rpc(fn, body, who) {
  calls.push({ fn, body });
  switch (fn) {
    case 'my_context': return ctx[who] ?? null;
    case 'platform_schools_overview': return overview;
    case 'platform_create_school':
      if (body.p_slug === 'sunflower') return { status: 409, json: { code: '23505', message: 'That short name is already taken', hint: 'slug', details: null } };
      return { school_id: 's-new', invitation_id: 'inv-new' };
    case 'platform_update_plan': case 'platform_set_school_status': return null;
    case 'school_dashboard': return dashboard;
    case 'school_members': return members;
    case 'invite_member': return { invitation_id: 'inv-x', merged: false };
    case 'resend_invitation': case 'revoke_invitation': case 'set_member_status': case 'update_school_settings': case 'create_class': return null;
    case 'invitation_preview':
      return body.p_token === 'good-token'.padEnd(64, 'x')
        ? { valid: true, reason: null, role: 'parent', full_name: 'Neha Shah', email_hint: 'ne•••@family.dev', school_name: 'Sunflower Kids Academy', accent_color: '#FFB400', expires_at: iso(-60 * 24 * 10) }
        : { valid: false, reason: 'expired' };
    case 'claim_invitations': return 0;
    case 'import_children': {
      const errors = [];
      body.p_rows.forEach((r, i) => {
        if (!r.first_name) errors.push({ row: i + 1, field: 'first_name', message: 'Name is required (max 120 characters)' });
        else if (r.class_name && !['kg-1 sunflowers', 'kg-2 daisies'].includes(r.class_name.toLowerCase())) errors.push({ row: i + 1, field: 'class_name', message: `No class called "${r.class_name}"` });
      });
      const ok = body.p_rows.length - errors.length;
      return { dry_run: body.p_dry_run, rows: body.p_rows.length, created: ok, parent_invites: body.p_rows.filter((r, i) => r.parent_email && !errors.some((e) => e.row === i + 1)).length, errors };
    }
    default: return null;
  }
}

function session(uid) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', email: `${uid}@x.dev`, app_metadata: {}, user_metadata: {}, created_at: iso() } };
}

async function context(browser, who, viewport = { width: 1360, height: 900 }) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (who) await c.addInitScript(([k, v]) => localStorage.setItem(k, v), ['sb-mock-auth-token', JSON.stringify(session(U[who]))]);
  let current = who;
  await c.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const body = req.postData() ? JSON.parse(req.postData()) : {};
    const p = u.pathname;
    if (p === '/auth/v1/token') {
      if (body.password === 'right-password') { current = body.email.startsWith('super') ? 'super' : 'anita'; return route.fulfill({ json: session(U[current]) }); }
      return route.fulfill({ status: 400, json: { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' } });
    }
    if (p === '/auth/v1/signup') { calls.push({ fn: 'signup', body }); current = 'neha'; return route.fulfill({ json: session(U.neha) }); }
    if (p.startsWith('/auth/v1/')) return route.fulfill({ json: {} });
    if (p.startsWith('/rest/v1/rpc/')) {
      const r = rpc(p.slice('/rest/v1/rpc/'.length), body, current);
      if (r && r.status) return route.fulfill({ status: r.status, json: r.json });
      return route.fulfill({ status: r === null ? 204 : 200, json: r === null ? undefined : r, body: r === null ? '' : undefined });
    }
    if (p.startsWith('/rest/v1/')) {
      const table = p.split('/')[3];
      const rows = { classes, children, invitations: invites }[table];
      if (table === 'children' && (u.searchParams.get('select') ?? '').startsWith('id, class_id')) return route.fulfill({ json: children.map(({ id, class_id }) => ({ id, class_id })) });
      if (table === 'children' && (u.searchParams.get('select') ?? '').startsWith('id, first_name, last_name') && !u.searchParams.get('select').includes('guardians')) return route.fulfill({ json: children });
      return route.fulfill({ json: rows ?? [] });
    }
    return route.fulfill({ json: {} });
  });
  return c;
}

async function open(c, url, name, after) {
  const page = await c.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + url);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  if (after) await after(page);
  if (name) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: false });
  check(`${name ?? url}: no page errors`, errors.length === 0, errors);
  return page;
}
const last = (fn) => [...calls].reverse().find((c) => c.fn === fn);

// ---------- run ----------
// detached → own process group, so we can stop `next` itself (not just the npx wrapper) at the end
const server = spawn('npx', ['next', 'start', '--port', String(PORT)], { cwd: path.join(here, '..'), stdio: 'pipe', env: { ...process.env }, detached: true });
const stopServer = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ } };
process.on('exit', stopServer);
await new Promise((res) => { server.stdout.on('data', (d) => { if (/ready|started|Local/i.test(String(d))) res(); }); setTimeout(res, 8000); });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
try {
  // Login
  const anon = await context(browser, null);
  await open(anon, '/login', '01-login', async (p) => {
    await p.fill('#email', 'anita@sunflower.dev'); await p.fill('#password', 'wrong');
    await p.click('button[type=submit]'); await p.waitForTimeout(600);
    check('wrong password shows a friendly error', await p.getByText('Wrong email or password.').isVisible());
    await p.fill('#password', 'right-password'); await p.click('button[type=submit]');
    await p.waitForURL(/\/school\//, { timeout: 8000 }).catch(() => {});
    check('school admin lands on their school after login', p.url().includes(`/school/${S1}`), p.url());
  });

  // Super admin
  const sup = await context(browser, 'super');
  await open(sup, '/', null, async (p) => { await p.waitForURL(/platform/, { timeout: 8000 }).catch(() => {}); check('super admin is routed to /platform', p.url().endsWith('/platform'), p.url()); });
  await open(sup, '/platform', '02-platform', async (p) => {
    check('schools table lists all schools', (await p.locator('tbody tr').count()) === 3);
    await p.getByRole('button', { name: 'Trial' }).click();
    check('status filter works', (await p.locator('tbody tr').count()) === 1);
    await p.getByRole('button', { name: 'All', exact: true }).click();
  });
  await open(sup, '/platform', '03-new-school', async (p) => {
    await p.getByRole('button', { name: 'New school' }).click();
    await p.fill('#s-name', 'Sunflower'); await p.fill('#s-slug', 'sunflower');
    await p.fill('#s-admin-name', 'X'); await p.fill('#s-admin-email', 'x@y.dev');
    await p.getByRole('button', { name: /Create & invite admin/ }).click(); await p.waitForTimeout(500);
    check('duplicate short name shows next to the field', await p.getByText('That short name is already taken').isVisible());
    await p.fill('#s-name', 'Little Lotus Kids'); await p.fill('#s-slug', '');
    await p.fill('#s-slug', 'little-lotus');
    await p.fill('#s-admin-name', 'Lata Rao'); await p.fill('#s-admin-email', 'lata@lotus.dev');
    await p.getByRole('button', { name: /Growth/ }).click();
    await p.screenshot({ path: path.join(shots, '03-new-school.png') });
    await p.getByRole('button', { name: /Create & invite admin/ }).click(); await p.waitForTimeout(700);
    const c = last('platform_create_school')?.body;
    check('create school sends the right fields', c?.p_name === 'Little Lotus Kids' && c?.p_slug === 'little-lotus' && c?.p_admin_email === 'lata@lotus.dev' && c?.p_max_children === 150, c);
    check('success toast appears', await p.getByText(/Invitation sent to lata@lotus.dev/).isVisible());
  });
  await open(sup, '/platform', '04-manage-school', async (p) => {
    await p.locator('tbody tr').nth(1).getByRole('button', { name: 'Manage' }).click();
    await p.getByRole('button', { name: 'Suspend…' }).click(); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(shots, '04-manage-school.png') });
    check('suspend asks for confirmation first', await p.getByText(/signs out every admin/).isVisible());
  });

  // School admin
  const adm = await context(browser, 'anita');
  const base = `/school/${S1}`;
  await open(adm, base, '05-dashboard', async (p) => {
    check('dashboard shows today\'s numbers', await p.getByText('In class now').isVisible());
    check('dashboard warns about children with no parent', await p.getByText(/no parent connected/).isVisible());
  });
  await open(adm, `${base}/classes`, '06-classes', async (p) => {
    check('classes listed', await p.getByText('KG-1 Sunflowers').first().isVisible());
    check('unassigned children warning', await p.getByText(/in a class yet/).isVisible());
    await p.getByRole('button', { name: 'New class' }).click();
    await p.fill('#c-name', 'KG-3 Tulips');
    await p.getByRole('button', { name: 'Create class' }).click(); await p.waitForTimeout(500);
    check('create class sends name + year', last('create_class')?.body?.p_name === 'KG-3 Tulips' && /^\d{4}-\d{2}$/.test(last('create_class')?.body?.p_academic_year), last('create_class'));
  });
  await open(adm, `${base}/children`, '07-children', async (p) => {
    check('children table shows active kids', (await p.locator('tbody tr').count()) === 5);
    await p.getByRole('button', { name: 'No parent yet' }).click();
    check('"no parent" filter', (await p.locator('tbody tr').count()) === 3);
    await p.getByRole('button', { name: 'No parent yet' }).click();
    await p.locator('tbody tr').nth(1).getByRole('button', { name: 'Open' }).click(); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(shots, '08-child-detail.png') });
    check('child detail shows parent and allergy', await p.getByLabel('Allergies').inputValue() === 'Peanuts');
  });
  await open(adm, `${base}/people`, '09-people', async (p) => {
    check('staff tab lists teachers', await p.getByText('Priya Iyer').isVisible());
    await p.getByRole('button', { name: /Invitations/ }).click(); await p.waitForTimeout(200);
    check('undelivered invite is flagged', await p.getByText('not delivered').isVisible());
    await p.screenshot({ path: path.join(shots, '10-invitations.png') });
    await p.getByRole('button', { name: 'Resend' }).first().click(); await p.waitForTimeout(400);
    check('resend calls the API', last('resend_invitation')?.body?.p_invitation === 'i1');
    await p.getByRole('button', { name: 'Invite someone' }).click();
    await p.fill('#i-name', 'Kiran Joseph'); await p.fill('#i-email', 'kiran@sunflower.dev');
    await p.getByRole('button', { name: 'KG-2 Daisies' }).click();
    await p.screenshot({ path: path.join(shots, '11-invite-modal.png') });
    await p.getByRole('button', { name: 'Send invitation' }).click(); await p.waitForTimeout(500);
    const b = last('invite_member')?.body;
    check('invite teacher with class', b?.p_role === 'teacher' && b?.p_email === 'kiran@sunflower.dev' && b?.p_class_ids?.[0] === C2, b);
  });
  await open(adm, `${base}/import`, '12-import', async (p) => {
    const csv = 'First Name,Surname,DOB,Class,Parent E-mail\nAnya,Sen,05/01/2022,KG-1 Sunflowers,ritu@mail.com\n,NoName,,,\nKabir,Sen,20/06/2021,Moon Class,ritu@mail.com\n';
    await p.setInputFiles('input[type=file]', { name: 'kids.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await p.waitForTimeout(900);
    const dry = last('import_children')?.body;
    check('upload runs a dry-run preview first', dry?.p_dry_run === true && dry?.p_rows?.[0]?.date_of_birth === '2022-01-05', dry);
    check('preview shows 1 ready, 2 need fixing', await p.getByText('1 ready').isVisible() && await p.getByText('2 need fixing').isVisible());
    check('row errors are shown', await p.getByText('No class called "Moon Class"').isVisible());
    await p.screenshot({ path: path.join(shots, '12-import.png'), fullPage: true });
    await p.getByRole('button', { name: /Import 1 child/ }).click(); await p.waitForTimeout(700);
    check('import sends dry_run=false', last('import_children')?.body?.p_dry_run === false);
    check('import result shown', await p.getByText(/1 child added/).first().isVisible());
  });
  await open(adm, `${base}/settings`, '13-settings', async (p) => {
    await p.getByRole('button', { name: 'Colour #2FA4FF' }).click();
    await p.getByLabel(/Learning corner/).uncheck();
    await p.screenshot({ path: path.join(shots, '13-settings.png'), fullPage: true });
    await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(500);
    const b = last('update_school_settings')?.body;
    check('settings sends only what changed', b?.p_patch?.accent_color === '#2FA4FF' && !b?.p_patch?.modules?.includes('learning') && !('display_name' in (b?.p_patch ?? {})), b);
  });
  const phone = await context(browser, 'anita', { width: 390, height: 844 });
  await open(phone, base, '14-dashboard-phone', async (p) => {
    check('sign out reachable on phones', await p.getByRole('button', { name: 'Sign out' }).isVisible());
    const box = await p.locator('.nav').boundingBox();
    check('phone menu fits on one line', !!box && box.height < 60, box);
  });

  // Invite page (not signed in)
  const guest = await context(browser, null);
  await open(guest, `/invite/${'good-token'.padEnd(64, 'x')}`, '15-invite', async (p) => {
    check('invite shows school and role', await p.getByText('Sunflower Kids Academy').isVisible() && await p.getByText(/invited you as a parent/).isVisible());
    await p.fill('#email', 'neha@family.dev'); await p.fill('#pw', 'sunshine123'); await p.fill('#pw2', 'sunshine12');
    await p.getByRole('button', { name: /Create account/ }).click();
    check('mismatched passwords caught', await p.getByText(/don.t match/).isVisible());
    await p.fill('#pw2', 'sunshine123');
    await p.getByRole('button', { name: /Create account/ }).click();
    await p.waitForURL(/get-app/, { timeout: 8000 }).catch(() => {});
    check('sign-up sent with the typed email', last('signup')?.body?.email === 'neha@family.dev');
    check('parent is sent to "get the app"', p.url().endsWith('/get-app'), p.url());
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(shots, '16-get-app.png') });
  });
  await open(guest, `/invite/${'old'.padEnd(64, 'x')}`, '17-invite-expired', async (p) => {
    check('expired invite explained', await p.getByText(/has expired/).isVisible());
  });
} finally {
  await browser.close();
  stopServer();
}
console.log(`\n${pass} passed, ${fail} failed · screenshots in ${shots}`);
process.exit(fail ? 1 : 0);
