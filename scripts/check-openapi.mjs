// Keeps docs/api/openapi.json honest:
//   1. it is a valid OpenAPI 3.1 document
//   2. every documented function exists in the database with exactly these parameters
//      (names, and which ones are required = no default in SQL)
//   3. every function the API migration exposes to logged-in users is documented
// Run: npm run test:openapi
import SwaggerParser from '@apidevtools/swagger-parser';
import fs from 'fs';
import { setup } from '../supabase/tests/harness.mjs';

const spec = JSON.parse(fs.readFileSync('docs/api/openapi.json', 'utf8'));
let fail = 0;
const check = (name, cond, extra) => { if (!cond) fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : `  → ${JSON.stringify(extra)}`)); };

try { await SwaggerParser.validate(structuredClone(spec)); check('spec is valid OpenAPI 3.1', true); }
catch (e) { check('spec is valid OpenAPI 3.1', false, e.message); }

const { db } = await setup('.');
const rpcPaths = Object.keys(spec.paths).filter((p) => p.startsWith('/rpc/'));

for (const p of rpcPaths) {
  const fn = p.slice(5);
  const r = await db.query(`
    select p.proargnames, p.proargmodes, p.pronargs, p.pronargdefaults
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = $1`, [fn]);
  if (r.rows.length !== 1) { check(`${fn}: exists once in the database`, false, `${r.rows.length} found`); continue; }
  const { proargnames, proargmodes, pronargs, pronargdefaults } = r.rows[0];
  const names = (proargnames ?? []).filter((_, i) => !proargmodes || ['i', 'b'].includes(proargmodes[i])).slice(0, pronargs);
  const requiredDb = names.slice(0, pronargs - pronargdefaults);
  const body = spec.paths[p].post.requestBody.content['application/json'].schema;
  const docNames = Object.keys(body.properties ?? {});
  const docRequired = body.required ?? [];
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  check(`${fn}: parameters match`, same(names, docNames), { db: names, docs: docNames });
  check(`${fn}: required parameters match`, same(requiredDb, docRequired), { db: requiredDb, docs: docRequired });
}

// Every function granted to `authenticated` in the API migration must be documented
const mig = fs.readFileSync('supabase/migrations/20261202000600_api.sql', 'utf8');
const block = mig.slice(mig.indexOf('foreach f in array array['));
const exposed = [...block.matchAll(/'([a-z_]+)\(/g)].map((m) => m[1]);
for (const fn of new Set([...exposed, 'invitation_preview'])) {
  check(`${fn}: documented`, rpcPaths.includes(`/rpc/${fn}`));
}

console.log(`\n${fail ? fail + ' failed' : 'all passed'} (${rpcPaths.length} functions documented)`);
process.exit(fail ? 1 : 0);
