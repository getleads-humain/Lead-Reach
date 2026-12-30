/**
 * 6-tool independent audit v2 — corrected payloads against actual API shapes.
 * Dashboard, Prospect Discovery, ICP Builder, Campaigns, Leads, Agents.
 */
import fs from 'node:fs';

const BASE = 'http://localhost:3000';
const COOKIE = fs.readFileSync('/tmp/sb-cookie.txt', 'utf8').trim();
const USER_ID = 'd09d84c1-7868-45a8-9d73-26c6dd0973a0';

const results = [];
function record(tool, check, ok, detail) {
  results.push({ tool, check, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${tool}] ${check}${detail ? ' — ' + String(detail).slice(0, 180) : ''}`);
}
async function req(method, path, body, timeoutMs = 60_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      method, headers: { cookie: COOKIE, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal, redirect: 'manual',
    });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  } finally { clearTimeout(t); }
}

async function main() {
  console.log('=== 6-TOOL INDEPENDENT AUDIT v2 ===\n');
  let testCampaignId = null;

  try {
    // ── 1. DASHBOARD ──────────────────────────────────────────
    {
      const r = await req('GET', '/api/dashboard/stats');
      const j = r.json || {};
      record('Dashboard', 'GET /api/dashboard/stats → shape', r.status === 200 && j.totalCampaigns !== undefined && j.activeAgents !== undefined,
        `campaigns=${j.totalCampaigns} leads=${j.totalLeads} activeAgents=${j.activeAgents} avgScore=${j.averageLeadScore} pipelineValue=${j.pipelineValue}`);
      record('Dashboard', 'stage + tier breakdowns', !!j.leadsByStage && !!j.leadsByTier && Array.isArray(j.campaignBreakdown),
        `stages=${Object.keys(j.leadsByStage || {}).length} tiers=${Object.keys(j.leadsByTier || {}).length} breakdown=${(j.campaignBreakdown || []).length}`);
    }

    // ── 2. PROSPECT DISCOVERY ────────────────────────────────
    {
      const s = await req('GET', `/api/prospect-discovery/sessions?userId=${USER_ID}`);
      const sj = s.json && (s.json.sessions || s.json);
      record('Discovery', 'GET sessions', s.status === 200 && Array.isArray(sj), `status=${s.status} sessions=${Array.isArray(sj) ? sj.length : '?'}`);

      const c = await req('POST', '/api/prospect-discovery/chat', {
        // Single-company query so the pipeline produces prospectData (a
        // category query like "find me marketing automation companies" now
        // correctly routes to analyze_market and returns marketData instead).
        message: 'Research ActiveCampaign as a prospect',
        userId: USER_ID,
      }, 240_000);
      const m = c.json?.message;
      record('Discovery', 'POST chat (8-agent pipeline)', c.status === 200 && c.json?.success === true && !!(m?.content),
        `status=${c.status} contentLen=${(m?.content || '').length} persona=${m?.persona} prospects=${(c.json?.updatedContext?.recentProspects || []).length} phase=${c.json?.pipelineState?.phase} progress=${c.json?.pipelineState?.overallProgress}`);

      // Convert flow (needs prospectData)
      const prospect = m?.prospectData;
      if (prospect && (prospect.companyName || prospect.name)) {
        let cv = await req('POST', '/api/prospect-discovery/convert', { prospect }, 60_000);
        let lid = cv.json?.leadId || cv.json?.lead?.id || cv.json?.id;
        if (cv.status === 409 && lid) {
          // Duplicate guard fired (leftover from a previous audit run) —
          // delete the stale lead, then retry the convert happy path.
          await req('DELETE', `/api/leads/${lid}`);
          cv = await req('POST', '/api/prospect-discovery/convert', { prospect }, 60_000);
          lid = cv.json?.leadId || cv.json?.lead?.id || cv.json?.id;
        }
        record('Discovery', 'POST convert → Lead created', (cv.status === 200 || cv.status === 201) && cv.json?.success !== false && !!lid,
          `status=${cv.status} leadId=${lid} success=${cv.json?.success}`);
        if (lid) { const d = await req('DELETE', `/api/leads/${lid}`); record('Discovery', 'convert cleanup (delete lead)', d.status === 200 || d.status === 204, `status=${d.status}`); }
      } else {
        record('Discovery', 'POST convert → Lead created', false, `no prospectData in chat response (keys=${Object.keys(m || {}).join(',')})`);
      }
    }

    // ── 3. ICP BUILDER ────────────────────────────────────────
    let savedICP;
    {
      const g = await req('GET', '/api/icp');
      record('ICP', 'GET /api/icp', g.status === 200 && Array.isArray(g.json?.profiles), `status=${g.status} profiles=${g.json?.profiles?.length}`);

      const b = await req('POST', '/api/icp', {
        action: 'build',
        profile: {
          name: 'Audit ICP',
          description: 'Mid-market B2B SaaS (50-500 employees) selling to sales teams',
          industries: ['SaaS', 'Marketing Technology'],
          companySizes: ['50-200', '200-500'],
          locations: ['United States', 'Canada'],
          requiredTech: ['CRM'],
        },
      }, 60_000);
      const icp = b.json?.icp;
      record('ICP', 'POST action=build → 6-dimension ICP', (b.status === 200 || b.status === 201) && !!icp && !!(icp.firmographic || icp.industries),
        `status=${b.status} dims=${Object.keys(icp || {}).slice(0, 10).join(',')}`);

      const sv = await req('POST', '/api/icp', {
        action: 'save',
        profile: {
          name: 'Audit Test ICP',
          description: 'Test profile for audit',
          firmographic: { industries: ['SaaS'], companySizes: ['50-200'], locations: ['United States'] },
          technographic: { requiredTech: ['Salesforce'], preferredTech: ['HubSpot'] },
        },
      }, 30_000);
      savedICP = sv.json?.profile;
      record('ICP', 'POST action=save', (sv.status === 200 || sv.status === 201) && !!savedICP?.id, `status=${sv.status} id=${savedICP?.id}`);

      if (savedICP?.id) {
        const sc = await req('POST', '/api/icp', {
          action: 'score',
          lead: {
            companyName: 'Acme SaaS Inc', industry: 'SaaS', employeeCount: '120',
            country: 'United States', city: 'Austin', techStack: ['Salesforce', 'HubSpot'],
          },
          icp: savedICP,
        }, 60_000);
        const score = sc.json?.score;
        record('ICP', 'POST action=score → fit score', sc.status === 200 && score && score.overallFit !== undefined,
          `status=${sc.status} overallFit=${score?.overallFit ?? '?'} tier=${score?.tier ?? '?'} dims=${Object.keys(score?.dimensions || {}).length}`);

        const d = await req('POST', '/api/icp', { action: 'delete', id: savedICP.id }, 30_000);
        record('ICP', 'POST action=delete', d.status === 200, `status=${d.status}`);
      }
    }

    // ── 4. CAMPAIGNS ──────────────────────────────────────────
    {
      const g = await req('GET', '/api/campaigns');
      const list = g.json && (Array.isArray(g.json) ? g.json : g.json.campaigns);
      record('Campaigns', 'GET /api/campaigns', g.status === 200 && Array.isArray(list), `status=${g.status} campaigns=${list?.length}`);

      const c = await req('POST', '/api/campaigns', {
        name: 'Audit Test Campaign', description: 'temp', searchKeywords: 'marketing automation',
        industry: 'SaaS', location: 'United States', autoRun: false,
      }, 30_000);
      testCampaignId = c.json?.campaign?.id || c.json?.id;
      record('Campaigns', 'POST /api/campaigns', (c.status === 200 || c.status === 201) && !!testCampaignId, `status=${c.status} id=${testCampaignId}`);

      if (testCampaignId) {
        const wl = await req('GET', `/api/campaigns/${testCampaignId}/with-leads`);
        record('Campaigns', 'GET [id]/with-leads', wl.status === 200 && !!wl.json?.campaign, `status=${wl.status} leads=${wl.json?.leads?.length}`);
        const ps = await req('GET', `/api/campaigns/pipeline-status-batch?campaignIds=${testCampaignId}`);
        record('Campaigns', 'GET pipeline-status-batch', ps.status === 200, `status=${ps.status}`);
      }
    }

    // ── 5. LEADS ──────────────────────────────────────────────
    {
      const g = await req('GET', '/api/leads?page=1&limit=5');
      const gj = g.json || {};
      record('Leads', 'GET /api/leads → pagination', g.status === 200 && (gj.total !== undefined || Array.isArray(gj.leads)),
        `status=${g.status} total=${gj.total} page=${gj.page} pageSize=${(gj.leads || []).length}`);

      const f = await req('GET', '/api/leads?page=1&limit=5&tier=hot');
      record('Leads', 'GET /api/leads?tier=hot', f.status === 200, `status=${f.status}`);

      if (testCampaignId) {
        const c = await req('POST', '/api/leads', {
          campaignId: testCampaignId, companyName: 'Audit Test Lead Co', industry: 'SaaS',
          website: 'https://audittest.example.com', country: 'United States', city: 'Austin', employeeCount: '80',
        }, 30_000);
        const lid = c.json?.lead?.id || c.json?.id;
        record('Leads', 'POST /api/leads', (c.status === 200 || c.status === 201) && !!lid, `status=${c.status} id=${lid}`);

        if (lid) {
          const u = await req('PUT', `/api/leads/${lid}`, { companyName: 'Audit Test Lead Co (updated)', leadScore: 72 }, 30_000);
          record('Leads', 'PUT [id]', u.status === 200, `status=${u.status} score=${u.json?.lead?.leadScore ?? u.json?.leadScore}`);

          const mc = await req('POST', `/api/leads/${lid}/move-campaign`, { targetCampaignId: testCampaignId }, 30_000);
          record('Leads', 'POST [id]/move-campaign (same campaign → no-op ok)', mc.status === 200 || mc.status === 400, `status=${mc.status}`);

          const ai = await req('POST', `/api/leads/${lid}/ai-score`, { applyUpdate: true }, 180_000);
          const aj = ai.json || {};
          const sc2 = aj.scoring || {};
          record('Leads', 'POST [id]/ai-score (AI, applyUpdate)', ai.status === 200 && sc2.overallScore !== undefined && aj.applied === true && aj.lead?.leadScore === sc2.overallScore,
            `status=${ai.status} overall=${sc2.overallScore} tier=${sc2.tier} persistedLeadScore=${aj.lead?.leadScore} dims=${Object.keys(sc2.dimensions || {}).length}`);

          const d = await req('DELETE', `/api/leads/${lid}`);
          record('Leads', 'DELETE [id]', d.status === 200 || d.status === 204, `status=${d.status}`);
        }
      }
    }

    // cleanup test campaign last (leads already deleted)
    if (testCampaignId) {
      const d = await req('DELETE', `/api/campaigns/${testCampaignId}`);
      record('Campaigns', 'DELETE [id] cleanup', d.status === 200 || d.status === 204, `status=${d.status}`);
    }

    // ── 6. AGENTS ────────────────────────────────────────────
    {
      const a = await req('GET', '/api/agents');
      const aj = a.json || {};
      record('Agents', 'GET /api/agents', a.status === 200 && Array.isArray(aj.tasks) && !!aj.agentStats,
        `status=${a.status} tasks=${aj.tasks?.length} agentStats=${Array.isArray(aj.agentStats) ? aj.agentStats.length : Object.keys(aj.agentStats || {}).length}`);

      const r = await req('GET', '/api/agent-reach');
      const channels = r.json && (r.json.channels || (Array.isArray(r.json) ? r.json : []));
      record('Agents', 'GET /api/agent-reach', r.status === 200 && Array.isArray(channels), `status=${r.status} channels=${channels?.length}`);

      const w = await req('GET', '/api/workforce');
      const agents = w.json?.agents;
      record('Agents', 'GET /api/workforce → fleet', w.status === 200 && Array.isArray(agents) && agents.length >= 10,
        `status=${w.status} agents=${agents?.length} stats on first=${agents?.[0] ? (agents[0].stats ? 'yes' : Object.keys(agents[0]).slice(0, 5).join(',')) : '?'}`);

      const wh = await req('GET', '/api/workforce/health');
      record('Agents', 'GET /api/workforce/health', wh.status === 200 && !!wh.json, `status=${wh.status}`);

      const wt = await req('GET', '/api/workforce/tasks');
      record('Agents', 'GET /api/workforce/tasks', wt.status === 200, `status=${wt.status}`);

      for (const view of ['ops', 'training', 'goals']) {
        const v = await req('GET', `/api/workforce?view=${view}`);
        record('Agents', `GET /api/workforce?view=${view}`, v.status === 200, `status=${v.status} keys=${Object.keys(v.json || {}).slice(0, 5).join(',')}`);
      }

      if (agents?.length) {
        const id = agents[0].id;
        const one = await req('GET', `/api/workforce/${id}`);
        record('Agents', `GET /api/workforce/[${(agents[0].name || '').slice(0, 20)}]`, one.status === 200 && !!one.json?.agent, `status=${one.status}`);
        const docs = await req('GET', `/api/workforce/${id}/documents`);
        record('Agents', 'GET /api/workforce/[id]/documents', docs.status === 200, `status=${docs.status} docs=${Array.isArray(docs.json) ? docs.json.length : (docs.json?.documents?.length ?? '?')}`);
        const logs = await req('GET', `/api/workforce/${id}/logs`);
        record('Agents', 'GET /api/workforce/[id]/logs', logs.status === 200, `status=${logs.status}`);
        const tasks = await req('GET', `/api/workforce/${id}/tasks`);
        record('Agents', 'GET /api/workforce/[id]/tasks', tasks.status === 200, `status=${tasks.status}`);
      }
    }
  } catch (e) {
    console.error('AUDIT ERROR:', e);
  }

  const fails = results.filter(r => !r.ok);
  console.log(`\n=== SUMMARY: ${results.length - fails.length}/${results.length} PASS ===`);
  if (fails.length) {
    console.log('FAILURES:');
    fails.forEach(f => console.log(` - [${f.tool}] ${f.check}`));
    process.exit(1);
  }
}

main().catch(e => { console.error('AUDIT CRASH:', e); process.exit(1); });
