'use client';

/**
 * Email Ops Console — the founder-only agentic email workspace.
 * ================================================================
 * One screen to watch the entire AI workforce operate its 15 dedicated
 * @atomicmail.ai inboxes: live mailboxes with independent per-agent quota
 * meters, real message threads (agents reading + sending their own mail),
 * the autonomous mail-operations engine, founder compose, and the full
 * activity ledger — "what's cooking under the email hood".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowDownLeft, ArrowUpRight, BadgeCheck, Inbox, KeyRound, Loader2,
  LogOut, Mail, MailPlus, Monitor, Phone, RefreshCw, Send, ShieldCheck, Zap,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { AGENT_META, metaFor } from '@/lib/email-ops/agent-meta';

// ── API shapes ────────────────────────────────────────────────────────────────

interface MailboxView {
  slug: string;
  email: string;
  username: string;
  purpose: string;
  provisioned: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  lastCycleAt: string | null;
  lastCycleAction: string | null;
  lastMessageAt: string | null;
  unread: number;
  totalCached: number;
  sendsToday: number;
  quota: { messagesPerDay: number; recipientsPerDay: number; recipientsPerMessage: number; storageMb: number };
  totalSent: number;
  totalReceived: number;
  status: string;
}

interface MessageItem {
  id: string;
  emailId: string;
  direction: string;
  fromAddress: string;
  fromName: string;
  to: { email: string; name?: string }[];
  subject: string;
  preview: string;
  receivedAt: string;
  seen: boolean;
}

interface ActivityItem {
  id: string;
  agentSlug: string;
  action: string;
  summary: string;
  status: string;
  createdAt: string;
}

interface OverviewData {
  stats: {
    mailboxes: number;
    provisioned: number;
    totalUnread: number;
    totalMessages: number;
    sendsToday: number;
    messagesToday: number;
    errorsToday: number;
    quotaSentToday: number;
    quotaCeilingPerAgent: number;
  };
  activity: ActivityItem[];
}

interface ConsoleSession {
  username: string;
  displayName: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function relativeTime(iso: string | null): string {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 45_000) return 'just now';
  if (diff < 3_600_000) return `${Math.max(1, Math.round(diff / 60_000))}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return `${Math.round(diff / 86_400_000)}d ago`;
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function agentColorStyle(slug: string): { background: string; borderColor: string; color: string } {
  const { color } = metaFor(slug);
  return {
    background: `color-mix(in oklab, ${color} 16%, transparent)`,
    borderColor: `color-mix(in oklab, ${color} 45%, transparent)`,
    color,
  };
}

const ACTION_ICONS: Record<string, { icon: typeof Send; label: string; tone: string }> = {
  send: { icon: Send, label: 'send', tone: 'text-emerald-400' },
  compose: { icon: MailPlus, label: 'compose', tone: 'text-sky-400' },
  triage: { icon: Inbox, label: 'triage', tone: 'text-violet-400' },
  sync: { icon: RefreshCw, label: 'sync', tone: 'text-slate-400' },
  'cycle-batch': { icon: Zap, label: 'cycle', tone: 'text-amber-400' },
  'cycle-error': { icon: AlertCircle, label: 'cycle-error', tone: 'text-red-400' },
  'sync-error': { icon: AlertCircle, label: 'sync-error', tone: 'text-red-400' },
  login: { icon: KeyRound, label: 'login', tone: 'text-emerald-400' },
  'login-failed': { icon: ShieldCheck, label: 'login-failed', tone: 'text-red-400' },
  logout: { icon: LogOut, label: 'logout', tone: 'text-slate-400' },
};

// ── Component ────────────────────────────────────────────────────────────────

export default function EmailOpsConsole({ session }: { session: ConsoleSession }) {
  const router = useRouter();
  const [view, setView] = useState<string>('center');
  const [mailboxes, setMailboxes] = useState<MailboxView[]>([]);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [selected, setSelected] = useState<MessageItem | null>(null);
  const [selectedBody, setSelectedBody] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [busy, setBusy] = useState<'' | 'sync' | 'cycle' | 'agent-cycle'>('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [search, setSearch] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const refreshMailboxes = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/api/email-ops/mailboxes', { cache: 'no-store' });
      if (res.status === 401) { router.replace('/email-ops/login'); return; }
      const data = (await res.json()) as { mailboxes: MailboxView[] };
      setMailboxes(data.mailboxes ?? []);
    } catch { /* transient network error — next poll retries */ }
  }, [router]);

  const refreshOverview = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/api/email-ops/overview', { cache: 'no-store' });
      if (res.status === 401) { router.replace('/email-ops/login'); return; }
      const data = (await res.json()) as OverviewData;
      setOverview(data);
    } catch { /* transient */ }
  }, [router]);

  const loadMessages = useCallback(async (slug: string): Promise<void> => {
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/email-ops/messages?slug=${encodeURIComponent(slug)}&limit=80`, { cache: 'no-store' });
      if (res.status === 401) { router.replace('/email-ops/login'); return; }
      const data = (await res.json()) as { messages: MessageItem[] };
      setMessages(data.messages ?? []);
    } catch {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, [router]);

  useEffect(() => {
    // Defer initial fetch to a timer callback (avoids synchronous setState
    // cascades inside the effect body) and poll every 45s.
    const initial = setTimeout(() => {
      void refreshMailboxes();
      void refreshOverview();
    }, 0);
    const interval = setInterval(() => {
      void refreshMailboxes();
      void refreshOverview();
    }, 45_000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [refreshMailboxes, refreshOverview]);

  useEffect(() => {
    if (view === 'center') return;
    // Defer to a timer callback for the same reason as above.
    const initial = setTimeout(() => void loadMessages(view), 0);
    return () => clearTimeout(initial);
  }, [view, loadMessages]);

  const openMailbox = useCallback((slug: string): void => {
    setSelected(null);
    setSelectedBody(null);
    setView(slug);
  }, []);

  const openCommandCenter = useCallback((): void => {
    setSelected(null);
    setSelectedBody(null);
    setView('center');
  }, []);

  const openMessage = useCallback(async (message: MessageItem): Promise<void> => {
    setSelected(message);
    setSelectedBody(null);
    try {
      const res = await fetch(
        `/api/email-ops/message?slug=${encodeURIComponent(view)}&emailId=${encodeURIComponent(message.emailId)}`,
        { cache: 'no-store' },
      );
      if (res.ok) {
        const data = (await res.json()) as { textBody: string };
        setSelectedBody(data.textBody ?? '');
      } else {
        setSelectedBody('(could not load message body)');
      }
      if (!message.seen) {
        void fetch('/api/email-ops/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: view, markSeen: [message.emailId] }),
        }).then(() => {
          setMessages((prev) => prev.map((m) => (m.emailId === message.emailId ? { ...m, seen: true } : m)));
          void refreshMailboxes();
        });
      }
    } catch {
      setSelectedBody('(could not load message body)');
    }
  }, [view, refreshMailboxes]);

  const syncAll = useCallback(async (): Promise<void> => {
    setBusy('sync');
    try {
      const res = await fetch('/api/email-ops/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { ok?: boolean; okCount?: number; failed?: number; fresh?: number; error?: string };
      if (data.ok) {
        showToast('ok', `Synced ${data.okCount ?? 0} live inboxes — ${data.fresh ?? 0} new message(s)`);
      } else {
        showToast('err', `Sync finished with ${data.failed ?? '?'} failure(s) — see activity feed`);
      }
    } catch {
      showToast('err', 'Sync request failed');
    } finally {
      setBusy('');
      await refreshMailboxes();
      await refreshOverview();
      if (view !== 'center') await loadMessages(view);
    }
  }, [showToast, refreshMailboxes, refreshOverview, view, loadMessages]);

  const runCycle = useCallback(async (mode: 'all' | 'next' | 'agent', slug?: string): Promise<void> => {
    setBusy(mode === 'agent' ? 'agent-cycle' : 'cycle');
    try {
      const res = await fetch('/api/email-ops/agent-cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'agent' ? { slug } : { mode }),
      });
      const data = (await res.json()) as {
        ok?: boolean; sent?: number; outcome?: string; subject?: string | null; error?: string | null;
      };
      if (mode === 'agent') {
        if (data.outcome === 'sent') showToast('ok', `Agent sent: ${data.subject ?? 'message'}`);
        else if (data.outcome === 'skipped-duplicate') showToast('ok', 'Routine already ran today (quota hygiene)');
        else showToast('err', `Routine failed: ${(data.error ?? 'unknown').slice(0, 120)}`);
      } else if (data.ok) {
        showToast('ok', `Agentic cycle complete — ${data.sent ?? 0} real send(s) from agent mailboxes`);
      } else {
        showToast('err', 'Cycle finished with failures — see activity feed');
      }
    } catch {
      showToast('err', 'Cycle request failed');
    } finally {
      setBusy('');
      await refreshMailboxes();
      await refreshOverview();
      if (view !== 'center') await loadMessages(view);
    }
  }, [showToast, refreshMailboxes, refreshOverview, view, loadMessages]);

  const logout = useCallback(async (): Promise<void> => {
    await fetch('/api/email-ops/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/email-ops/login');
  }, [router]);

  const activeMailbox = useMemo(
    () => mailboxes.find((m) => m.slug === view) ?? null,
    [mailboxes, view],
  );

  const filteredMailboxes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mailboxes;
    return mailboxes.filter(
      (m) =>
        m.slug.includes(q) ||
        m.email.toLowerCase().includes(q) ||
        metaFor(m.slug).name.toLowerCase().includes(q),
    );
  }, [mailboxes, search]);

  const visibleMessages = useMemo(() => messages, [messages]);

  return (
    <div className="dark email-ops-dark min-h-screen bg-background text-foreground">
      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-border bg-[color-mix(in_oklab,var(--color-background)_88%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-4 px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[0_0_24px_color-mix(in_oklab,var(--color-primary)_45%,transparent)]">
              <Mail className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight">LeadReach · Email Operations</div>
              <div className="text-[11px] text-muted-foreground">
                Agentic mail system — 15 dedicated inboxes, one per agent
              </div>
            </div>
          </div>

          <div className="ml-2 hidden items-center gap-2 xl:flex">
            <Badge variant="outline" className="gap-1.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
              <BadgeCheck className="h-3 w-3" /> atomicmail.ai · live
            </Badge>
            <Badge variant="outline" className="gap-1.5 text-muted-foreground">
              JMAP · RFC 8620/8621
            </Badge>
            <Badge variant="outline" className="gap-1.5 text-muted-foreground">
              Independent per-agent quotas
            </Badge>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/comms-ops')}
              title="SMS & voice-call operations for the workforce (AgenticMail)"
            >
              <Phone className="h-4 w-4" />
              <span className="hidden md:inline">Comms Ops</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void runCycle('next')}
              disabled={busy !== ''}
              title="Run the next agent's autonomous mail routine"
            >
              {busy === 'cycle' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              <span className="hidden md:inline">Agent cycle</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void syncAll()}
              disabled={busy !== ''}
              title="Pull live mail from every agent inbox"
            >
              {busy === 'sync' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden md:inline">Sync</span>
            </Button>
            <Button size="sm" onClick={() => setComposeOpen(true)} className="gap-1.5">
              <MailPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Compose</span>
            </Button>
            <Separator orientation="vertical" className="mx-1 h-6" />
            <div className="flex items-center gap-2">
              <div className="hidden text-right leading-tight sm:block">
                <div className="text-xs font-medium">{session.displayName}</div>
                <div className="text-[11px] text-muted-foreground">{session.username}</div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => void logout()} title="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1600px] gap-0 px-0 lg:px-6">
        {/* ── Sidebar: the 15 agent mailboxes ─────────────────────────────── */}
        <aside className="sticky top-16 relative hidden h-[calc(100vh-4rem)] w-[310px] shrink-0 flex-col border-r border-border lg:flex">
          <div className="flex items-center gap-2 px-4 pb-3 pt-5">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search agents…"
              className="h-8 border-border bg-input text-xs"
            />
          </div>
          <button
            onClick={openCommandCenter}
            className={`mx-3 mb-2 flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
              view === 'center'
                ? 'border-primary/40 bg-primary/10 text-foreground'
                : 'border-transparent text-muted-foreground hover:border-border hover:bg-secondary'
            }`}
          >
            <Monitor className="h-4 w-4 text-primary" />
            <span className="font-medium">Command Center</span>
            {overview && overview.stats.totalUnread > 0 && (
              <Badge className="ml-auto h-5 min-w-5 rounded-full px-1.5 text-[10px]">{overview.stats.totalUnread}</Badge>
            )}
          </button>

          <div className="px-5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Agent mailboxes · {mailboxes.length}
          </div>
          <ScrollArea className="flex-1 px-2 pb-6 [&>[data-radix-scroll-area-viewport]>div]:!block">
            <div className="space-y-0.5 pb-8">
              {filteredMailboxes.map((m) => {
                const meta = metaFor(m.slug);
                const active = view === m.slug;
                const quotaPct = Math.min(100, Math.round((m.sendsToday / (m.quota?.messagesPerDay ?? 100)) * 100));
                return (
                  <button
                    key={m.slug}
                    onClick={() => openMailbox(m.slug)}
                    className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      active ? 'bg-secondary' : 'hover:bg-secondary/60'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold"
                      style={agentColorStyle(m.slug)}
                    >
                      {meta.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className={`truncate text-[13px] font-medium ${active ? 'text-foreground' : 'text-foreground/90'}`}>
                          {meta.name}
                        </span>
                        {m.unread > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                            {m.unread}
                          </span>
                        )}
                        {m.lastSyncError && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" title={m.lastSyncError} />
                        )}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">{m.email}</span>
                      <span
                        className={`mt-1 inline-flex w-fit items-center rounded-full px-1.5 py-px text-[9px] font-medium tabular-nums ${
                          quotaPct > 80 ? 'bg-amber-500/15 text-amber-300' : 'bg-secondary text-muted-foreground'
                        }`}
                        title={`Independent per-account quota: ${m.sendsToday}/${m.quota?.messagesPerDay ?? 100} messages today`}
                      >
                        {m.sendsToday}/{m.quota?.messagesPerDay ?? 100} sent today
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#04040a] to-transparent" />
        </aside>

        {/* ── Main area ───────────────────────────────────────────────────── */}
        <main className="min-h-[calc(100vh-4rem)] w-full min-w-0 py-6">
          {view === 'center' ? (
            <CommandCenter
              mailboxes={mailboxes}
              overview={overview}
              onOpenMailbox={openMailbox}
              onRunFullCycle={() => void runCycle('all')}
              busy={busy}
            />
          ) : (
            <AgentInbox
              mailbox={activeMailbox}
              messages={visibleMessages}
              loading={loadingMessages}
              selected={selected}
              selectedBody={selectedBody}
              onOpenMessage={(m) => void openMessage(m)}
              onSyncOne={async () => {
                setBusy('sync');
                try {
                  const res = await fetch('/api/email-ops/sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ slug: view }),
                  });
                  const data = (await res.json()) as { ok?: boolean; result?: { fresh?: number; error?: string }; error?: string };
                  if (data.ok) showToast('ok', `Inbox synced — ${data.result?.fresh ?? 0} new message(s)`);
                  else showToast('err', `Sync failed: ${(data.error ?? data.result?.error ?? 'unknown').slice(0, 120)}`);
                } catch {
                  showToast('err', 'Sync request failed');
                } finally {
                  setBusy('');
                  await loadMessages(view);
                  await refreshMailboxes();
                }
              }}
              onRunRoutine={() => void runCycle('agent', view)}
              busy={busy}
            />
          )}
        </main>
      </div>

      {/* ── Console footer ─────────────────────────────────────────────── */}
      <footer className="mt-2 border-t border-border px-6 py-4 text-[11px] text-muted-foreground">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-5 gap-y-1">
          <span className="flex items-center gap-1.5">
            <BadgeCheck className="h-3.5 w-3.5 text-primary" />
            Atomic Mail · JMAP RFC 8620/8621 · real @atomicmail.ai accounts
          </span>
          <span>15 dedicated inboxes — one account, one API key and one rate-limit bucket per agent</span>
          <span className="ml-auto flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Founder-only workspace · sessions audited in the EmailOps ledger
          </span>
        </div>
      </footer>

      {/* ── Compose ─────────────────────────────────────────────────────── */}
      <ComposeDialog
        open={composeOpen}
        onOpenChange={setComposeOpen}
        mailboxes={mailboxes}
        onSent={() => {
          void refreshMailboxes();
          void refreshOverview();
          if (view !== 'center') void loadMessages(view);
        }}
        showToast={showToast}
      />

      {/* ── Toast ───────────────────────────────────────────────────────── */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${
            toast.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
              : 'border-red-500/40 bg-red-950/90 text-red-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {toast.kind === 'ok' ? <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Command Center ────────────────────────────────────────────────────────────

function CommandCenter({
  mailboxes,
  overview,
  onOpenMailbox,
  onRunFullCycle,
  busy,
}: {
  mailboxes: MailboxView[];
  overview: OverviewData | null;
  onOpenMailbox: (slug: string) => void;
  onRunFullCycle: () => void;
  busy: string;
}) {
  const stats = overview?.stats;
  return (
    <div className="space-y-6 px-4 lg:px-0">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Live mailboxes"
          value={stats ? `${stats.provisioned}/${stats.mailboxes}` : '—'}
          sub="real @atomicmail.ai accounts"
          accent="#10b981"
        />
        <StatCard label="Unread across fleet" value={stats ? String(stats.totalUnread) : '—'} sub="agents triage autonomously" accent="#38bdf8" />
        <StatCard label="Agentic sends today" value={stats ? String(stats.quotaSentToday) : '—'} sub={`ceiling ${stats?.quotaCeilingPerAgent ?? 100}/day per agent`} accent="#f59e0b" />
        <StatCard label="Messages cached" value={stats ? String(stats.totalMessages) : '—'} sub="from live JMAP syncs" accent="#a78bfa" />
        <StatCard
          label="Errors today"
          value={stats ? String(stats.errorsToday) : '—'}
          sub={stats && stats.errorsToday === 0 ? 'all systems nominal' : 'see activity feed'}
          accent={stats && stats.errorsToday > 0 ? '#ef4444' : '#4ade80'}
        />
      </div>

      {/* Agent grid + activity feed */}
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">The mail room — every agent&apos;s dedicated inbox</h2>
            <Button variant="outline" size="sm" onClick={onRunFullCycle} disabled={busy !== ''} className="gap-1.5">
              {busy === 'cycle' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              Run full agent cycle
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {mailboxes.map((m) => {
              const meta = metaFor(m.slug);
              const quotaPct = Math.min(100, Math.round((m.sendsToday / (m.quota?.messagesPerDay ?? 100)) * 100));
              return (
                <button
                  key={m.slug}
                  onClick={() => onOpenMailbox(m.slug)}
                  className="group rounded-xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_8px_40px_-12px_color-mix(in_oklab,var(--color-primary)_30%,transparent)]"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-bold" style={agentColorStyle(m.slug)}>
                      {meta.initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">{meta.name}</span>
                        {m.unread > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                            {m.unread}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">{m.email}</div>
                      <div className="mt-1 truncate text-[11px] text-zinc-400">{meta.title}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[10px] text-zinc-400">
                    <span>
                      last activity {relativeTime(m.lastMessageAt)}
                      {m.lastSyncError ? ' · sync issue' : ''}
                    </span>
                    <span className="tabular-nums">{m.sendsToday}/{m.quota?.messagesPerDay ?? 100} sent</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-secondary">
                    <div className={`h-full min-w-[5px] rounded-full ${quotaPct > 80 ? 'bg-amber-500' : 'bg-primary'}`} style={{ width: `${quotaPct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Activity ledger */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">What&apos;s cooking — live activity</h2>
            <Badge variant="outline" className="text-[10px] text-muted-foreground">audit ledger</Badge>
          </div>
          <div className="relative rounded-xl border border-border bg-card">
            <ScrollArea className="h-[720px] [&>[data-radix-scroll-area-viewport]>div]:!block">
              <div className="divide-y divide-border">
                {(overview?.activity ?? []).map((item) => {
                  const meta = metaFor(item.agentSlug);
                  const iconSpec = ACTION_ICONS[item.action] ?? { icon: Mail, label: item.action, tone: 'text-slate-400' };
                  const Icon = iconSpec.icon;
                  return (
                    <div key={item.id} className="flex gap-3 px-4 py-3">
                      <span
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[10px] font-bold"
                        style={agentColorStyle(item.agentSlug)}
                      >
                        {item.agentSlug === 'system' ? <Icon className={`h-3.5 w-3.5 ${iconSpec.tone}`} /> : meta.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[11px] font-semibold text-muted-foreground">
                            {item.agentSlug === 'system' ? 'SYSTEM' : meta.name}
                            <span className={`ml-2 rounded px-1.5 py-px text-[9px] font-bold uppercase ${iconSpec.tone} bg-secondary`}>
                              {iconSpec.label}
                            </span>
                          </span>
                          <span className="shrink-0 text-[10px] text-muted-foreground/90">{relativeTime(item.createdAt)}</span>
                        </div>
                        <p className={`mt-0.5 text-xs leading-snug ${item.status === 'error' ? 'text-red-300' : 'text-foreground/85'}`}>
                          {item.summary}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {!overview && <div className="p-8 text-center text-xs text-muted-foreground">Loading activity…</div>}
                {overview && overview.activity.length === 0 && (
                  <div className="p-8 text-center text-xs text-muted-foreground">No operations recorded yet — run an agent cycle.</div>
                )}
              </div>
            </ScrollArea>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0a0a12] to-transparent" />
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, accent }: { label: string; value: string; sub: string; accent: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ background: accent }} />
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}

// ── Agent inbox view ─────────────────────────────────────────────────────────

function AgentInbox({
  mailbox,
  messages,
  loading,
  selected,
  selectedBody,
  onOpenMessage,
  onSyncOne,
  onRunRoutine,
  busy,
}: {
  mailbox: MailboxView | null;
  messages: MessageItem[];
  loading: boolean;
  selected: MessageItem | null;
  selectedBody: string | null;
  onOpenMessage: (m: MessageItem) => void;
  onSyncOne: () => void;
  onRunRoutine: () => void;
  busy: string;
}) {
  const [filter, setFilter] = useState<'all' | 'inbound' | 'outbound' | 'unread'>('all');
  if (!mailbox) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Select an agent mailbox…</div>;
  }
  const meta = metaFor(mailbox.slug);
  const filtered = messages.filter((m) =>
    filter === 'all' ? true : filter === 'unread' ? !m.seen : m.direction === filter,
  );
  const unreadCount = messages.filter((m) => !m.seen).length;

  return (
    <div className="space-y-4 px-4 lg:px-0">
      {/* Agent header */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border text-base font-bold" style={agentColorStyle(mailbox.slug)}>
            {meta.initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight">{meta.name}</h2>
              <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300">live inbox</Badge>
              <Badge variant="outline" className="text-muted-foreground">{meta.department}</Badge>
            </div>
            <div className="mt-0.5 font-mono text-xs text-primary">{mailbox.email}</div>
            <div className="mt-1 text-xs text-muted-foreground">{meta.title} · {mailbox.purpose}</div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span>Last sync: <span className="text-foreground/80">{relativeTime(mailbox.lastSyncAt)}</span></span>
              <span>Last autonomous routine: <span className="text-foreground/80">{relativeTime(mailbox.lastCycleAt)}</span></span>
              {mailbox.lastSyncError && <span className="text-red-400">sync error: {mailbox.lastSyncError.slice(0, 60)}</span>}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={onSyncOne} disabled={busy !== ''} className="gap-1.5">
                {busy === 'sync' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Sync inbox
              </Button>
              <Button size="sm" onClick={onRunRoutine} disabled={busy !== ''} className="gap-1.5">
                {busy === 'agent-cycle' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                Run agent routine
              </Button>
            </div>
            <div className="w-48">
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>own quota · independent</span>
                <span className="tabular-nums">{mailbox.sendsToday}/{mailbox.quota?.messagesPerDay ?? 100}/day</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full min-w-[5px] rounded-full ${mailbox.sendsToday > (mailbox.quota?.messagesPerDay ?? 100) * 0.8 ? 'bg-amber-500' : 'bg-primary'}`}
                  style={{ width: `${Math.min(100, (mailbox.sendsToday / (mailbox.quota?.messagesPerDay ?? 100)) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mail list + reading pane */}
      <div className="grid gap-4 lg:grid-cols-[minmax(340px,420px)_1fr]">
        <section className="relative rounded-2xl border border-border bg-card">
          <div className="flex items-center gap-1.5 border-b border-border px-3 py-2.5">
            {(['all', 'unread', 'inbound', 'outbound'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  filter === f ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-secondary'
                }`}
              >
                {f}
                {f === 'unread' && unreadCount > 0 ? ` ${unreadCount}` : ''}
              </button>
            ))}
            <span className="ml-auto pr-1 text-[10px] text-muted-foreground">{filtered.length} msg</span>
          </div>
          <ScrollArea className="h-[560px] [&>[data-radix-scroll-area-viewport]>div]:!block">
            {loading ? (
              <div className="flex items-center justify-center gap-2 p-10 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> loading inbox…
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center">
                <Inbox className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
                <p className="text-xs text-muted-foreground">No messages here yet.</p>
                <p className="mt-1 text-[11px] text-muted-foreground/60">Run the agent routine, or sync to pull live mail.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filtered.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onOpenMessage(m)}
                    className={`block w-full px-4 py-3 text-left transition-colors hover:bg-secondary/50 ${
                      selected?.emailId === m.emailId ? 'bg-secondary' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {m.direction === 'outbound' ? (
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      ) : (
                        <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      )}
                      <span className="truncate text-xs font-medium">
                        {m.direction === 'outbound'
                          ? `→ ${m.to[0]?.email ?? 'recipient'}`
                          : m.fromName || m.fromAddress}
                      </span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{clockTime(m.receivedAt)}</span>
                      {!m.seen && m.direction === 'inbound' && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
                    </div>
                    <div className={`mt-1 truncate text-[13px] ${m.seen ? 'text-foreground/75' : 'font-semibold text-foreground'}`}>
                      {m.subject}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-zinc-400">{m.preview}</div>
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0a0a12] to-transparent" />
        </section>

        {/* Reading pane */}
        <section className="rounded-2xl border border-border bg-card">
          {selected ? (
            <div className="flex h-full flex-col">
              <div className="border-b border-border px-6 py-4">
                <h3 className="text-base font-semibold leading-snug">{selected.subject}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground/80">
                    {selected.direction === 'outbound' ? `From ${meta.name}` : selected.fromName || selected.fromAddress}
                  </span>
                  {selected.direction === 'outbound' ? (
                    <span className="flex items-center gap-1"><ArrowUpRight className="h-3 w-3 text-sky-400" /> to {selected.to.map((t) => t.email).join(', ')}</span>
                  ) : (
                    <span className="flex items-center gap-1"><ArrowDownLeft className="h-3 w-3 text-emerald-400" /> to this agent</span>
                  )}
                  <span>{new Date(selected.receivedAt).toLocaleString()}</span>
                  <Badge variant="outline" className="ml-auto text-[9px] text-muted-foreground">{selected.direction}</Badge>
                </div>
              </div>
              <ScrollArea className="h-[500px] [&>[data-radix-scroll-area-viewport]>div]:!block">
                <div className="whitespace-pre-wrap px-6 py-5 text-[13px] leading-relaxed text-foreground/90">
                  {selectedBody ?? (
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> loading message…
                    </span>
                  )}
                </div>
              </ScrollArea>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-6 py-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Mail className="h-3 w-3" /> {mailbox.email}
                </span>
                <span className="font-mono">id: {selected.emailId.slice(0, 18)}…</span>
                <span className="ml-auto capitalize">{selected.direction} · stored on Atomic Mail</span>
              </div>
            </div>
          ) : (
            <div className="flex h-[560px] flex-col items-center justify-center gap-3 p-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border" style={agentColorStyle(mailbox.slug)}>
                <Mail className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium">{meta.name}&apos;s dedicated inbox</p>
              <p className="max-w-xs text-xs text-muted-foreground">
                Select a message to read it. This mailbox is a real, independent {mailbox.email.split('@')[1]} account —
                its rate limits and quotas belong to {meta.name} alone.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ── Compose dialog ───────────────────────────────────────────────────────────

function ComposeDialog({
  open,
  onOpenChange,
  mailboxes,
  onSent,
  showToast,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mailboxes: MailboxView[];
  onSent: () => void;
  showToast: (kind: 'ok' | 'err', text: string) => void;
}) {
  const [fromSlugRaw, setFromSlug] = useState<string>(mailboxes[0]?.slug ?? 'prometheus-ceo');
  // Derived: fall back to the first mailbox when the raw selection is stale.
  const fromSlug = mailboxes.some((m) => m.slug === fromSlugRaw)
    ? fromSlugRaw
    : (mailboxes[0]?.slug ?? 'prometheus-ceo');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);


  const send = async (): Promise<void> => {
    setSending(true);
    try {
      const res = await fetch('/api/email-ops/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromSlug, to, subject, text }),
      });
      const data = (await res.json()) as { ok?: boolean; emailId?: string; from?: string; error?: string };
      if (res.ok && data.ok) {
        showToast('ok', `Sent from ${data.from} — delivered via Atomic Mail (id ${String(data.emailId).slice(0, 10)}…)`);
        setTo(''); setSubject(''); setText('');
        onOpenChange(false);
        onSent();
      } else {
        showToast('err', data.error ?? 'Send failed');
      }
    } catch {
      showToast('err', 'Send request failed');
    } finally {
      setSending(false);
    }
  };

  const agentOptions = AGENT_META.map((meta) => {
    const mb = mailboxes.find((m) => m.slug === meta.slug);
    return { slug: meta.slug, label: `${meta.name} — ${mb?.email ?? meta.slug + '@atomicmail.ai'}` };
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dark email-ops-dark border-[#242438] bg-[#0a0a12] text-zinc-100 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Compose from an agent inbox</DialogTitle>
          <DialogDescription>
            Sends a real, signed email from that agent&apos;s dedicated Atomic Mail account.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="compose-from">From (agent mailbox)</Label>
            <Select value={fromSlug} onValueChange={setFromSlug}>
              <SelectTrigger id="compose-from" className="w-full">
                <SelectValue placeholder="Choose agent" />
              </SelectTrigger>
              <SelectContent className="dark email-ops-dark max-h-72 border-[#242438] bg-[#0a0a12] text-zinc-100">
                {agentOptions.map((a) => (
                  <SelectItem key={a.slug} value={a.slug}>{a.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compose-to">To</Label>
            <Input id="compose-to" placeholder="recipient@example.com" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compose-subject">Subject</Label>
            <Input id="compose-subject" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compose-body">Message</Label>
            <Textarea id="compose-body" rows={6} placeholder="Write the message…" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
          <Button onClick={() => void send()} disabled={sending || !to || !subject || !text} className="gap-1.5">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send via Atomic Mail
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
