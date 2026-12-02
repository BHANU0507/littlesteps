// Shared test harness: an in-process Postgres (PGlite) with small stand-ins for
// Supabase's auth and storage schemas, all migrations + seed applied,
// and helpers to run SQL as a given user.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

export async function setup(root = '.') {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role supabase_auth_admin;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email varchar(255)); -- same type as real Supabase
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as
      $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
    create publication supabase_realtime;
    grant usage on schema auth, storage, public to authenticated, anon;
    grant all on storage.objects to authenticated;
    alter default privileges in schema public grant all on tables to authenticated, anon;
    alter default privileges in schema public grant all on sequences to authenticated;
    alter default privileges in schema public grant execute on functions to authenticated, anon;
  `);
  for (const f of fs.readdirSync(root + '/supabase/migrations').sort()) {
    try { await db.exec(fs.readFileSync(`${root}/supabase/migrations/${f}`, 'utf8')); }
    catch (e) { console.error('MIGRATION FAILED', f, e.message); process.exit(1); }
  }
  await db.exec(fs.readFileSync(root + '/supabase/seed.sql', 'utf8'));

  let ok = 0, fail = 0;
  const ids = {};
  const check = (name, cond, extra) => { cond ? ok++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : `  → ${JSON.stringify(extra)}`)); };
  const signup = async (who, email) => {
    const r = await db.query(`insert into auth.users(email) values ($1) returning id`, [email]);
    ids[who] = r.rows[0].id;
    return ids[who];
  };
  const as = async (who, sql, params = []) => {
    const role = who === 'anon' ? 'anon' : 'authenticated';
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${ids[who] ?? ''}', false); set role ${role};`);
    try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
  };
  const rows = async (who, sql, params = []) => (await as(who, sql, params)).rows;
  const one = async (who, sql, params = []) => (await rows(who, sql, params))[0];
  /** Expect an error; optionally check its SQLSTATE code and/or a message regex. */
  const fails = async (name, who, sql, params = [], code, re) => {
    try { await as(who, sql, params); check(name, false, 'no error'); }
    catch (e) {
      const good = (!code || e.code === code) && (!re || re.test(e.message));
      check(name, good, { code: e.code, message: e.message });
    }
  };
  const done = () => { console.log(`\n${ok} passed, ${fail} failed`); return fail; };
  return { db, ids, check, signup, as, rows, one, fails, done };
}

export const S1 = '00000000-0000-0000-0000-000000000001';
export const S2 = '00000000-0000-0000-0000-000000000002';
export const C1 = '00000000-0000-0000-0000-0000000000c1';
export const C2 = '00000000-0000-0000-0000-0000000000c2';
export const C3 = '00000000-0000-0000-0000-0000000000c3';
export const MAYA = '00000000-0000-0000-0000-0000000000a2';
export const LIAM = '00000000-0000-0000-0000-0000000000a3';
export const ARJUN = '00000000-0000-0000-0000-0000000000b1';
export const MIA = '00000000-0000-0000-0000-0000000000b2';

export async function signupSeedUsers(h) {
  for (const [w, e] of [['super', 'super@littlesteps.dev'], ['anita', 'anita@sunflower.dev'], ['ravi', 'ravi@rainbow.dev'],
    ['priya', 'priya@sunflower.dev'], ['neha', 'neha@family.dev'], ['sam', 'sam@rainbow.dev']]) await h.signup(w, e);
}
