// End-to-end test of the mobile app's web build against a mocked Supabase (no real project needed).
// Covers the Step 4 multi-school changes: login, school/role chooser, scoped data, switching,
// school branding, modules and diary fields, school-time-zone dates, invite claiming.
//
//   EXPO_PUBLIC_SUPABASE_URL=https://mock.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=test \
//   EXPO_PUBLIC_WEBSITE_URL=https://admin.example.com npx expo export --platform web --output-dir dist-web
//   node e2e/run.mjs dist-web [screenshotDir]
// Uses your installed Google Chrome (or set CHROME_PATH).
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] ?? path.join(here, '..', 'dist-web'));
const shots = process.argv[3] ?? path.join(here, 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const SB = 'https://mock.supabase.co';

let pass = 0, fail = 0;
const check = (name, cond, extra) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${!cond && extra !== undefined ? '  → ' + JSON.stringify(extra) : ''}`); };

// ---------- static server with SPA fallback ----------
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(dist, u);
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
// E2E_URL=http://localhost:8081 runs against `expo start --web` instead (development mode,
// where React prints its warnings, which the production build hides).
const DEV_URL = process.env.E2E_URL?.replace(/\/$/, '');
if (!DEV_URL) await new Promise((r) => server.listen(0, r));
const BASE = DEV_URL ?? `http://localhost:${server.address().port}`;

// ---------- mock data ----------
const S1 = '00000000-0000-0000-0000-0000000000a1', S2 = '00000000-0000-0000-0000-0000000000a2';
const C1 = '00000000-0000-0000-0000-0000000000c1', C9 = '00000000-0000-0000-0000-0000000000c9';
const U = { priya: 'u-priya', neha: 'u-neha', newbie: 'u-new', boss: 'u-boss' };
const iso = (minAgo = 0) => new Date(Date.now() - minAgo * 60000).toISOString();
const ALL = ['attendance', 'diary', 'photos', 'homework', 'remarks', 'chat', 'learning', 'notices', 'pickups'];
const school = (id, name, display, accent, roles, tz, modules = ALL, diary = ['meal', 'nap', 'mood', 'toilet', 'activities', 'note']) => ({
  id, name, slug: name.toLowerCase().split(' ')[0], status: 'active', timezone: tz, roles,
  settings: { display_name: display, logo_path: null, accent_color: accent, locale: 'en', modules, diary_fields: diary, school_day_start: '08:00:00', school_day_end: '15:00:00' },
});
const sunflower = (roles) => school(S1, 'Sunflower Kids', 'Sunflower Kids Academy', '#FFB400', roles, 'America/New_York');
const rainbow = (roles) => school(S2, 'Rainbow Preschool', null, '#2FA4FF', roles, 'Asia/Kolkata',
  ALL.filter((m) => m !== 'learning' && m !== 'chat'), ['meal', 'nap', 'mood', 'activities', 'note']);
const profile = (id, name) => ({ id, full_name: name, phone: null, avatar_path: null, locale: 'en' });
const contexts = {
  priya: { profile: profile(U.priya, 'Priya Iyer'), platform_admin: false, pending_invitations: 0, schools: [sunflower(['teacher']), rainbow(['parent'])] },
  neha: { profile: profile(U.neha, 'Neha Shah'), platform_admin: false, pending_invitations: 0, schools: [] },
  newbie: { profile: profile(U.newbie, 'Sam Lee'), platform_admin: false, pending_invitations: 0, schools: [] },
  boss: { profile: profile(U.boss, 'Prasad Rao'), platform_admin: true, pending_invitations: 0, schools: [] },
};
let nehaClaimed = false;
const kid = (id, first, last, school_id, class_id, extra = {}) => ({ id, school_id, class_id, first_name: first, last_name: last, date_of_birth: '2022-03-14', status: 'active', photo_consent: true, allergies: null, medical_notes: null, ...extra });
const children = [
  kid('k1', 'Aarav', 'Rao', S1, C1),
  kid('k2', 'Maya', 'Shah', S1, C1, { allergies: 'Peanuts' }),
  kid('k9', 'Kiran', 'Iyer', S2, C9),
];
const classes = [{ id: C1, school_id: S1, name: 'KG-1 Sunflowers', academic_year: '2026-27', room: 'Room 2', archived: false }];

const nyToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const inToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const log = [];
function session(uid) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: uid, exp: 4102444800, role: 'authenticated' })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', email: `${uid}@x.dev`, app_metadata: {}, user_metadata: {}, created_at: iso() } };
}

