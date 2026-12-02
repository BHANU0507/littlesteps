import { test } from 'node:test';
import assert from 'node:assert/strict';
import { childRowsFromCsv, normalizeDate, parseCsv, peopleRowsFromCsv } from '../src/csv.ts';
import { ApiError, toApiError } from '../src/errors.ts';
import { createApi } from '../src/api.ts';

// ---------- CSV ----------
test('parses quoted fields with commas, quotes and newlines', () => {
  const rows = parseCsv('a,b,c\n"Sen, Anya","He said ""hi""","line1\nline2"\n');
  assert.deepEqual(rows[1], ['Sen, Anya', 'He said "hi"', 'line1\nline2']);
});

test('handles Excel BOM, CRLF, blank lines and semicolons', () => {
  const rows = parseCsv('﻿first;last\r\n\r\nAnya;Sen\r\n');
  assert.deepEqual(rows, [['first', 'last'], ['Anya', 'Sen']]);
});

test('maps friendly headers to API fields', () => {
  const [r] = childRowsFromCsv('First Name,Surname,DOB,Class,Photos OK,Parent,Parent E-mail\nAnya,Sen,05/01/2022,KG-1,Yes,Ritu Sen,ritu@x.com\n');
  assert.deepEqual(r, {
    first_name: 'Anya', last_name: 'Sen', date_of_birth: '2022-01-05', class_name: 'KG-1', photo_consent: true,
    allergies: undefined, parent_email: 'ritu@x.com', parent_name: 'Ritu Sen',
  });
});

test('dates: day-first by default, US order optional, ISO untouched', () => {
  assert.equal(normalizeDate('5/1/2022'), '2022-01-05');
  assert.equal(normalizeDate('5/1/2022', false), '2022-05-01');
  assert.equal(normalizeDate('2022-01-05'), '2022-01-05');
  assert.equal(normalizeDate('31.12.2021'), '2021-12-31');
  assert.equal(normalizeDate('soon'), 'soon'); // server reports the error
  assert.equal(normalizeDate(''), undefined);
});

test('people rows: role normalised, class names kept', () => {
  const [a, b] = peopleRowsFromCsv('Name,Email,Role,Classes\nLeela,leela@x.com,Teacher,"KG-1; KG-2"\nRavi,ravi@x.com,School Admin,\n');
  assert.equal(a!.role, 'teacher');
  assert.equal(a!.class_names, 'KG-1; KG-2');
  assert.equal(b!.role, 'school_admin');
  assert.equal(b!.full_name, 'Ravi');
});

// ---------- Errors ----------
test('our function messages are kept, with the field', () => {
  const e = toApiError({ code: '22023', message: 'Enter a valid email address', hint: 'email' });
  assert.equal(e.kind, 'invalid');
  assert.equal(e.field, 'email');
  assert.equal(e.message, 'Enter a valid email address');
});

test('raw database messages are replaced with friendly ones', () => {
  const e = toApiError({ code: '23514', message: 'new row for relation "schools" violates check constraint "x"' });
  assert.equal(e.kind, 'invalid');
  assert.doesNotMatch(e.message, /relation|violates/);
});

test('plan limit and forbidden', () => {
  assert.equal(toApiError({ code: 'P0001', hint: 'plan_limit', message: 'This school has reached its plan limit of 60 children' }).kind, 'plan_limit');
  assert.equal(toApiError({ code: '42501', message: 'permission denied for function x' }).message, "You don't have permission to do that.");
});

test('network failures', () => {
  assert.equal(toApiError(new TypeError('Failed to fetch')).kind, 'network');
});

// ---------- Client wiring (fake Supabase) ----------
test('client calls the right function with the right argument names', async () => {
  const calls: [string, unknown][] = [];
  const fake = { rpc: async (fn: string, args: unknown) => { calls.push([fn, args]); return { data: { invitation_id: 'i1' }, error: null }; } };
  const api = createApi(fake as never);
  const r = await api.school('s1').invite({ email: 'a@b.dev', fullName: 'A', role: 'teacher', classIds: ['c1'] });
  assert.equal(r.invitation_id, 'i1');
  assert.deepEqual(calls[0], ['invite_member', { p_school: 's1', p_email: 'a@b.dev', p_full_name: 'A', p_role: 'teacher', p_class_ids: ['c1'], p_child_ids: [] }]);
});

test('client turns errors into ApiError', async () => {
  const fake = { rpc: async () => ({ data: null, error: { code: '42501', message: "Only this school's admins can do this" } }) };
  await assert.rejects(createApi(fake as never).school('s1').dashboard(), (e: unknown) => e instanceof ApiError && e.kind === 'forbidden');
});
