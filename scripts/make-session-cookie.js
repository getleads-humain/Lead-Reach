/**
 * Login as the demo user via Supabase and capture the EXACT cookies the
 * @supabase/ssr server client wants to set, so e2e scripts can call
 * authenticated APIs. Usage: node scripts/make-session-cookie.js /tmp/c2.txt
 */
async function main() {
  const { readFileSync, writeFileSync } = await import('node:fs');
  const env = {};
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  const outPath = process.argv[2] || '/tmp/c2.txt';

  const { createServerClient } = await import('@supabase/ssr');

  // In-memory cookie jar: capture every cookie the client wants to set.
  const jar = new Map();
  const serverClient = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => [...jar.entries()].map(([name, value]) => ({ name, value })),
        setAll: (cookiesToSet) => {
          for (const { name, value } of cookiesToSet) {
            if (value === '') jar.delete(name);
            else jar.set(name, value);
          }
        },
      },
    },
  );

  const { error } = await serverClient.auth.signInWithPassword({
    email: 'demo@leadreach.test',
    password: 'Demo1234!Pass',
  });
  if (error) {
    console.error('LOGIN FAILED:', error.message);
    process.exit(1);
  }

  const cookieHeader = [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
  writeFileSync(outPath, cookieHeader);
  console.log('COOKIE WRITTEN to', outPath, '— cookies:', [...jar.keys()].join(', '), '— total len', cookieHeader.length);
}

main().catch((e) => { console.error(e); process.exit(1); });
