'use client';

/**
 * The 13 lifecycle agents (doc §5.2) with their REAL executable actions.
 * Every button runs a genuine pipeline against the customer graph and
 * shows the honest result — success, refusal (policy preconditions) or
 * failure, with evidence.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { safeFetchJSON } from '@/lib/utils';
import { Loader2, Play } from 'lucide-react';

interface AgentDef {
  slug: string;
  name: string;
  role: string;
  icon: string;
  color: string;
  mission: string;
  actions: Array<{
    action: string;
    label: string;
    description: string;
    requiresAccountId: boolean;
    params?: Record<string, string>;
  }>;
}

interface AccountOption {
  id: string;
  name: string;
  state: string;
}

interface ActionResult {
  ok: boolean;
  agent: string;
  action: string;
  summary: string;
  data?: Record<string, unknown>;
  followUp?: string;
  error?: string;
}

const AGENT_ACCENT: Record<string, string> = {
  compass: 'border-violet-500/40', gatekeeper: 'border-red-500/40', liaison: 'border-amber-500/40',
  dealdesk: 'border-blue-500/40', relay: 'border-emerald-500/40', welcome: 'border-cyan-500/40',
  activate: 'border-yellow-500/40', care: 'border-pink-500/40', pulse: 'border-rose-500/40',
  expand: 'border-green-500/40', voice: 'border-purple-500/40', return: 'border-slate-500/40',
  steward: 'border-sky-500/40',
};

export function AgentsPanel() {
  const [agents, setAgents] = useState<AgentDef[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Array<{ key: string; result: ActionResult }>>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [agentList, accountList] = await Promise.all([
          safeFetchJSON<AgentDef[]>('/api/lifecycle/agents'),
          safeFetchJSON<AccountOption[]>('/api/lifecycle/accounts'),
      ]);
        if (!cancelled) {
          setAgents(agentList);
          setAccounts(accountList);
        }
      } catch {
        if (!cancelled) setAgents([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const accountOptions = useMemo(() => accounts, [accounts]);

  const runAction = async (agent: AgentDef, action: AgentDef['actions'][number]) => {
    const key = `${agent.slug}.${action.action}`;
    setBusy(key);
    try {
      const body: Record<string, unknown> = { action: action.action };
      if (action.requiresAccountId) body.accountId = selectedAccount;
      for (const p of Object.keys(action.params ?? {})) {
        const v = paramValues[`${key}:${p}`];
        if (v && v.trim()) body[p] = v.trim();
      }
      const result = await safeFetchJSON<ActionResult>(`/api/lifecycle/agents/${agent.slug}/act`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setResults((prev) => [{ key, result }, ...prev.filter((r) => r.key !== key)].slice(0, 8));
    } catch (e) {
      setResults((prev) => [
        {
          key,
          result: {
            ok: false, agent: agent.slug, action: action.action,
            summary: `Request failed: ${e instanceof Error ? e.message : 'error'}`,
          },
        },
        ...prev.filter((r) => r.key !== key),
      ].slice(0, 8));
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }

  return (
    <div className="space-y-4">
      {/* Account context selector for account-scoped actions */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 py-4">
          <span className="text-sm font-medium">Account context:</span>
          <Select value={selectedAccount} onValueChange={setSelectedAccount}>
            <SelectTrigger className="w-80">
              <SelectValue placeholder="Select an account (required for account-scoped actions)" />
            </SelectTrigger>
            <SelectContent>
              {accountOptions.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground">No accounts yet — convert a won lead via Relay first.</div>}
              {accountOptions.map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name} ({a.state})</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Recent results */}
      {results.length > 0 && (
        <div className="space-y-2">
          {results.map(({ key, result }) => (
            <Card key={key} className={result.ok ? 'border-emerald-500/40' : 'border-red-500/40'}>
              <CardContent className="py-3 text-sm space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={result.ok ? 'secondary' : 'destructive'}>{result.ok ? 'OK' : 'BLOCKED/FAILED'}</Badge>
                  <span className="font-mono text-xs">{key}</span>
                </div>
                <p>{result.summary}</p>
                {result.followUp && <p className="text-muted-foreground text-xs">Next: {result.followUp}</p>}
                {result.data != null && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted-foreground">Output data</summary>
                    <pre className="mt-1 whitespace-pre-wrap break-all max-h-48 overflow-y-auto">{JSON.stringify(result.data, null, 2)}</pre>
                  </details>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Agent grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {agents.map((agent) => (
          <Card key={agent.slug} className={AGENT_ACCENT[agent.slug] ?? ''}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: agent.color }} />
                {agent.name}
                <span className="text-xs font-normal text-muted-foreground">{agent.role}</span>
              </CardTitle>
              <p className="text-xs text-muted-foreground">{agent.mission}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {agent.actions.map((action) => {
                const key = `${agent.slug}.${action.action}`;
                const needsAccount = action.requiresAccountId && !selectedAccount;
                return (
                  <div key={action.action} className="space-y-1.5 border-t pt-2 first:border-t-0 first:pt-0">
                    <div className="text-sm font-medium">{action.label}</div>
                    <p className="text-xs text-muted-foreground">{action.description}</p>
                    {action.params && (
                      <div className="grid gap-1.5">
                        {Object.entries(action.params).map(([p, hint]) => (
                          <Input
                            key={p}
                            placeholder={`${p}: ${hint}`}
                            value={paramValues[`${key}:${p}`] ?? ''}
                            onChange={(e) => setParamValues((prev) => ({ ...prev, [`${key}:${p}`]: e.target.value }))}
                            className="h-8 text-xs"
                            disabled={busy !== null}
                          />
                        ))}
                      </div>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      disabled={busy !== null || needsAccount}
                      onClick={() => runAction(agent, action)}
                    >
                      {busy === key ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Play className="h-3.5 w-3.5 mr-1" />}
                      {needsAccount ? 'Select an account first' : 'Run'}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
