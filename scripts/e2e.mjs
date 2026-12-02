// Builds the website and/or the app against a *mock* Supabase and runs the browser tests.
// Works the same on Windows, macOS and Linux:   node scripts/e2e.mjs [admin|mobile|all]
// Mock values are passed as real environment variables, which win over your .env files,
// so your own Supabase settings are never used (or changed) by the tests.
import { spawnSync } from 'child_process';

const which = process.argv[2] ?? 'all';
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: 'https://mock.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
  EXPO_PUBLIC_SUPABASE_URL: 'https://mock.supabase.co',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
  EXPO_PUBLIC_WEBSITE_URL: 'https://admin.example.com',
};
const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  const r = spawnSync(cmd, { stdio: 'inherit', shell: true, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (which === 'admin' || which === 'all') {
  run('npm run build -w @littlesteps/admin');
  run('node apps/admin/e2e/run.mjs');
}
if (which === 'mobile' || which === 'all') {
  run('npm run build:web-test -w @littlesteps/mobile');
  run('npm run test:e2e -w @littlesteps/mobile');
}
