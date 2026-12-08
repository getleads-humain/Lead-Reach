'use client';

/**
 * Account 360 — the single-customer workspace (doc §4.3):
 * one account timeline covering research, outreach, meetings, proposals,
 * product usage, support, billing and renewal — plus the explainable
 * health breakdown, buying committee, onboarding milestones, outcomes,
 * support cases, playbooks and real agent actions.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { safeFetchJSON } from '@/lib/utils';
import {
  Activity, Award, Building2, CalendarClock, CheckCircle2, Circle, CircleDot,
  FileText, HeartPulse, Loader2, Play, Plus, ShieldCheck, Target, TrendingUp, Users, Wrench,
} from 'lucide-react';

interface Account360Props {
  accountId: string;
  open: boolean;
  onClose: () => void;
}

interface Account360Data {
  account: {
    id: string; name: string; domain: string | null; industry: string | null;
    country: string | null; city: string | null; employeeCount: number | null;
    state: string; tier: string | null; mrr: number; renewalDate: string | null;
    notes: string | null; createdAt: string; updatedAt: string;
  };
  people: Array<{ id: string; fullName: string; jobTitle: string | null; email: string | null; committeeRole: string | null; verificationStatus: string }>;
  opportunities: Array<{ id: string; name: string; stage: string; amount: number; probability: number; nextStep: string | null; closedAt: string | null; mutualActionPlan: unknown }>;
  contracts: Array<{ id: string; name: string; status: string; value: number; renewalDate: string | null; billingCycle: string; autoRenew: boolean; terms: unknown }>;
  onboarding: {
    id: string; status: string; targetFirstValueAt: string | null; actualFirstValueAt: string | null;
    milestones: Array<{ id: string; title: string; status: string; dueDate: string | null; completedAt: string | null; owner: string | null; order: number }>;
  } | null;
  outcomes: Array<{ id: string; goal: string; status: string; baseline: number | null; target: number | null; current: number | null; unit: string | null }>;
  supportCases: Array<{ id: string; subject: string; severity: string; status: string; slaDueAt: string | null; csat: number | null }>;
  health: {
    overall: number; state: string; prevState: string | null;
    components: Record<string, number>;
    evidence: Record<string, string>;
    recommendedAction: string | null; recommendedPlaybook: string | null; computedAt: string;
  } | null;
  healthHistory: Array<{ overall: number; state: string; computedAt: string }>;
  leads: Array<{ id: string; displayName: string | null; stage: string; leadTier: string; leadScore: number }>;
  timeline: Array<{ id: string; eventType: string; summary: string; actorType: string; actorId: string | null; createdAt: string; payload: unknown }>;
  nextBestActions: Array<{ priority: number; action: string; evidence: string; agent: string; playbook: string | null }>;
}

const HEALTH_COMPONENT_LABELS: Record<string, string> = {
  outcomeProgress: 'Outcome Progress (25%)',
  adoptionDepth: 'Adoption Depth (20%)',
  stakeholderCoverage: 'Stakeholder Coverage (15%)',
  supportFriction: 'Support Friction (15%, inverse)',
  relationshipSentiment: 'Relationship Sentiment (10%)',
  commercialStability: 'Commercial Stability (10%)',
  externalRisk: 'External Risk (5%, inverse)',
};

function healthColor(state: string): string {
  switch (state) {
    case 'healthy': return 'bg-emerald-500';
    case 'monitor': case 'renewing': return 'bg-sky-500';
    case 'at_risk': case 'recovering': return 'bg-amber-500';
    case 'critical': return 'bg-red-500';
    case 'expanded': return 'bg-violet-500';
    case 'churned': case 'opted_out': return 'bg-zinc-500';
    default: return 'bg-zinc-400';
  }
}

function stateBadgeVariant(state: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['churned', 'opted_out', 'critical'].includes(state)) return 'destructive';
  if (['onboarding', 'activating'].includes(state)) return 'default';
  if (['adopting', 'value_delivered', 'renewing', 'expanded', 'won_back'].includes(state)) return 'secondary';
  return 'outline';
}

const MILESTONE_ACTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'skipped', label: 'Skipped' },
];

export function Account360({ accountId, open, onClose }: Account360Props) {
  const [data, setData] = useState<Account360Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newOutcomeGoal, setNewOutcomeGoal] = useState('');
  const [newOutcomeTarget, setNewOutcomeTarget] = useState('');
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonRole, setNewPersonRole] = useState('champion');
  const [actionResult, setActionResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await safeFetchJSON<Account360Data>(`/api/lifecycle/accounts/${accountId}`);
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load account');
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [open, load]);

  const runRecordOp = async (payload: Record<string, unknown>, label: string) => {
    setBusy(label);
    setActionResult(null);
    try {
      await safeFetchJSON('/api/lifecycle/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await load();
      setActionResult(`${label} — done`);
    } catch (e) {
      setActionResult(`${label} — failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  const runAgentAction = async (agent: string, action: string, params: Record<string, string>) => {
    setBusy(`${agent}.${action}`);
    setActionResult(null);
    try {
      const result = await safeFetchJSON<{ ok: boolean; summary: string }>(`/api/lifecycle/agents/${agent}/act`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, accountId, ...params }),
      });
      setActionResult(`${agent}.${action}: ${result.summary}`);
      await load();
    } catch (e) {
      setActionResult(`${agent}.${action} failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  const triggerPlaybookAction = async (playbookId: string) => {
    setBusy(`playbook.${playbookId}`);
    setActionResult(null);
    try {
      const result = await safeFetchJSON<{ ok: boolean; def?: { name: string } }>('/api/lifecycle/playbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playbookId, accountId }),
      });
      setActionResult(result.ok ? `Playbook "${result.def?.name ?? playbookId}" triggered — check Approvals if it requires human sign-off.` : 'Playbook trigger failed');
      await load();
    } catch (e) {
      setActionResult(`Playbook failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  // ── Inline commercial editors (DealDesk opportunities / Relay contracts) ──
  const updateOppStage = async (
    opp: Account360Data['opportunities'][number],
    stage: string,
  ) => {
    setBusy(`opp.${opp.id}`);
    setActionResult(null);
    try {
      const result = await safeFetchJSON<{ reason?: string }>('/api/lifecycle/opportunities', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId: opp.id, stage }),
      });
      setActionResult(`Stage: ${result.reason ?? 'updated'}`);
      await load();
    } catch (e) {
      setActionResult(`Stage change failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  const updateOppAmount = async (
    opp: Account360Data['opportunities'][number],
    amount: number,
  ) => {
    setBusy(`opp.${opp.id}`);
    try {
      await safeFetchJSON('/api/lifecycle/opportunities', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId: opp.id, amount }),
      });
      setActionResult('Opportunity amount updated.');
      await load();
    } catch (e) {
      setActionResult(`Amount update failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  const updateContractStatus = async (
    contract: Account360Data['contracts'][number],
    status: string,
  ) => {
    setBusy(`contract.${contract.id}`);
    setActionResult(null);
    try {
      const result = await safeFetchJSON<{ reason?: string; accountMrrSynced?: number | null }>('/api/lifecycle/contracts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractId: contract.id, status }),
      });
      setActionResult(
        `Contract: ${result.reason ?? 'updated'}${result.accountMrrSynced != null ? ` — account MRR synced to $${result.accountMrrSynced.toLocaleString()}/mo` : ''}`,
      );
      await load();
    } catch (e) {
      setActionResult(`Contract update failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  const updateContractValue = async (
    contract: Account360Data['contracts'][number],
    value: number,
  ) => {
    setBusy(`contract.${contract.id}`);
    try {
      const result = await safeFetchJSON<{ accountMrrSynced?: number | null }>('/api/lifecycle/contracts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractId: contract.id, value }),
      });
      setActionResult(
        `Contract value updated${result.accountMrrSynced != null ? ` — account MRR synced to $${result.accountMrrSynced.toLocaleString()}/mo` : ''}`,
      );
      await load();
    } catch (e) {
      setActionResult(`Value update failed: ${e instanceof Error ? e.message : 'error'}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <Building2 className="h-5 w-5" />
            {data?.account.name ?? 'Account 360'}
            {data && <Badge variant={stateBadgeVariant(data.account.state)}>{data.account.state}</Badge>}
            {data?.health && (
              <span className="flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${healthColor(data.health.state)}`} />
                health {data.health.overall}/100 · {data.health.state}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading && !data ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : error ? (
          <div className="text-destructive text-sm py-8 text-center">{error}</div>
        ) : data ? (
          <ScrollArea className="flex-1 pr-3">
            <div className="space-y-4 pb-6">
              {/* Header facts */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                <div><span className="text-muted-foreground">Domain</span><div className="font-medium">{data.account.domain ?? '—'}</div></div>
                <div><span className="text-muted-foreground">Industry</span><div className="font-medium">{data.account.industry ?? '—'}</div></div>
                <div><span className="text-muted-foreground">MRR</span><div className="font-medium">${data.account.mrr.toLocaleString()}</div></div>
                <div><span className="text-muted-foreground">Renewal</span><div className="font-medium">{data.account.renewalDate ? new Date(data.account.renewalDate).toLocaleDateString() : '—'}</div></div>
                <div><span className="text-muted-foreground">Location</span><div className="font-medium">{[data.account.city, data.account.country].filter(Boolean).join(', ') || '—'}</div></div>
              </div>

              {actionResult && (
                <div className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{actionResult}</div>
              )}

              {/* Health breakdown */}
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><HeartPulse className="h-4 w-4 text-rose-500" /> Explainable Health {data.health ? `— ${data.health.state} (${data.health.overall}/100)` : '— not yet computed'}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {data.health ? (
                    <>
                      {Object.entries(data.health.components).map(([key, value]) => (
                        <div key={key}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-medium">{HEALTH_COMPONENT_LABELS[key] ?? key}</span>
                            <span className="text-muted-foreground">{value}/100</span>
                          </div>
                          <Progress value={value} className="h-2" />
                          {data.health?.evidence[key] && (
                            <p className="text-xs text-muted-foreground mt-1">{data.health.evidence[key]}</p>
                          )}
                        </div>
                      ))}
                      {data.health.recommendedAction && (
                        <p className="text-sm border-l-2 pl-3 py-1"><Target className="inline h-3.5 w-3.5 mr-1 text-primary" />{data.health.recommendedAction}</p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('pulse', 'explain_health', {})}>
                          {busy === 'pulse.explain_health' ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Activity className="h-3.5 w-3.5 mr-1" />} Recompute & explain
                        </Button>
                        {data.health.recommendedPlaybook && (
                          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => triggerPlaybookAction(data.health!.recommendedPlaybook!)}>
                            <Play className="h-3.5 w-3.5 mr-1" /> Run recommended playbook ({data.health.recommendedPlaybook})
                          </Button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">No snapshot yet — run Pulse to compute the 7-component model.</p>
                  )}
                </CardContent>
              </Card>

              {/* Next best actions */}
              {data.nextBestActions.length > 0 && (
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4 text-primary" /> Next Best Actions</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {data.nextBestActions.map((nba, i) => (
                      <div key={i} className="text-sm border-l-2 pl-3 py-1">
                        <div className="font-medium">{nba.action}</div>
                        <div className="text-xs text-muted-foreground">Evidence: {nba.evidence} · agent: {nba.agent}{nba.playbook ? ` · playbook: ${nba.playbook}` : ''}</div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Onboarding */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-cyan-500" /> Onboarding
                    {data.onboarding?.actualFirstValueAt && <Badge variant="secondary">first value {new Date(data.onboarding.actualFirstValueAt).toLocaleDateString()}</Badge>}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {data.onboarding ? (
                    <div className="space-y-2">
                      {data.onboarding.milestones.map((m) => (
                        <div key={m.id} className="flex items-center gap-2 text-sm">
                          {m.status === 'completed' ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" /> : m.status === 'blocked' ? <CircleDot className="h-4 w-4 text-red-500 shrink-0" /> : <Circle className="h-4 w-4 text-muted-foreground shrink-0" />}
                          <span className={m.status === 'completed' ? 'line-through text-muted-foreground' : ''}>{m.title}</span>
                          {m.dueDate && <span className="text-xs text-muted-foreground">due {new Date(m.dueDate).toLocaleDateString()}</span>}
                          <Select
                            value={m.status}
                            onValueChange={(v) => runRecordOp({ type: 'milestone_status', milestoneId: m.id, status: v }, `Milestone → ${v}`)}
                            disabled={busy !== null}
                          >
                            <SelectTrigger className="h-7 w-36 ml-auto text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {MILESTONE_ACTIONS.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No onboarding plan — it is created when a won lead is handed off (Relay).</p>
                  )}
                </CardContent>
              </Card>

              {/* Outcomes */}
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Award className="h-4 w-4 text-amber-500" /> Outcomes (value delivered)</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {data.outcomes.length === 0 && <p className="text-sm text-muted-foreground">No outcomes defined — agree the first-value outcome with the customer.</p>}
                  {data.outcomes.map((o) => {
                    const progressPct = o.baseline != null && o.target != null && o.current != null && o.target !== o.baseline
                      ? Math.max(0, Math.min(100, Math.round(((o.current - o.baseline) / (o.target - o.baseline)) * 100)))
                      : o.status === 'achieved' ? 100 : 0;
                    return (
                      <div key={o.id} className="text-sm">
                        <div className="flex justify-between">
                          <span className="font-medium">{o.goal}</span>
                          <Badge variant={o.status === 'achieved' ? 'secondary' : o.status === 'at_risk' || o.status === 'missed' ? 'destructive' : 'outline'}>{o.status}</Badge>
                        </div>
                        {o.target != null && (
                          <div className="flex items-center gap-2 mt-1">
                            <Progress value={progressPct} className="h-1.5 flex-1" />
                            <span className="text-xs text-muted-foreground whitespace-nowrap">{o.current ?? '?'} / {o.target} {o.unit ?? ''}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <Separator className="my-2" />
                  <div className="flex flex-wrap gap-2">
                    <Input placeholder="New outcome goal (e.g. Reduce prospecting time 50%)" value={newOutcomeGoal} onChange={(e) => setNewOutcomeGoal(e.target.value)} className="flex-1 min-w-48 h-8 text-sm" />
                    <Input placeholder="Target # (optional)" value={newOutcomeTarget} onChange={(e) => setNewOutcomeTarget(e.target.value)} className="w-32 h-8 text-sm" />
                    <Button
                      size="sm"
                      disabled={!newOutcomeGoal.trim() || busy !== null}
                      onClick={async () => {
                        await runRecordOp({
                          type: 'outcome_upsert', accountId: data.account.id, goal: newOutcomeGoal.trim(),
                          target: newOutcomeTarget || null, current: 0, baseline: 0, status: 'on_track',
                        }, 'Outcome defined');
                        setNewOutcomeGoal('');
                        setNewOutcomeTarget('');
                      }}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add outcome
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="grid md:grid-cols-2 gap-4">
                {/* Buying committee */}
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Users className="h-4 w-4 text-blue-500" /> Buying Committee</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {data.people.length === 0 && <p className="text-sm text-muted-foreground">No committee members mapped.</p>}
                    {data.people.map((p) => (
                      <div key={p.id} className="text-sm flex items-center justify-between gap-2">
                        <div>
                          <span className="font-medium">{p.fullName}</span>
                          <span className="text-muted-foreground text-xs"> · {p.jobTitle ?? 'role n/a'}</span>
                          {p.email && <div className="text-xs text-muted-foreground">{p.email}</div>}
                        </div>
                        <Badge variant={p.committeeRole ? 'secondary' : 'outline'}>{p.committeeRole ?? 'unassigned'}</Badge>
                      </div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      <Input placeholder="Name" value={newPersonName} onChange={(e) => setNewPersonName(e.target.value)} className="h-8 text-sm flex-1" />
                      <Select value={newPersonRole} onValueChange={setNewPersonRole}>
                        <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {['champion', 'decision_maker', 'economic_buyer', 'evaluator', 'blocker', 'procurement', 'legal', 'security', 'technical'].map((r) => (
                            <SelectItem key={r} value={r}>{r.replace('_', ' ')}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        disabled={!newPersonName.trim() || busy !== null}
                        onClick={async () => {
                          await runRecordOp({ type: 'person_upsert', accountId: data.account.id, fullName: newPersonName.trim(), committeeRole: newPersonRole }, 'Committee member added');
                          setNewPersonName('');
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Opportunities + contracts */}
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4 text-indigo-500" /> Opportunities &amp; Contracts</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    {data.opportunities.length === 0 && data.contracts.length === 0 && (
                      <p className="text-sm text-muted-foreground">No opportunities or contracts yet — DealDesk can create one mid-funnel.</p>
                    )}
                    {data.opportunities.map((o) => (
                      <div key={o.id} className="text-sm">
                        <div className="flex justify-between items-center gap-2"><span className="font-medium">{o.name}</span>
                          <Select
                            value={o.stage}
                            onValueChange={(v) => void updateOppStage(o, v)}
                            disabled={busy !== null || o.stage === 'lost'}
                          >
                            <SelectTrigger className="w-36 h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {['discovery', 'qualification', 'proposal', 'negotiation', 'won', 'lost'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                          <span>$</span>
                          <Input
                            type="number"
                            defaultValue={o.amount}
                            className="w-24 h-6 text-xs"
                            disabled={busy !== null}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v) && v !== o.amount) void updateOppAmount(o, v);
                            }}
                          />
                          <span>· probability {o.probability}%{o.nextStep ? ` · next: ${o.nextStep}` : ''}</span>
                        </div>
                      </div>
                    ))}
                    {data.contracts.map((c) => (
                      <div key={c.id} className="text-sm border-t pt-2">
                        <div className="flex justify-between items-center gap-2">
                          <span className="font-medium">{c.name}</span>
                          <Select
                            value={c.status}
                            onValueChange={(v) => void updateContractStatus(c, v)}
                            disabled={busy !== null || c.status === 'cancelled'}
                          >
                            <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {['draft', 'active', 'renewing', 'renewed', 'expired', 'cancelled'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                          <span>$</span>
                          <Input
                            type="number"
                            defaultValue={c.value}
                            className="w-28 h-6 text-xs"
                            disabled={busy !== null}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v) && v !== c.value) void updateContractValue(c, v);
                            }}
                          />
                          <span>/ {c.billingCycle} · {c.autoRenew ? 'auto-renew' : 'manual renewal'}
                          {c.renewalDate ? ` · renews ${new Date(c.renewalDate).toLocaleDateString()}` : ''}</span>
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('dealdesk', 'mutual_action_plan', {})}>
                        <Wrench className="h-3.5 w-3.5 mr-1" /> DealDesk: action plan
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('dealdesk', 'build_proposal', {})}>
                        <FileText className="h-3.5 w-3.5 mr-1" /> DealDesk: proposal
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {/* Support */}
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-pink-500" /> Support</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {data.supportCases.length === 0 && <p className="text-sm text-muted-foreground">No support cases.</p>}
                    {data.supportCases.slice(0, 6).map((c) => (
                      <div key={c.id} className="text-sm flex items-center justify-between gap-2">
                        <div>
                          <span className="font-medium">{c.subject}</span>
                          {c.slaDueAt && <div className="text-xs text-muted-foreground">SLA {new Date(c.slaDueAt).toLocaleString()}</div>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {c.csat != null && <Badge variant="outline">CSAT {c.csat}/5</Badge>}
                          <Badge variant={c.status === 'resolved' || c.status === 'closed' ? 'secondary' : c.status === 'escalated' ? 'destructive' : 'outline'}>{c.severity} · {c.status}</Badge>
                        </div>
                      </div>
                    ))}
                    <div className="text-xs text-muted-foreground pt-1">Open cases via Care agent (Agents tab) or the Care action panel.</div>
                  </CardContent>
                </Card>

                {/* Agent quick actions */}
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4 text-emerald-500" /> Agent Actions</CardTitle></CardHeader>
                  <CardContent className="grid grid-cols-2 gap-2">
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('pulse', 'health_sweep', {})}><HeartPulse className="h-3.5 w-3.5 mr-1" /> Pulse: sweep</Button>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('expand', 'value_proof', {})}><CalendarClock className="h-3.5 w-3.5 mr-1" /> Expand: value proof</Button>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('liaison', 'meeting_brief', {})}><Users className="h-3.5 w-3.5 mr-1" /> Liaison: meeting brief</Button>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('welcome', 'check_stalled', {})}><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Welcome: stall check</Button>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('activate', 'activation_report', {})}><TrendingUp className="h-3.5 w-3.5 mr-1" /> Activate: report</Button>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runAgentAction('return', 'analyze_churn', {})}><Activity className="h-3.5 w-3.5 mr-1" /> Return: risk analysis</Button>
                  </CardContent>
                </Card>
              </div>

              {/* Timeline */}
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Account Timeline ({data.timeline.length} events)</CardTitle></CardHeader>
                <CardContent>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {data.timeline.length === 0 && <p className="text-sm text-muted-foreground">No events yet.</p>}
                    {data.timeline.map((e) => (
                      <div key={e.id} className="text-sm flex gap-2 items-baseline">
                        <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(e.createdAt).toLocaleString()}</span>
                        <Badge variant="outline" className="text-[10px] whitespace-nowrap">{e.eventType}</Badge>
                        <span>{e.summary}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </ScrollArea>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
