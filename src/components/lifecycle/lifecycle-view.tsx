'use client';

/**
 * Lifecycle OS — the Revenue & Customer Lifecycle section (doc §4/§13).
 * ==================================================================
 *
 * The post-close half of the platform: portfolio, accounts (customer
 * graph), explainable health, the approval inbox (autonomy matrix),
 * the consent & suppression center, the 13 lifecycle agents, and the
 * metrics suite with denominators. Everything renders real data from
 * /api/lifecycle/* — no demo constants.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { safeFetchJSON } from '@/lib/utils';
import { Account360 } from './account-360';
import { AgentsPanel } from './agents-panel';
import {
  Activity, ArrowLeftRight, BarChart3, Building2, CalendarClock, CheckCircle2, HeartPulse,
  Loader2, Mail, Plus, RefreshCw, ShieldCheck, Target, TrendingUp, Users, XCircle,
} from 'lucide-react';

// ── Shared shapes ────────────────────────────────────────────────────────

interface OverviewData {
  totals: { accounts: number; customers: number; mrr: number; pendingApprovals: number; renewalsSoon: number; lifecycleEvents: number };
  byState: Record<string, number>;
  healthMix: Record<string, number>;
  accounts: Array<{ id: string; name: string; domain: string | null; state: string; mrr: number; renewalDate: string | null; health: { overall: number; state: string; recommendedAction: string | null } | null; leads: number; people: number }>;
  nextBestActions: Array<{ priority: number; account: string; accountId: string; action: string; evidence: string; agent: string; playbook: string | null }>;
  playbooks: Array<{ id: string; name: string; agent: string; phase: string; description: string; steps: number }>;
}

interface AccountRow {
  id: string; name: string; domain: string | null; industry: string | null; country: string | null;
  state: string; mrr: number; renewalDate: string | null;
  health: { overall: number; state: string; computedAt: string } | null;
  counts: { leads: number; people: number; opportunities: number; supportCases: number; productEvents: number };
}

interface HealthData {
  distribution: Record<string, number>;
  accounts: Array<{ accountId: string; account: string; state: string; health: { overall: number; healthState: string; recommendedAction: string | null; recommendedPlaybook: string | null } | null; openSupportCases: number; daysToRenewal: number | null }>;
  recentTransitions: Array<{ accountId: string | null; summary: string; createdAt: string; change: unknown }>;
}

interface ApprovalRow {
  id: string; actionType: string; requestedBy: string | null; status: string; riskLevel: string;
  policyRule: string | null; createdAt: string; decidedBy: string | null; decisionReason: string | null;
  payload: unknown;
}

interface ConsentData {
  consents: Array<{ id: string; subjectEmail: string | null; subjectPhone: string | null; purpose: string; channel: string; legalBasis: string; status: string; source: string; jurisdiction: string | null; evidence: string | null; createdAt: string; account: { name: string } | null }>;
  suppressions: Array<{ id: string; identifier: string; idType: string; reason: string; scope: string; createdAt: string; active: boolean }>;
  counts: Record<string, number>;
}

interface MetricsData {
  metrics: Array<{ key: string; label: string; group: 'acquisition' | 'customer' | 'guardrail'; value: number | null; display: string; denominator?: string; window?: string; note?: string }>;
  computedAt: string;
}

const STATE_FILTERS = ['all', 'prospect', 'onboarding', 'activating', 'adopting', 'value_delivered', 'renewing', 'expanded', 'churned', 'opted_out', 'won_back'];

function healthBadge(state: string | undefined | null): { label: string; className: string } {
  switch (state) {
    case 'healthy': return { label: 'healthy', className: 'bg-emerald-500/15 text-emerald-600' };
    case 'monitor': return { label: 'monitor', className: 'bg-sky-500/15 text-sky-600' };
    case 'at_risk': case 'recovering': return { label: state, className: 'bg-amber-500/15 text-amber-600' };
    case 'critical': return { label: 'critical', className: 'bg-red-500/15 text-red-600' };
    case 'renewing': return { label: 'renewing', className: 'bg-sky-500/15 text-sky-600' };
    case 'expanded': return { label: 'expanded', className: 'bg-violet-500/15 text-violet-600' };
    case 'churned': case 'opted_out': return { label: state, className: 'bg-zinc-500/15 text-zinc-500' };
    default: return { label: 'no snapshot', className: 'bg-zinc-400/15 text-zinc-500' };
  }
}

// ── Main view ────────────────────────────────────────────────────────────

export function LifecycleView() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><ArrowLeftRight className="h-6 w-6 text-primary" /> Lifecycle OS</h1>
        <p className="text-muted-foreground text-sm">
          The revenue &amp; customer lifecycle: account graph, explainable health, approvals, consent, agents and metrics — from first touch to renewal and win-back.
        </p>
      </div>
      <Tabs defaultValue="portfolio">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="portfolio">Portfolio</TabsTrigger>
          <TabsTrigger value="accounts">Accounts</TabsTrigger>
          <TabsTrigger value="health">Health</TabsTrigger>
          <TabsTrigger value="approvals">Approvals</TabsTrigger>
          <TabsTrigger value="consent">Consent</TabsTrigger>
          <TabsTrigger value="agents">Agents</TabsTrigger>
          <TabsTrigger value="metrics">Metrics</TabsTrigger>
        </TabsList>
        <TabsContent value="portfolio" className="mt-4"><PortfolioTab /></TabsContent>
        <TabsContent value="accounts" className="mt-4"><AccountsTab /></TabsContent>
        <TabsContent value="health" className="mt-4"><HealthTab /></TabsContent>
        <TabsContent value="approvals" className="mt-4"><ApprovalsTab /></TabsContent>
        <TabsContent value="consent" className="mt-4"><ConsentTab /></TabsContent>
        <TabsContent value="agents" className="mt-4"><AgentsPanel /></TabsContent>
        <TabsContent value="metrics" className="mt-4"><MetricsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

// ── Portfolio ────────────────────────────────────────────────────────────

function PortfolioTab() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await safeFetchJSON<OverviewData>('/api/lifecycle/overview');
        if (!cancelled) setData(result);
      } catch {
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorText />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <KpiCard label="Accounts" value={data.totals.accounts} icon={<Building2 className="h-4 w-4" />} />
        <KpiCard label="Customers" value={data.totals.customers} icon={<Users className="h-4 w-4" />} />
        <KpiCard label="MRR" value={`$${data.totals.mrr.toLocaleString()}`} icon={<TrendingUp className="h-4 w-4" />} />
        <KpiCard label="Renewals ≤90d" value={data.totals.renewalsSoon} icon={<CalendarClock className="h-4 w-4" />} warn={data.totals.renewalsSoon > 0} />
        <KpiCard label="Pending approvals" value={data.totals.pendingApprovals} icon={<ShieldCheck className="h-4 w-4" />} warn={data.totals.pendingApprovals > 0} />
        <KpiCard label="Lifecycle events" value={data.totals.lifecycleEvents} icon={<Activity className="h-4 w-4" />} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Target className="h-4 w-4 text-primary" /> Next Best Actions</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.nextBestActions.length === 0 && <p className="text-sm text-muted-foreground">Nothing urgent. Accounts appear here as health, renewals and onboarding signals demand action.</p>}
            {data.nextBestActions.map((a, i) => (
              <div key={i} className="text-sm border-l-2 pl-3 py-1">
                <div className="font-medium">{a.action}</div>
                <div className="text-xs text-muted-foreground">{a.account} — {a.evidence}</div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Playbook Registry</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.playbooks.map((p) => (
              <div key={p.id} className="text-sm flex items-start justify-between gap-2">
                <div>
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground"> · {p.phase} · agent {p.agent} · {p.steps} steps</span>
                  <p className="text-xs text-muted-foreground">{p.description}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Accounts by lifecycle phase</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {Object.entries(data.byState).length === 0 && <p className="text-sm text-muted-foreground">No accounts yet — convert a won lead via Relay (Agents tab) and the customer graph populates here.</p>}
          {Object.entries(data.byState).map(([state, count]) => (
            <Badge key={state} variant="outline" className="text-sm px-3 py-1">{state}: {count}</Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Accounts ─────────────────────────────────────────────────────────────

function AccountsTab() {
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newIndustry, setNewIndustry] = useState('');
  const [relayBusy, setRelayBusy] = useState(false);
  const [relayMessage, setRelayMessage] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [effectiveSearch, setEffectiveSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (stateFilter !== 'all') params.set('state', stateFilter);
      if (effectiveSearch) params.set('q', effectiveSearch);
      const result = await safeFetchJSON<AccountRow[]>(`/api/lifecycle/accounts?${params.toString()}`);
      setRows(result);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [stateFilter, effectiveSearch]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const onSearchChange = (value: string) => {
    setSearch(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setEffectiveSearch(value.trim().toLowerCase()), 300);
  };

  const createAccount = async () => {
    setCreateError(null);
    try {
      await safeFetchJSON('/api/lifecycle/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, website: newWebsite || undefined, industry: newIndustry || undefined }),
      });
      setCreateOpen(false);
      setNewName(''); setNewWebsite(''); setNewIndustry('');
      await load();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : 'Failed to create account');
    }
  };

  const runRelayBackfill = async () => {
    setRelayBusy(true);
    setRelayMessage(null);
    try {
      const result = await safeFetchJSON<{ summary: string }>('/api/lifecycle/agents/relay/act', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'backfill' }),
      });
      setRelayMessage(result.summary);
      await load();
    } catch (e) {
      setRelayMessage(`Backfill failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setRelayBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="Search accounts…" value={search} onChange={(e) => onSearchChange(e.target.value)} className="w-64" />
        <Select value={stateFilter} onValueChange={setStateFilter}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATE_FILTERS.map((s) => <SelectItem key={s} value={s}>{s === 'all' ? 'All phases' : s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-1" /> New account</Button>
        <Button variant="outline" disabled={relayBusy} onClick={runRelayBackfill}>
          {relayBusy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ArrowLeftRight className="h-4 w-4 mr-1" />} Relay: backfill won leads
        </Button>
        <Button variant="ghost" size="icon" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button>
      </div>

      {relayMessage && <div className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{relayMessage}</div>}

      {loading ? <LoadingSpinner /> : rows.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
          No accounts match. Won a deal? Move a lead to <b>closed_won</b> in the Leads section (Relay converts it automatically), or run the Relay backfill above.
        </CardContent></Card>
      ) : (
        <div className="rounded-md border overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Account</th>
                <th className="px-3 py-2 font-medium">Phase</th>
                <th className="px-3 py-2 font-medium">Health</th>
                <th className="px-3 py-2 font-medium">MRR</th>
                <th className="px-3 py-2 font-medium">Renewal</th>
                <th className="px-3 py-2 font-medium">People</th>
                <th className="px-3 py-2 font-medium">Leads</th>
                <th className="px-3 py-2 font-medium">Support</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const hb = healthBadge(row.health?.state);
                const daysToRenewal = row.renewalDate ? Math.round((new Date(row.renewalDate).getTime() - Date.now()) / 86400000) : null;
                return (
                  <tr key={row.id} className="border-t cursor-pointer hover:bg-muted/40" onClick={() => setSelectedId(row.id)}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground">{row.domain ?? row.industry ?? ''}</div>
                    </td>
                    <td className="px-3 py-2"><Badge variant="outline">{row.state}</Badge></td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs ${hb.className}`}>
                        {row.health ? `${row.health.overall} · ${hb.label}` : hb.label}
                      </span>
                    </td>
                    <td className="px-3 py-2">${row.mrr.toLocaleString()}</td>
                    <td className="px-3 py-2">{daysToRenewal != null ? <span className={daysToRenewal <= 90 ? 'text-amber-600 font-medium' : ''}>{daysToRenewal}d</span> : '—'}</td>
                    <td className="px-3 py-2">{row.counts.people}</td>
                    <td className="px-3 py-2">{row.counts.leads}</td>
                    <td className="px-3 py-2">{row.counts.supportCases}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Account360 accountId={selectedId ?? ''} open={selectedId !== null} onClose={() => setSelectedId(null)} />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New account</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label htmlFor="acc-name">Name</Label><Input id="acc-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Acme Logistics" /></div>
            <div><Label htmlFor="acc-website">Website (dedup key)</Label><Input id="acc-website" value={newWebsite} onChange={(e) => setNewWebsite(e.target.value)} placeholder="acme.com" /></div>
            <div><Label htmlFor="acc-industry">Industry</Label><Input id="acc-industry" value={newIndustry} onChange={(e) => setNewIndustry(e.target.value)} placeholder="Logistics" /></div>
            {createError && <p className="text-sm text-destructive">{createError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={!newName.trim()} onClick={createAccount}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Health ───────────────────────────────────────────────────────────────

function HealthTab() {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [sweepMessage, setSweepMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await safeFetchJSON<HealthData>('/api/lifecycle/health');
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const runSweep = async () => {
    setSweeping(true);
    setSweepMessage(null);
    try {
      const result = await safeFetchJSON<{ swept: number }>('/api/lifecycle/health', { method: 'POST' });
      setSweepMessage(`Pulse swept ${result.swept} account(s).`);
      await load();
    } catch (e) {
      setSweepMessage(`Sweep failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setSweeping(false);
    }
  };

  if (loading && !data) return <LoadingSpinner />;
  if (!data) return <ErrorText />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button onClick={runSweep} disabled={sweeping}>
          {sweeping ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <HeartPulse className="h-4 w-4 mr-1" />} Run Pulse sweep
        </Button>
        {sweepMessage && <span className="text-sm text-muted-foreground">{sweepMessage}</span>}
      </div>

      <div className="flex flex-wrap gap-2">
        {Object.entries(data.distribution).length === 0 && <p className="text-sm text-muted-foreground">No health snapshots yet — run a sweep.</p>}
        {Object.entries(data.distribution).map(([state, count]) => (
          <Badge key={state} variant="outline" className="text-sm px-3 py-1">{state}: {count}</Badge>
        ))}
      </div>

      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Account</th>
              <th className="px-3 py-2 font-medium">Phase</th>
              <th className="px-3 py-2 font-medium">Health</th>
              <th className="px-3 py-2 font-medium w-40">Score</th>
              <th className="px-3 py-2 font-medium">Recommended action</th>
              <th className="px-3 py-2 font-medium">Renewal</th>
              <th className="px-3 py-2 font-medium">Open cases</th>
            </tr>
          </thead>
          <tbody>
            {data.accounts.map((a) => {
              const hb = healthBadge(a.health?.healthState);
              return (
                <tr key={a.accountId} className="border-t">
                  <td className="px-3 py-2 font-medium">{a.account}</td>
                  <td className="px-3 py-2"><Badge variant="outline">{a.state}</Badge></td>
                  <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-xs ${hb.className}`}>{hb.label}</span></td>
                  <td className="px-3 py-2">{a.health ? (
                    <div className="flex items-center gap-2">
                      <Progress value={a.health.overall} className="h-2 flex-1" />
                      <span className="text-xs text-muted-foreground w-8">{a.health.overall}</span>
                    </div>
                  ) : '—'}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{a.health?.recommendedAction ?? 'Run a sweep to compute'}</td>
                  <td className="px-3 py-2">{a.daysToRenewal != null ? `${a.daysToRenewal}d` : '—'}</td>
                  <td className="px-3 py-2">{a.openSupportCases}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Recent health transitions</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {data.recentTransitions.length === 0 && <p className="text-sm text-muted-foreground">No transitions recorded yet.</p>}
          {data.recentTransitions.map((t, i) => (
            <div key={i} className="text-sm flex gap-2">
              <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(t.createdAt).toLocaleString()}</span>
              <span>{t.summary}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Approvals ────────────────────────────────────────────────────────────

function ApprovalsTab() {
  const [rows, setRows] = useState<ApprovalRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await safeFetchJSON<{ approvals: ApprovalRow[]; counts: Record<string, number> }>(`/api/lifecycle/approvals?status=${statusFilter}`);
      setRows(result.approvals);
      setCounts(result.counts);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setBusyId(id);
    setMessage(null);
    try {
      const result = await safeFetchJSON<{ executed: string | null }>('/api/lifecycle/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, decision }),
      });
      setMessage(`${decision === 'approve' ? 'Approved' : 'Rejected'}.${result.executed ? ` ${result.executed}.` : ''}`);
      await load();
    } catch (e) {
      setMessage(`Decision failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            {['pending', 'approved', 'rejected', 'all'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">
          {Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'no decisions yet'}
        </span>
        <Button variant="ghost" size="icon" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button>
      </div>
      {message && <div className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{message}</div>}

      {loading ? <LoadingSpinner /> : rows.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
          No {statusFilter} approvals. The autonomy matrix routes customer-impacting decisions here (pricing, churn, expansion, advocacy, win-back).
        </CardContent></Card>
      ) : (
        <div className="space-y-2">
          {rows.map((a) => (
            <Card key={a.id}>
              <CardContent className="py-3 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={a.status === 'pending' ? 'default' : a.status === 'approved' ? 'secondary' : 'destructive'}>{a.status}</Badge>
                  <span className="font-medium">{a.actionType}</span>
                  <Badge variant="outline">risk: {a.riskLevel}</Badge>
                  {a.policyRule && <span className="text-xs text-muted-foreground font-mono">{a.policyRule}</span>}
                  <span className="text-xs text-muted-foreground ml-auto">{new Date(a.createdAt).toLocaleString()}</span>
                </div>
                {a.requestedBy && <p className="text-xs text-muted-foreground">requested by {a.requestedBy}</p>}
                {a.payload != null && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted-foreground">Payload</summary>
                    <pre className="mt-1 whitespace-pre-wrap break-all max-h-48 overflow-y-auto">{JSON.stringify(a.payload, null, 2)}</pre>
                  </details>
                )}
                {a.decisionReason && <p className="text-xs text-muted-foreground">reason: {a.decisionReason}</p>}
                {a.status === 'pending' && (
                  <div className="flex gap-2">
                    <Button size="sm" disabled={busyId !== null} onClick={() => decide(a.id, 'approve')}><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve</Button>
                    <Button size="sm" variant="destructive" disabled={busyId !== null} onClick={() => decide(a.id, 'reject')}><XCircle className="h-3.5 w-3.5 mr-1" /> Reject</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Consent & suppression ────────────────────────────────────────────────

function ConsentTab() {
  const [data, setData] = useState<ConsentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('withdrawn');
  const [purpose, setPurpose] = useState('marketing');
  const [suppressId, setSuppressId] = useState('');
  const [suppressType, setSuppressType] = useState('email');

  const load = useCallback(async () => {
    try {
      const result = await safeFetchJSON<ConsentData>('/api/lifecycle/consent');
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const submitConsent = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await safeFetchJSON<{ suppressed: string[] }>('/api/lifecycle/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subjectEmail: email, status, purpose, source: 'consent-center' }),
      });
      setMessage(status === 'granted'
        ? `Consent recorded for ${email}.`
        : `${status === 'withdrawn' ? 'Withdrawal' : 'Objection'} recorded — outreach to ${email} suppressed IMMEDIATELY${result.suppressed.length ? ` (${result.suppressed.join(', ')})` : ''}.`);
      setEmail('');
      await load();
    } catch (e) {
      setMessage(`Failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(false);
    }
  };

  const addSuppression = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await safeFetchJSON('/api/lifecycle/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'suppress', identifier: suppressId, idType: suppressType, reason: 'manual' }),
      });
      setMessage(`${suppressId} added to the suppression ledger.`);
      setSuppressId('');
      await load();
    } catch (e) {
      setMessage(`Failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async (identifier: string, idType: string) => {
    setBusy(true);
    try {
      await safeFetchJSON('/api/lifecycle/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unsuppress', identifier, idType }),
      });
      setMessage(`${identifier} removed from suppression.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <LoadingSpinner />;
  if (!data) return <ErrorText />;

  return (
    <div className="space-y-4">
      {message && <div className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{message}</div>}

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Mail className="h-4 w-4 text-blue-500" /> Record a consent event</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Withdrawals and objections propagate to the global suppression ledger instantly — a single opt-out stops all relevant automated outreach.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2"><Label htmlFor="consent-email">Subject email</Label><Input id="consent-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="person@company.com" /></div>
              <div>
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="granted">granted</SelectItem>
                    <SelectItem value="withdrawn">withdrawn (opt-out)</SelectItem>
                    <SelectItem value="objected">objected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Purpose</Label>
                <Select value={purpose} onValueChange={setPurpose}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['marketing', 'sales_outreach', 'product_communications', 'research'].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button size="sm" disabled={!email.trim() || busy} onClick={submitConsent}>Record</Button>
            <div className="text-xs text-muted-foreground">
              On file: {Object.entries(data.counts).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'none'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-red-500" /> Global suppression ledger</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input value={suppressId} onChange={(e) => setSuppressId(e.target.value)} placeholder="identifier" />
              <Select value={suppressType} onValueChange={setSuppressType}>
                <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['email', 'phone', 'domain'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" disabled={!suppressId.trim() || busy} onClick={addSuppression}>Suppress</Button>
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {data.suppressions.length === 0 && <p className="text-sm text-muted-foreground">No active suppressions.</p>}
              {data.suppressions.map((s) => (
                <div key={s.id} className="text-sm flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs">{s.identifier}</span>
                    <span className="text-xs text-muted-foreground"> · {s.idType} · {s.reason}</span>
                  </div>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => deactivate(s.identifier, s.idType)}>Remove</Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Consent records (evidence trail)</CardTitle></CardHeader>
        <CardContent className="space-y-1 max-h-80 overflow-y-auto">
          {data.consents.length === 0 && <p className="text-sm text-muted-foreground">No consent records yet.</p>}
          {data.consents.map((c) => (
            <div key={c.id} className="text-sm flex flex-wrap items-center gap-2 border-b py-1.5">
              <Badge variant={c.status === 'granted' ? 'secondary' : 'destructive'}>{c.status}</Badge>
              <span className="font-mono text-xs">{c.subjectEmail ?? c.subjectPhone}</span>
              <span className="text-xs text-muted-foreground">{c.purpose} / {c.channel} · basis: {c.legalBasis} · source: {c.source}{c.jurisdiction ? ` · ${c.jurisdiction}` : ''}</span>
              <span className="text-xs text-muted-foreground ml-auto">{new Date(c.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Metrics ──────────────────────────────────────────────────────────────

function MetricsTab() {
  const [data, setData] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [computing, setComputing] = useState(false);

  const compute = useCallback(async () => {
    try {
      const result = await safeFetchJSON<MetricsData>('/api/lifecycle/metrics');
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void compute(); }, 0);
    return () => clearTimeout(t);
  }, [compute]);

  const rerun = async () => {
    setComputing(true);
    await compute();
    setComputing(false);
  };

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorText />;

  const groups: Array<{ key: MetricsData['metrics'][number]['group']; title: string; icon: React.ReactNode }> = [
    { key: 'acquisition', title: 'Acquisition & Sales', icon: <Target className="h-4 w-4 text-primary" /> },
    { key: 'customer', title: 'Customer', icon: <Users className="h-4 w-4 text-emerald-500" /> },
    { key: 'guardrail', title: 'Guardrails', icon: <ShieldCheck className="h-4 w-4 text-red-500" /> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button onClick={rerun} disabled={computing}>
          {computing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <BarChart3 className="h-4 w-4 mr-1" />} Recompute (Steward)
        </Button>
        <span className="text-xs text-muted-foreground">Every rate ships with its denominator and cohort window; missing data is marked, never imputed.</span>
      </div>
      {groups.map((g) => {
        const metrics = data.metrics.filter((m) => m.group === g.key);
        if (metrics.length === 0) return null;
        return (
          <Card key={g.key}>
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">{g.icon} {g.title}</CardTitle></CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 gap-3">
                {metrics.map((m) => (
                  <div key={m.key} className="rounded-md border p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium">{m.label}</span>
                      <span className="text-lg font-bold">{m.value != null ? m.value : '—'}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{m.display}</p>
                    {(m.denominator || m.window) && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">denominator: {m.denominator ?? 'n/a'} · window: {m.window ?? 'n/a'}</p>
                    )}
                    {m.note && <p className="text-[11px] text-amber-600 mt-0.5">{m.note}</p>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ── Small helpers ────────────────────────────────────────────────────────

function KpiCard({ label, value, icon, warn }: { label: string; value: number | string; icon: React.ReactNode; warn?: boolean }) {
  return (
    <Card className={warn ? 'border-amber-500/50' : ''}>
      <CardContent className="py-3">
        <div className="flex items-center gap-2 text-muted-foreground text-xs">{icon}{label}</div>
        <div className="text-xl font-bold mt-1">{value}</div>
      </CardContent>
    </Card>
  );
}

function LoadingSpinner() {
  return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>;
}

function ErrorText() {
  return <p className="text-sm text-destructive text-center py-8">Failed to load lifecycle data. Check the API logs and retry.</p>;
}