function rest(table, u, method, body, who) {
  const sel = u.searchParams.get('select') ?? '';
  const q = Object.fromEntries(u.searchParams);
  if (method !== 'GET') return { json: [] };
  switch (table) {
    case 'classes':
      return { json: q.school_id === `eq.${S1}` && who === 'priya' ? classes : [] };
    case 'children': {
      if (sel.startsWith('class_id')) { const id = q.id?.slice(3); return { object: true, json: { class_id: children.find((c) => c.id === id)?.class_id ?? null } }; }
      if (sel === 'id') return { json: children.filter((c) => q.class_id?.includes(c.class_id)).map(({ id }) => ({ id })) };
      if (sel.includes('child_guardians')) {
        const mine = who === 'priya' ? ['k9'] : who === 'neha' ? ['k2'] : [];
        return { json: children.filter((c) => mine.includes(c.id) && q.school_id === `eq.${c.school_id}`) };
      }
      if (q.class_id) return { json: children.filter((c) => q.class_id === `eq.${c.class_id}`) };
      return { json: [] };
    }
    case 'diary_entries':
      if (q.child_id === 'eq.k9') return { json: [{ id: 'd9', child_id: 'k9', date: inToday, meal: 'most', nap_start: '12:30:00', nap_end: '13:40:00', mood: 'happy', toilet_count: 3, activities: ['Painting'], note: 'Lovely day!' }] };
      return { json: [] };
    case 'announcements':
      return { json: q.school_id === `eq.${S2}` ? [{ id: 'n1', title: 'Sports Day on Friday', body: 'Comfy shoes please!', created_at: iso(60) }] : [] };
    case 'notification_outbox':
      return { json: q.school_id === `eq.${S1}` ? [{ id: 'o1', title: 'Maya will be absent', body: 'Fri: fever', data: { type: 'attendance', school_id: S1, child_id: 'k2' }, created_at: iso(5), read_at: null }] : [] };
    case 'class_teachers': return { json: [{ teacher_id: U.priya }] };
    default: return { json: [] };
  }
}

async function context(browser, who) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (who) await c.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, ['sb-mock-auth-token', JSON.stringify(session(U[who]))]);
  let current = who;
  await c.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const body = req.postData() ? (() => { try { return JSON.parse(req.postData()); } catch { return {}; } })() : {};
    const p = u.pathname;
    log.push({ who: current, method: req.method(), path: p, query: u.search, body });
    if (p === '/auth/v1/token') {
      if (body.password === 'right-password') { current = body.email.split('@')[0]; return route.fulfill({ json: session(U[current]) }); }
      return route.fulfill({ status: 400, json: { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials', code: 'invalid_credentials' } });
    }
    if (p.startsWith('/auth/v1/')) return route.fulfill({ json: {} });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      if (fn === 'my_context') {
        const ctx = structuredClone(contexts[current]);
        if (current === 'neha') { ctx.pending_invitations = nehaClaimed ? 0 : 1; if (nehaClaimed) ctx.schools = [sunflower(['parent'])]; }
        return route.fulfill({ json: ctx });
      }
      if (fn === 'claim_invitations') { nehaClaimed = true; return route.fulfill({ json: 1 }); }
      if (fn === 'my_threads') return route.fulfill({ json: children.filter((k) => k.school_id === body.p_school).map((k) => ({ child_id: k.id, school_id: k.school_id, first_name: k.first_name, last_name: k.last_name, last_body: null, last_at: null, unread: 0 })) });
      return route.fulfill({ status: 204, body: '' });
    }
    if (p.startsWith('/storage/v1/')) return route.fulfill({ json: [] });
    if (p.startsWith('/rest/v1/')) {
      const r = rest(p.split('/')[3], u, req.method(), body, current);
      const wantsObject = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
      return route.fulfill({ json: wantsObject && Array.isArray(r.json) ? r.json[0] ?? null : r.json });
    }
    if (p.startsWith('/realtime/')) return route.abort();
    return route.fulfill({ json: {} });
  });
  return c;
}

