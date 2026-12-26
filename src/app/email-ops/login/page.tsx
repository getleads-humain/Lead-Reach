'use client';

/**
 * /email-ops/login — founder gate for the Email Ops Console.
 * Only the founder credentials open the agentic mail system; failures are
 * rate-limited server-side (5 attempts / 15 min) and logged to the audit
 * ledger.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, BadgeCheck, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function EmailOpsLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/email-ops/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        router.replace('/email-ops');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? 'Login failed.');
    } catch {
      setError('Network error — please retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dark email-ops-dark relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 text-foreground">
      {/* Ambient background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(900px 500px at 15% -10%, color-mix(in oklab, var(--color-primary) 14%, transparent), transparent 60%), radial-gradient(700px 500px at 110% 110%, color-mix(in oklab, #38bdf8 10%, transparent), transparent 55%)',
        }}
      />
      <div className="relative w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[0_0_60px_color-mix(in_oklab,var(--color-primary)_50%,transparent)]">
            <Mail className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">LeadReach Email Operations</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Agentic mail system · 15 dedicated AI-agent inboxes
            </p>
          </div>
        </div>

        {/* Card */}
        <form
          onSubmit={submit}
          className="rounded-2xl border border-border bg-card/80 p-7 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-5 flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span>Founder access only — sessions are audited</span>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-username">Username</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="login-username"
                  autoComplete="username"
                  placeholder="admin username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="login-password">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-950/40 px-3 py-2.5 text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full gap-2" disabled={busy || !username || !password}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
              {busy ? 'Verifying…' : 'Enter Email Ops Console'}
            </Button>
          </div>

          <div className="mt-6 border-t border-border pt-4 text-[11px] leading-relaxed text-muted-foreground/70">
            Every mailbox in this workspace is a real <span className="font-mono text-muted-foreground">@atomicmail.ai</span>{' '}
            account owned by exactly one AI agent, with its own independent rate limits —
            protected end-to-end by Atomic Mail&apos;s signed delivery (SPF / DKIM / DMARC).
          </div>
        </form>
      </div>
    </div>
  );
}
