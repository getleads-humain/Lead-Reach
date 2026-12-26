'use client';

/**
 * Comms Ops Console — the founder-only agentic comms workspace.
 * ==================================================================
 * One screen to operate the workforce's AgenticMail superpowers:
 *   - capability status (server health, provisioned accounts, SMS/phone
 *     providers, call-skill library)
 *   - per-agent account provisioning (independent rate limits, one
 *     AgenticMail account per workforce agent)
 *   - real SMS sending + the synced two-way SMS feed
 *   - agent-driven outbound voice calls with call-skill playbooks
 *   - the live mission feed with transcripts
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownLeft, ArrowUpRight, BadgeCheck, BookOpen, Loader2, MessageSquare,
  Phone, PhoneOutgoing, PlusCircle, RefreshCw, Send, ShieldCheck, Signal, X,
} from 'lucide-react';

import { AGENT_COMMS } from '@/lib/agenticmail/agents';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';

// ── API shapes (mirror src/lib/agenticmail/*) ───────────────────────────────

interface CommsStatus {
  configured: boolean;
  reachable: boolean;
  health: { status: string; services: Record<string, string>; timestamp: string } | null;
  error: string | null;
  defaultAgentSlug: string;
  accountsOnServer: number | null;
  provisionedAgents: string[];
  totalAgents: number;
  smsConfigured: boolean | null;
  phone: { configured: boolean; provider: string | null; phoneNumber: string | null; realtimeReady: boolean } | null;
  callSkills: number;
}

interface SmsRow {
  id: string;
  agentSlug: string;
  direction: string;
  toNumber: string;
  fromNumber: string;
  body: string;
  status: string;
  createdAt: string;
}

interface MissionRow {
  id: string;
  agentSlug: string;
  missionId: string;
  toNumber: string;
  task: string;
  status: string;
  skillId: string | null;
  transcript: string | null;
  lastError: string | null;
  startedAt: string;
  endedAt: string | null;
}

interface SkillSummary {
  id: string;
  name: string;
  category: string;
  tags: string[];
  description: string;
  durationMinutes: number | null;
  recommended: boolean;
  disclaimer: string | null;
}

interface SkillDetail extends SkillSummary {
  whenToUse: string | null;
  preconditions: string[];
  principles: string[];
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

const MISSION_TONES: Record<string, string> = {
  draft: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  approved: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  dialing: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  connected: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  conversing: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  needs_operator: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  completed: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  failed: 'bg-red-500/15 text-red-300 border-red-500/30',
  cancelled: 'bg-red-500/15 text-red-300 border-red-500/30',
};

const AGENT_OPTIONS = AGENT_COMMS.map((spec) => ({ value: spec.slug, label: spec.slug }));

// ── Component ────────────────────────────────────────────────────────────────

export default function CommsConsole({ session }: { session: { username: string; displayName: string } }) {
  const router = useRouter();
  const [status, setStatus] = useState<CommsStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [smsAgent, setSmsAgent] = useState('sales-engine');
  const [smsTo, setSmsTo] = useState('');
  const [smsBody, setSmsBody] = useState('');
  const [smsFeed, setSmsFeed] = useState<SmsRow[]>([]);
  const [smsFilter, setSmsFilter] = useState('all');
  const [busy, setBusy] = useState<'' | 'sms' | 'call' | 'provision'>('');

  const [callAgent, setCallAgent] = useState('sales-engine');
  const [callTo, setCallTo] = useState('');
  const [callTask, setCallTask] = useState('');
  const [callSkill, setCallSkill] = useState('none');
  const [missions, setMissions] = useState<MissionRow[]>([]);
  const [missionFilter, setMissionFilter] = useState('all');
  const [missionDetail, setMissionDetail] = useState<MissionRow | null>(null);

  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [skillDetail, setSkillDetail] = useState<SkillDetail | null>(null);

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/agenticmail/status', { cache: 'no-store' });
      if (res.ok) setStatus((await res.json()) as CommsStatus);
      else if (res.status === 401) router.push('/email-ops/login');
    } catch {
      /* keep last known status */
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const loadSms = useCallback(async (slug: string) => {
    try {
      const query = slug && slug !== 'all' ? `?slug=${encodeURIComponent(slug)}` : '';
      const res = await fetch(`/api/agenticmail/sms/messages${query}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { messages: SmsRow[] };
        setSmsFeed(data.messages);
      }
    } catch {
      /* feed stays as-is */
    }
  }, []);

  const loadMissions = useCallback(async (slug: string) => {
    try {
      const query = slug && slug !== 'all' ? `?slug=${encodeURIComponent(slug)}` : '';
      const res = await fetch(`/api/agenticmail/voice/calls${query}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { missions: MissionRow[] };
        setMissions(data.missions);
      }
    } catch {
      /* feed stays as-is */
    }
  }, []);

  const loadSkills = useCallback(async () => {
    try {
      const res = await fetch('/api/agenticmail/skills', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { skills: SkillSummary[] };
        setSkills(data.skills);
      }
    } catch {
      /* skills stay as-is */
    }
  }, []);

  useEffect(() => {
    // Deferred to a timer callback so no state is set synchronously in the
    // effect body (react-hooks/set-state-in-effect).
    const timer = setTimeout(() => {
      void loadStatus();
      void loadSms('all');
      void loadMissions('all');
      void loadSkills();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadStatus, loadSms, loadMissions, loadSkills]);

  const sendSms = useCallback(async () => {
    setBusy('sms');
    try {
      const res = await fetch('/api/agenticmail/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentSlug: smsAgent, to: smsTo.trim(), body: smsBody }),
      });
      const data = (await res.json()) as { error?: string; sms?: { status: string } };
      if (!res.ok) {
        showToast('err', data.error ?? 'SMS failed to send.');
        return;
      }
      showToast('ok', `SMS sent from ${smsAgent} (status: ${data.sms?.status ?? 'sent'}).`);
      setSmsBody('');
      await loadSms(smsFilter);
    } catch {
      showToast('err', 'Network error sending SMS.');
    } finally {
      setBusy('');
    }
  }, [smsAgent, smsTo, smsBody, smsFilter, loadSms, showToast]);

  const startCall = useCallback(async () => {
    setBusy('call');
    try {
      const res = await fetch('/api/agenticmail/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentSlug: callAgent,
          to: callTo.trim(),
          task: callTask,
          skillId: callSkill === 'none' ? '' : callSkill,
        }),
      });
      const data = (await res.json()) as { error?: string; mission?: { missionId: string; status: string } };
      if (!res.ok) {
        showToast('err', data.error ?? 'Call failed to start.');
        return;
      }
      showToast('ok', `Voice mission ${data.mission?.missionId} started (${data.mission?.status}).`);
      setCallTask('');
      await loadMissions(missionFilter);
    } catch {
      showToast('err', 'Network error starting the call.');
    } finally {
      setBusy('');
    }
  }, [callAgent, callTo, callTask, callSkill, missionFilter, loadMissions, showToast]);

  const provisionMissing = useCallback(async () => {
    if (!status) return;
    const missing = AGENT_COMMS.filter(
      (spec) => !status.provisionedAgents.includes(spec.slug),
    );
    if (missing.length === 0) {
      showToast('ok', 'All 15 agents already provisioned.');
      return;
    }
    setBusy('provision');
    let ok = 0;
    let lastError = '';
    for (const spec of missing) {
      try {
        const res = await fetch('/api/agenticmail/provision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: spec.slug }),
        });
        if (res.ok) ok += 1;
        else {
          const data = (await res.json()) as { error?: string };
          lastError = data.error ?? `provisioning ${spec.slug} failed`;
          break;
        }
      } catch {
        lastError = 'network error';
        break;
      }
    }
    await loadStatus();
    if (lastError) showToast('err', `Provisioned ${ok}/${missing.length}. Stopped: ${lastError.slice(0, 160)}`);
    else showToast('ok', `Provisioned ${ok} agent account${ok === 1 ? '' : 's'}.`);
    setBusy('');
  }, [status, loadStatus, showToast]);

  const openSkill = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/agenticmail/skills?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { skill: SkillDetail };
        setSkillDetail(data.skill);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const openMission = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/agenticmail/voice/mission?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { mission: MissionRow };
        setMissionDetail(data.mission);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const provisionedCount = status?.provisionedAgents.length ?? 0;
  const recommendedSkills = skills.filter((skill) => skill.recommended);
  const otherSkills = skills.filter((skill) => !skill.recommended);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2">
              <Phone className="h-5 w-5 text-emerald-400" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Agent Comms — SMS &amp; Voice</h1>
            <Badge variant="outline" className="border-violet-400/30 bg-violet-500/10 text-violet-300">
              <ShieldCheck className="mr-1 h-3 w-3" /> Founder
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            AgenticMail superpowers for the 15-agent workforce — real SMS, agent-driven outbound voice calls, and the call-skill library.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/email-ops">
            <Button variant="outline" size="sm" className="border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800">
              <MessageSquare className="mr-1.5 h-4 w-4" /> Email Ops
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            className="border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800"
            onClick={() => {
              void loadStatus();
              void loadSms(smsFilter);
              void loadMissions(missionFilter);
              void loadSkills();
            }}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
          <span className="hidden text-xs text-slate-500 sm:inline">
            signed in as <span className="text-slate-300">{session.displayName}</span>
          </span>
        </div>
      </header>

      {/* Status strip */}
      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
            <Signal className="h-3.5 w-3.5" /> Server
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            {loadingStatus ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
            ) : status?.reachable ? (
              <>
                <BadgeCheck className="h-4 w-4 text-emerald-400" />
                <span className="text-sm text-emerald-300">{status.health?.status ?? 'ok'}</span>
              </>
            ) : (
              <span className="text-sm text-amber-300">{status?.configured ? 'unreachable' : 'not configured'}</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Agent accounts</div>
          <div className="mt-1.5 text-sm text-slate-200">
            {provisionedCount}/{status?.totalAgents ?? 15} provisioned
            {status?.accountsOnServer != null && <span className="ml-1 text-slate-500">· {status.accountsOnServer} on server</span>}
          </div>
          <div className="mt-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-6 border-emerald-500/30 bg-emerald-500/10 px-2 text-[11px] text-emerald-300 hover:bg-emerald-500/20"
              disabled={busy === 'provision' || !status?.configured || provisionedCount >= (status?.totalAgents ?? 15)}
              onClick={() => void provisionMissing()}
            >
              {busy === 'provision' ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <PlusCircle className="mr-1 h-3 w-3" />}
              Provision missing
            </Button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">SMS</div>
          <div className="mt-1.5 text-sm">
            {status?.smsConfigured == null ? (
              <span className="text-slate-400">unknown</span>
            ) : status.smsConfigured ? (
              <span className="text-emerald-300">configured</span>
            ) : (
              <span className="text-amber-300">no provider yet</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Phone</div>
          <div className="mt-1.5 text-sm">
            {status?.phone?.configured ? (
              <span className="text-emerald-300">
                {status.phone.provider}
                {status.phone.realtimeReady && <span className="ml-1 text-violet-300">· realtime</span>}
              </span>
            ) : (
              <span className="text-amber-300">no transport yet</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Call-skill library</div>
          <div className="mt-1.5 text-sm text-slate-200">{status?.callSkills ?? 0} playbooks</div>
        </div>
      </section>
      {status?.error && (
        <p className="mt-2 truncate text-xs text-amber-400/80" title={status.error}>
          {status.error}
        </p>
      )}

      {/* SMS + Voice panels */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* SMS */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/40">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="h-4 w-4 text-sky-400" /> SMS
            </h2>
            <Select value={smsFilter} onValueChange={(value) => { setSmsFilter(value); void loadSms(value); }}>
              <SelectTrigger className="h-7 w-44 border-slate-700 bg-slate-900 text-xs">
                <SelectValue placeholder="Filter agent" />
              </SelectTrigger>
              <SelectContent className="border-slate-700 bg-slate-900 text-slate-200">
                <SelectItem value="all">All agents</SelectItem>
                {AGENT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs text-slate-400">From agent</Label>
                <Select value={smsAgent} onValueChange={setSmsAgent}>
                  <SelectTrigger className="h-9 border-slate-700 bg-slate-900 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-slate-700 bg-slate-900 text-slate-200">
                    {AGENT_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-slate-400">To (E.164)</Label>
                <Input
                  value={smsTo}
                  onChange={(event) => setSmsTo(event.target.value)}
                  placeholder="+12125551234"
                  className="h-9 border-slate-700 bg-slate-900 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-400">Message</Label>
              <Textarea
                value={smsBody}
                onChange={(event) => setSmsBody(event.target.value)}
                placeholder="Hi — quick follow-up on the proposal…"
                rows={3}
                className="border-slate-700 bg-slate-900 text-sm"
              />
              <div className="text-right text-[11px] text-slate-500">{smsBody.length}/1600</div>
            </div>
            <Button
              className="w-full bg-sky-600 hover:bg-sky-500"
              disabled={busy === 'sms' || !smsTo.trim() || !smsBody.trim()}
              onClick={() => void sendSms()}
            >
              {busy === 'sms' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send SMS
            </Button>
          </div>
          <Separator className="bg-slate-800" />
          <ScrollArea className="h-64">
            <ul className="divide-y divide-slate-800/70">
              {smsFeed.length === 0 && (
                <li className="px-4 py-8 text-center text-xs text-slate-500">
                  No SMS yet — the feed fills as agents send and receive.
                </li>
              )}
              {smsFeed.map((row) => (
                <li key={row.id} className="flex items-start gap-3 px-4 py-3">
                  <span className={`mt-0.5 rounded-md border p-1 ${row.direction === 'inbound' ? 'border-violet-500/30 bg-violet-500/10' : 'border-sky-500/30 bg-sky-500/10'}`}>
                    {row.direction === 'inbound' ? <ArrowDownLeft className="h-3 w-3 text-violet-300" /> : <ArrowUpRight className="h-3 w-3 text-sky-300" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-slate-300">{row.agentSlug}</span>
                      <span className="shrink-0 text-[11px] text-slate-500">{relativeTime(row.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{row.body}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{row.direction === 'inbound' ? `from ${row.fromNumber}` : `to ${row.toNumber}`}</span>
                      <span>·</span>
                      <span className={row.status === 'failed' ? 'text-red-400' : 'text-slate-500'}>{row.status}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </section>

        {/* Voice */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/40">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <PhoneOutgoing className="h-4 w-4 text-emerald-400" /> Voice calls
            </h2>
            <Select value={missionFilter} onValueChange={(value) => { setMissionFilter(value); void loadMissions(value); }}>
              <SelectTrigger className="h-7 w-44 border-slate-700 bg-slate-900 text-xs">
                <SelectValue placeholder="Filter agent" />
              </SelectTrigger>
              <SelectContent className="border-slate-700 bg-slate-900 text-slate-200">
                <SelectItem value="all">All agents</SelectItem>
                {AGENT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs text-slate-400">Calling agent</Label>
                <Select value={callAgent} onValueChange={setCallAgent}>
                  <SelectTrigger className="h-9 border-slate-700 bg-slate-900 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-slate-700 bg-slate-900 text-slate-200">
                    {AGENT_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-slate-400">To (E.164)</Label>
                <Input
                  value={callTo}
                  onChange={(event) => setCallTo(event.target.value)}
                  placeholder="+14155550123"
                  className="h-9 border-slate-700 bg-slate-900 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-400">Mission brief (what the agent does on the call)</Label>
              <Textarea
                value={callTask}
                onChange={(event) => setCallTask(event.target.value)}
                placeholder="Call to confirm the 15-minute discovery slot; qualify budget + timeline; book follow-up."
                rows={3}
                className="border-slate-700 bg-slate-900 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-400">Call-skill playbook (optional)</Label>
              <Select value={callSkill} onValueChange={setCallSkill}>
                <SelectTrigger className="h-9 border-slate-700 bg-slate-900 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64 border-slate-700 bg-slate-900 text-slate-200">
                  <SelectItem value="none">No playbook</SelectItem>
                  {recommendedSkills.map((skill) => (
                    <SelectItem key={skill.id} value={skill.id}>{skill.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-500"
              disabled={busy === 'call' || !callTo.trim() || callTask.trim().length < 10}
              onClick={() => void startCall()}
            >
              {busy === 'call' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Phone className="mr-2 h-4 w-4" />}
              Start voice call
            </Button>
          </div>
          <Separator className="bg-slate-800" />
          <ScrollArea className="h-64">
            <ul className="divide-y divide-slate-800/70">
              {missions.length === 0 && (
                <li className="px-4 py-8 text-center text-xs text-slate-500">
                  No call missions yet — agents dial, you watch the feed.
                </li>
              )}
              {missions.map((mission) => (
                <li key={mission.id}>
                  <button
                    type="button"
                    onClick={() => void openMission(mission.id)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-800/40"
                  >
                    <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${MISSION_TONES[mission.status] ?? MISSION_TONES.draft}`}>
                      {mission.status.replace('_', ' ')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-slate-300">{mission.agentSlug} → {mission.toNumber}</span>
                        <span className="shrink-0 text-[11px] text-slate-500">{relativeTime(mission.startedAt)}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">{mission.task}</p>
                      {mission.skillId && <span className="mt-1 inline-block text-[11px] text-violet-400/90">skill: {mission.skillId}</span>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </section>
      </div>

      {/* Call-skill library */}
      <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900/40">
        <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
          <BookOpen className="h-4 w-4 text-violet-400" />
          <h2 className="text-sm font-semibold">Call-skill library</h2>
          <span className="text-xs text-slate-500">
            {skills.length} playbooks vendored from AgenticMail — click one for the full script
          </span>
        </div>
        <div className="flex flex-wrap gap-2 p-4">
          {recommendedSkills.map((skill) => (
            <button
              key={skill.id}
              type="button"
              onClick={() => void openSkill(skill.id)}
              className="group rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-200 transition-colors hover:bg-violet-500/20"
              title={skill.description}
            >
              <span className="font-medium">{skill.id}</span>
              {skill.durationMinutes != null && <span className="ml-1.5 text-violet-400/70">~{skill.durationMinutes}m</span>}
            </button>
          ))}
          {otherSkills.length > 0 && (
            <details className="w-full">
              <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-400">
                + {otherSkills.length} more playbooks (customer service, emergencies, legal, healthcare…)
              </summary>
              <div className="mt-2 flex flex-wrap gap-2">
                {otherSkills.map((skill) => (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => void openSkill(skill.id)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:bg-slate-800"
                    title={skill.description}
                  >
                    {skill.id}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      </section>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border px-4 py-2.5 text-sm shadow-xl ${
            toast.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
              : 'border-red-500/40 bg-red-950/90 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.kind === 'ok' ? <BadgeCheck className="h-4 w-4" /> : <X className="h-4 w-4" />}
            {toast.text}
          </div>
        </div>
      )}

      {/* Mission detail dialog */}
      <Dialog open={missionDetail !== null} onOpenChange={(open) => !open && setMissionDetail(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto border-slate-800 bg-slate-950 text-slate-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <PhoneOutgoing className="h-4 w-4 text-emerald-400" />
              Mission {missionDetail?.missionId.slice(0, 8)}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              {missionDetail?.agentSlug} → {missionDetail?.toNumber} · started {relativeTime(missionDetail?.startedAt ?? null)}
              {missionDetail?.endedAt ? ` · ended ${relativeTime(missionDetail.endedAt)}` : ''}
            </DialogDescription>
          </DialogHeader>
          {missionDetail && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${MISSION_TONES[missionDetail.status] ?? MISSION_TONES.draft}`}>
                  {missionDetail.status.replace('_', ' ')}
                </span>
                {missionDetail.skillId && (
                  <span className="text-xs text-violet-300">skill: {missionDetail.skillId}</span>
                )}
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mission brief</div>
                <p className="mt-1 whitespace-pre-wrap text-slate-300">{missionDetail.task}</p>
              </div>
              {missionDetail.lastError && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Last error</div>
                  <p className="mt-1 text-red-300">{missionDetail.lastError}</p>
                </div>
              )}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Transcript</div>
                {missionDetail.transcript ? (
                  <ScrollArea className="mt-1 max-h-56 rounded-md border border-slate-800 bg-slate-900/60 p-3">
                    <pre className="whitespace-pre-wrap break-words text-xs text-slate-300">
                      {(() => {
                        try {
                          return JSON.stringify(JSON.parse(missionDetail.transcript), null, 2);
                        } catch {
                          return missionDetail.transcript;
                        }
                      })()}
                    </pre>
                  </ScrollArea>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">No transcript yet — it fills in as the call progresses.</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Skill detail dialog */}
      <Dialog open={skillDetail !== null} onOpenChange={(open) => !open && setSkillDetail(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto border-slate-800 bg-slate-950 text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base">{skillDetail?.name}</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              {skillDetail?.id} · {skillDetail?.category}
              {skillDetail?.durationMinutes != null && ` · ~${skillDetail.durationMinutes} min`}
            </DialogDescription>
          </DialogHeader>
          {skillDetail && (
            <div className="space-y-3 text-sm">
              <p className="text-slate-300">{skillDetail.description}</p>
              {skillDetail.whenToUse && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">When to use</div>
                  <p className="mt-1 text-slate-300">{skillDetail.whenToUse}</p>
                </div>
              )}
              {skillDetail.preconditions.length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Preconditions</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-300">
                    {skillDetail.preconditions.map((item) => (
                      <li key={item} className="text-xs">{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {skillDetail.principles.length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Principles</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-300">
                    {skillDetail.principles.map((item) => (
                      <li key={item} className="text-xs">{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {skillDetail.disclaimer && (
                <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
                  {skillDetail.disclaimer}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
