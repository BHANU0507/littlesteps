/**
 * Small, dependency-free CSV reader for the admin portal's import screens.
 * Handles: quoted fields with commas/newlines/escaped quotes, Excel's BOM, comma OR semicolon
 * delimiters (European Excel), Windows line endings, blank lines, and friendly header names.
 */
import type { ChildImportRow, PeopleImportRow } from './types.ts';

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], field = '', inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"' && field === '') inQuotes = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

const normal = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Header aliases people actually type → API field names. */
const ALIASES: Record<string, string> = {
  first: 'first_name', firstname: 'first_name', given_name: 'first_name', child_first_name: 'first_name',
  last: 'last_name', lastname: 'last_name', surname: 'last_name', family_name: 'last_name', child_last_name: 'last_name',
  dob: 'date_of_birth', birthday: 'date_of_birth', birth_date: 'date_of_birth', date_of_birth_yyyy_mm_dd: 'date_of_birth',
  class: 'class_name', classroom: 'class_name', group: 'class_name', section: 'class_name',
  classes: 'class_names', class_name: 'class_name',
  consent: 'photo_consent', photos_ok: 'photo_consent', photo_permission: 'photo_consent',
  allergy: 'allergies',
  parent: 'parent_name', parent_full_name: 'parent_name', guardian: 'parent_name', guardian_name: 'parent_name',
  parent_mail: 'parent_email', guardian_email: 'parent_email', parent_e_mail: 'parent_email',
  name: 'full_name', teacher_name: 'full_name', e_mail: 'email', mail: 'email', email_address: 'email',
};

/** First row is the header. Returns objects keyed by API field names. */
export function csvToObjects(text: string): Record<string, string>[] {
  const [head, ...body] = parseCsv(text);
  if (!head) return [];
  const keys = head.map((h) => { const n = normal(h); return ALIASES[n] ?? n; });
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}

const yes = (v: string | undefined) => /^(y|yes|true|1|ok|si|sí|ja|oui|haan|ha)$/i.test((v ?? '').trim());

/** Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (day first, as most schools outside the US write it). */
export function normalizeDate(v: string | undefined, dayFirst = true): string | undefined {
  const s = (v ?? '').trim();
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return s; // let the server report it
  const [a, b, y] = [m[1]!, m[2]!, m[3]!];
  const [d, mo] = dayFirst ? [a, b] : [b, a];
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

export function childRowsFromCsv(text: string, opts: { dayFirst?: boolean } = {}): ChildImportRow[] {
  return csvToObjects(text).map((o) => ({
    first_name: o.first_name ?? '',
    last_name: o.last_name ?? '',
    date_of_birth: normalizeDate(o.date_of_birth, opts.dayFirst ?? true),
    class_name: o.class_name || undefined,
    photo_consent: yes(o.photo_consent),
    allergies: o.allergies || undefined,
    parent_email: o.parent_email || undefined,
    parent_name: o.parent_name || undefined,
  }));
}

export function peopleRowsFromCsv(text: string): PeopleImportRow[] {
  return csvToObjects(text).map((o) => ({
    email: o.email ?? '',
    full_name: o.full_name ?? '',
    role: (o.role?.toLowerCase().replace(/\s+/g, '_') || undefined) as PeopleImportRow['role'],
    class_names: o.class_names || o.class_name || undefined,
  }));
}

/** Templates offered as "Download sample CSV" in the admin portal. */
export const CHILDREN_CSV_TEMPLATE =
  'first_name,last_name,date_of_birth,class_name,photo_consent,allergies,parent_name,parent_email\n' +
  'Anya,Sen,2022-01-05,KG-1 Sunflowers,yes,,Ritu Sen,ritu.sen@example.com\n' +
  'Kabir,Sen,2021-06-20,KG-2 Daisies,yes,Peanuts,Ritu Sen,ritu.sen@example.com\n';

export const PEOPLE_CSV_TEMPLATE =
  'full_name,email,role,class_names\n' +
  'Leela Das,leela@example.com,teacher,KG-1 Sunflowers; KG-2 Daisies\n' +
  'Ravi Kumar,ravi@example.com,school_admin,\n';