const errors = [];
async function page(c, url) {
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  // React / React Native warnings (only printed in development mode). Network noise from the
  // mocked backend (aborted realtime sockets) is ignored.
  pg.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const t = m.text();
    if (/Failed to load resource|WebSocket|realtime|net::ERR/i.test(t)) return;
    errors.push(`${url} [${m.type()}]: ${t.slice(0, 300)}`);
  });
  await pg.goto(BASE + url);
  return pg;
}
const seen = async (pg, text, timeout = 15000) => {
  try { await pg.getByText(text, { exact: false }).first().waitFor({ timeout }); return true; } catch { return false; }
};
const shot = (pg, name) => pg.screenshot({ path: path.join(shots, `${name}.png`) });
const calls = (pred) => log.filter(pred);

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
try {
  // ---- 1. login + chooser
  {
    const c = await context(browser, null);
    const pg = await page(c, '/');
    check('login screen shows', await seen(pg, 'Big days for little learners'));
    const inputs = pg.locator('input');
    await inputs.nth(0).fill('priya@x.dev');
    await inputs.nth(1).fill('wrong-password');
    await pg.getByRole('button', { name: "Let's go!" }).click();
    check('wrong password shows a friendly error', await seen(pg, 'don’t match'));
    await shot(pg, '01-login');
    await inputs.nth(1).fill('right-password');
    await pg.getByRole('button', { name: "Let's go!" }).click();
    check('two workspaces → chooser', await seen(pg, 'Where would you like to go?'));
    check('chooser lists Sunflower as teacher', await pg.getByRole('button', { name: 'Sunflower Kids Academy, Teacher' }).isVisible());
    check('chooser lists Rainbow as parent (no display name → school name)', await pg.getByRole('button', { name: 'Rainbow Preschool, Parent' }).isVisible());
    await shot(pg, '02-choose');

    // ---- 2. teacher workspace
    await pg.getByRole('button', { name: 'Sunflower Kids Academy, Teacher' }).click();
    check('teacher home shows the class', await seen(pg, 'KG-1 Sunflowers'));
    check('school bar shows school + role', await seen(pg, 'Sunflower Kids Academy') && await seen(pg, 'Teacher'));
    check('class children listed', await seen(pg, 'Aarav Rao') && await seen(pg, 'Maya Shah'));
    check('Rainbow child not in teacher view', (await pg.getByText('Kiran').count()) === 0);
    const cq = calls((l) => l.path === '/rest/v1/classes').at(-1);
    check('classes query scoped to school + my classes', cq && cq.query.includes(`school_id=eq.${S1}`) && cq.query.includes(`class_teachers.teacher_id=eq.${U.priya}`) && cq.query.includes('archived=eq.false'), cq?.query);
    check('class children query only active children', calls((l) => l.path === '/rest/v1/children' && l.query.includes('class_id=eq.')).some((l) => l.query.includes('status=eq.active')));
    await shot(pg, '03-teacher-home');

    await pg.getByRole('button', { name: 'In' }).first().click();
    await pg.waitForTimeout(600);
    const att = calls((l) => l.path === '/rest/v1/attendance' && l.method === 'POST').at(-1);
    check('check-in saves the school’s local date (New York)', att && att.body.date === nyToday && att.body.status === 'present', att?.body);
    check('teacher sees chat tab (module on)', await pg.getByRole('tab', { name: /Chat/ }).count() > 0 || await pg.getByText('Chat', { exact: true }).count() > 0);

    // inbox is filtered to this class
    await pg.goto(BASE + '/teacher/chat');
    check('teacher inbox lists class families', await seen(pg, "Aarav Rao's family"));
    check('teacher inbox hides own child at other school', (await pg.getByText("Kiran Iyer's family").count()) === 0);
    const th = calls((l) => l.path === '/rest/v1/rpc/my_threads').at(-1);
    check('inbox asks for this school only', th?.body.p_school === S1, th?.body);

    // notifications filtered to school
    await pg.goto(BASE + '/notifications');
    check('notifications for this school show', await seen(pg, 'Maya will be absent'));
    check('notifications query scoped to school', calls((l) => l.path === '/rest/v1/notification_outbox' && l.method === 'GET').every((l) => l.query.includes('school_id=eq.')));
    await shot(pg, '04-notifications');

    // ---- 3. switch to parent workspace
    await pg.goto(BASE + '/teacher');
    await pg.getByRole('button', { name: 'Switch school or role' }).first().click();
    await pg.getByRole('button', { name: 'Rainbow Preschool, Parent' }).click();
    check('parent home shows own child', await seen(pg, 'Kiran'));
    check('school bar switches school', await seen(pg, 'Rainbow Preschool') && await seen(pg, 'Parent'));
    check('no teacher data left after switching', (await pg.getByText('Aarav').count()) === 0);
    const kq = calls((l) => l.path === '/rest/v1/children' && l.query.includes('child_guardians')).at(-1);
    check('children query scoped to school + my guardianship', kq && kq.query.includes(`school_id=eq.${S2}`) && kq.query.includes(`child_guardians.guardian_id=eq.${U.priya}`), kq?.query);
    check('school notice shows', await seen(pg, 'Sports Day on Friday'));
    check('diary shows lunch + nap', await seen(pg, 'Ate most') && await seen(pg, '12:30–13:40'));
    check('toilet hidden (diary field off at Rainbow)', (await pg.getByText('Toilet', { exact: true }).count()) === 0);
    check('Learn tab hidden (module off)', (await pg.getByText('Learn', { exact: true }).count()) === 0);
    check('Chat tab hidden (module off)', (await pg.getByText('Chat', { exact: true }).count()) === 0);
    check('Photos tab still there', (await pg.getByText('Photos', { exact: true }).count()) > 0);
    await shot(pg, '05-parent-home');

    await pg.getByRole('button', { name: 'Tell the teacher' }).click();
    await pg.waitForTimeout(600);
    const ab = calls((l) => l.path === '/rest/v1/attendance' && l.method === 'POST').at(-1);
    const inTomorrow = new Date(Date.UTC(...inToday.split('-').map((n, i) => (i === 1 ? n - 1 : +n)))); inTomorrow.setUTCDate(inTomorrow.getUTCDate() + 1);
    check('absence uses Rainbow’s date (India), tomorrow', ab && ab.body.date === inTomorrow.toISOString().slice(0, 10) && ab.body.status === 'absent', ab?.body);

    // ---- 4. choice is remembered after a reload
    await pg.reload();
    check('reload keeps the chosen school + role', await seen(pg, 'Kiran') && (await pg.getByText('Where would you like to go?').count()) === 0);
    await c.close();
  }

  // ---- 5. new invite is claimed automatically
  {
    const c = await context(browser, 'neha');
    const pg = await page(c, '/');
    check('pending invitation claimed on login', await seen(pg, 'Maya'));
    check('claim_invitations called', calls((l) => l.path === '/rest/v1/rpc/claim_invitations').length === 1);
    check('single workspace skips chooser', (await pg.getByText('Where would you like to go?').count()) === 0);
    check('single workspace: no Switch button', (await pg.getByRole('button', { name: 'Switch school or role' }).count()) === 0);
    await shot(pg, '06-parent-single-school');
    await c.close();
  }

  // ---- 6. no school / super admin
  {
    const c = await context(browser, 'newbie');
    const pg = await page(c, '/');
    check('no memberships → friendly notice', await seen(pg, 'Not linked to a school yet'));
    await shot(pg, '07-not-linked');
    await c.close();
    const c2 = await context(browser, 'boss');
    const pg2 = await page(c2, '/');
    check('super admin → pointed to the website', await seen(pg2, 'Super admins use the website'));
    check('website button shown', await pg2.getByRole('button', { name: 'Open the website' }).isVisible());
    await c2.close();
  }

  // ---- 7. forgot password
  {
    const c = await context(browser, null);
    const pg = await page(c, '/login');
    await seen(pg, 'Big days');
    await pg.getByRole('button', { name: 'Forgot your password?' }).click();
    await pg.locator('input').nth(0).fill('neha@x.dev');
    await pg.getByRole('button', { name: 'Send reset link' }).click();
    check('reset confirmation shown', await seen(pg, 'reset link is on its way'));
    const rc = calls((l) => l.path === '/auth/v1/recover').at(-1);
    check('reset link points at the website', rc && decodeURIComponent(rc.query).includes('https://admin.example.com/reset-password'), rc?.query);
    await c.close();
  }

  check('no page errors', errors.length === 0, errors);
} finally {
  await browser.close();
  if (!DEV_URL) server.close();
}
console.log(`\n${pass} passed, ${fail} failed · screenshots in ${shots}`);
process.exit(fail ? 1 : 0);
