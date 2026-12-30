'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Plus,
  Search,
  Target,
  Loader2,
  Zap,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  MoreVertical,
  Play,
  Pause,
  Archive,
  Eye,
  Sparkles,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppStore } from '@/lib/store';
import type { CampaignWithCounts, CampaignStatus } from '@/lib/types';
import { INDUSTRIES, LOCATIONS, COMPANY_SIZES } from '@/lib/types';
import { safeFetchJSON } from '@/lib/utils';
import { toast } from 'sonner';

// ============================================================
// Pipeline Status Types
// ============================================================

interface PipelineStageStatus {
  status: string;
  progress: number;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  result?: Record<string, unknown>;
}

interface PipelineStatusResponse {
  campaignId: string;
  campaignName: string;
  pipelineStatus: 'idle' | 'running' | 'completed' | 'failed';
  overallProgress: number;
  currentStage: string;
  stages: Record<string, PipelineStageStatus>;
  summary: {
    leadsFound: number;
    leadsEnriched: number;
    leadsQualified: number;
    leadsContacted: number;
    hotLeads: number;
    warmLeads: number;
    coldLeads: number;
  };
  errors: Array<{ agent: string; error: string | null }>;
}

// Pipeline stage display names and order
const PIPELINE_STAGES = [
  { key: 'prospect-discovery', label: 'Discovery', icon: '🔍' },
  { key: 'data-enrichment', label: 'Enrichment', icon: '📊' },
  { key: 'lead-qualification', label: 'Qualification', icon: '⭐' },
  { key: 'outreach-composer', label: 'Outreach', icon: '✉️' },
] as const;

// ============================================================
// Component
// ============================================================

// ── ICP prefill mappers ─────────────────────────────────────────
// The create dialog's Industry/Location/Company Size selects draw from
// FIXED option lists (INDUSTRIES / LOCATIONS / COMPANY_SIZES), while ICP
// profiles store free-form values ("SaaS", "United States", "150").
// These mappers translate ICP values onto a valid option when one exists
// (empty string = leave the field for the user to pick — the full criteria
// still travel in the description and search keywords).

/** Free-form ICP industries that don't literally appear in INDUSTRIES. */
const INDUSTRY_SYNONYMS: Record<string, string> = {
  saas: 'Technology',
  software: 'Technology',
  'software as a service': 'Technology',
  ai: 'Technology',
  'artificial intelligence': 'Technology',
  'machine learning': 'Technology',
  cybersecurity: 'Technology',
  cloud: 'Technology',
  it: 'Technology',
  fintech: 'Finance',
  'financial technology': 'Finance',
  'financial services': 'Finance',
  adtech: 'Marketing',
  martech: 'Marketing',
  'marketing technology': 'Marketing',
  edtech: 'Education',
  healthtech: 'Healthcare',
  biotech: 'Biotechnology',
  ecommerce: 'Retail',
  'e-commerce': 'Retail',
};

/** Map an ICP industry to a valid INDUSTRIES option (exact → synonym → contains). */
function matchIndustry(values: string[] | undefined): string {
  for (const v of values || []) {
    const vLow = v.trim().toLowerCase();
    if (!vLow) continue;
    const exact = INDUSTRIES.find((o) => o.toLowerCase() === vLow);
    if (exact) return exact;
    const synonym = INDUSTRY_SYNONYMS[vLow];
    if (synonym && INDUSTRIES.includes(synonym)) return synonym;
    const partial = INDUSTRIES.find(
      (o) => o.toLowerCase().includes(vLow) || vLow.includes(o.toLowerCase()),
    );
    if (partial) return partial;
  }
  return '';
}

/** Country/city names from an ICP mapped onto the closest LOCATIONS option. */
const COUNTRY_TO_LOCATION: Record<string, string> = {
  'united states': 'New York, USA',
  usa: 'New York, USA',
  us: 'New York, USA',
  'united kingdom': 'London, UK',
  uk: 'London, UK',
  england: 'London, UK',
  germany: 'Berlin, Germany',
  france: 'Paris, France',
  japan: 'Tokyo, Japan',
  singapore: 'Singapore',
  canada: 'Toronto, Canada',
  australia: 'Sydney, Australia',
  india: 'Mumbai, India',
  netherlands: 'Amsterdam, Netherlands',
  sweden: 'Stockholm, Sweden',
  switzerland: 'Zurich, Switzerland',
  brazil: 'São Paulo, Brazil',
  'hong kong': 'Hong Kong',
  uae: 'Dubai, UAE',
  'united arab emirates': 'Dubai, UAE',
};

/** Map an ICP location to a valid LOCATIONS option. */
function matchLocation(values: string[] | undefined): string {
  for (const v of values || []) {
    const vLow = v.trim().toLowerCase();
    if (!vLow) continue;
    const country = COUNTRY_TO_LOCATION[vLow];
    if (country) return country;
    const exact = LOCATIONS.find((o) => o.toLowerCase() === vLow);
    if (exact) return exact;
    const partial = LOCATIONS.find(
      (o) => o.toLowerCase().includes(vLow) || vLow.includes(o.toLowerCase()),
    );
    if (partial) return partial;
  }
  return '';
}

/** Bucket an ICP size ("150", "50-200") into a valid COMPANY_SIZES option. */
function matchCompanySize(values: string[] | undefined): string {
  for (const v of values || []) {
    const m = String(v).match(/(\d+)/);
    if (!m) continue;
    const n = parseInt(m[1], 10);
    for (const r of COMPANY_SIZES) {
      const bounds = r.split('-').map(Number);
      if (bounds.length === 2 && Number.isFinite(bounds[0]) && Number.isFinite(bounds[1])) {
        if (n >= bounds[0] && n <= bounds[1]) return r;
      }
    }
    if (n >= 5000) return '5000+';
  }
  return '';
}

export function CampaignsView() {
  const {
    setActiveView,
    setSelectedCampaignId,
    setAutoRunPipelineOnSelect,
    icpPrefill,
    setIcpPrefill,
  } = useAppStore();
  const [campaigns, setCampaigns] = useState<CampaignWithCounts[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailCampaign, setDetailCampaign] = useState<CampaignWithCounts | null>(null);

  const [formName, setFormName] = useState('');
  const [formKeywords, setFormKeywords] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formIndustry, setFormIndustry] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formSize, setFormSize] = useState('');
  const [formCreating, setFormCreating] = useState(false);

  // AI Campaign Brief state
  const [aiBrief, setAiBrief] = useState<Record<string, unknown> | null>(null);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState<string | null>(null);

  // Pipeline status per campaign: campaignId -> PipelineStatusResponse
  const [pipelineStatuses, setPipelineStatuses] = useState<Record<string, PipelineStatusResponse>>({});
  // Track which campaigns we're actively polling
  const pollingRef = useRef<Set<string>>(new Set());
  const pollingTimersRef = useRef<Record<string, ReturnType<typeof setInterval>>>({});
  // Guard against concurrent loadCampaigns calls
  const isLoadingRef = useRef(false);

  const handleCloseDetail = () => {
    setDetailCampaign(null);
    setAiBrief(null);
    setAiBriefError(null);
  };

  // ── ICP Builder → Campaigns data flow ──────────────────────
  // When the ICP Builder's "Use in Campaign" button navigates here, it
  // stores the profile's criteria as icpPrefill. Open the create dialog
  // pre-populated from them (industry, locations, sizes, tech keywords),
  // then clear the prefill so it is single-use. Deferred by one tick so
  // the setStates are asynchronous (no cascading-render risk).
  useEffect(() => {
    if (!icpPrefill) return;
    const t = setTimeout(() => {
      setFormName(icpPrefill.name ? `${icpPrefill.name} Campaign` : '');
      setFormIndustry(matchIndustry(icpPrefill.industries));
      setFormLocation(matchLocation(icpPrefill.locations));
      setFormSize(matchCompanySize(icpPrefill.companySizes));
      setFormKeywords(
        [...(icpPrefill.tech || []), ...(icpPrefill.industries || [])].slice(0, 8).join(' '),
      );
      setFormDesc(
        `Targeting based on ICP "${icpPrefill.name}": ` +
          `${(icpPrefill.industries || []).join(', ') || 'any industry'}` +
          `${(icpPrefill.locations || []).length ? ` in ${(icpPrefill.locations || []).join(', ')}` : ''}` +
          `${(icpPrefill.companySizes || []).length ? `, size ${(icpPrefill.companySizes || []).join('/')}` : ''}.`,
      );
      setCreateOpen(true);
      setIcpPrefill(null);
    }, 0);
    return () => clearTimeout(t);
  }, [icpPrefill, setIcpPrefill]);

  const generateAIBrief = useCallback(async (campaignId: string) => {
    setAiBriefLoading(true);
    setAiBriefError(null);
    try {
      const data = await safeFetchJSON<{ brief: Record<string, unknown> }>(`/api/campaigns/${campaignId}/ai-brief`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (data?.brief) {
        setAiBrief(data.brief);
      } else {
        setAiBriefError('AI brief generation returned no result.');
      }
    } catch (err) {
      setAiBriefError(err instanceof Error ? err.message : 'AI brief generation failed');
    } finally {
      setAiBriefLoading(false);
    }
  }, []);

  // NOTE: loadCampaigns / pollPipelineStatus / stopPolling are declared as
  // hoisted `function` declarations on purpose — they reference each other
  // (polling completion reloads the list, the list kickoff starts polling),
  // and const/useCallback declarations in that cycle trip the "Cannot
  // access variable before it is declared" lint rule. The initial-load
  // effect lives BELOW the declarations for the same rule (textual order).
  async function loadCampaigns() {
    // Prevent concurrent loads (e.g., from polling completion triggering reload)
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    try {
      const data = await safeFetchJSON<CampaignWithCounts[]>('/api/campaigns');
      setCampaigns(data);

      // Use the batch endpoint to check pipeline status for all campaigns at once
      // Only then start polling for campaigns that are actually running
      try {
        const activeCampaigns = data.filter(c => c.status === 'active' || c.status === 'completed');
        if (activeCampaigns.length > 0) {
          const ids = activeCampaigns.map(c => c.id).join(',');
          const batchStatuses = await safeFetchJSON<Record<string, {
            totalLeads: number;
            pipelineStatus: 'idle' | 'running' | 'completed' | 'failed';
            overallProgress: number;
            currentStage: string;
            byStage?: Record<string, number>;
            byTier?: Record<string, number>;
            averageScore?: number;
          }>>(`/api/campaigns/pipeline-status-batch?campaignIds=${encodeURIComponent(ids)}`);

          // Set pipeline statuses from batch response
          const newStatuses: Record<string, PipelineStatusResponse> = {};
          for (const [campaignId, status] of Object.entries(batchStatuses)) {
            if (status.pipelineStatus === 'running') {
              // Only start polling for campaigns that are actually running
              pollPipelineStatus(campaignId);
            } else {
              // FIX: For non-running campaigns, USE the byTier/byStage data the batch endpoint returns
              // Previously this was zeroing out leadsEnriched/leadsQualified/hotLeads/warmLeads/coldLeads.
              // CUMULATIVE stage counts: a lead that progressed past a stage
              // (enriched → qualified → contacted) must still count towards
              // that stage's total — the raw byStage map only counts the
              // CURRENT stage, so "qualified" showed 0 the moment outreach
              // moved a hot lead to "contacted".
              const cumulative = (stages: string[]) =>
                stages.reduce((n, s) => n + (status.byStage?.[s] || 0), 0);
              newStatuses[campaignId] = {
                campaignId,
                campaignName: activeCampaigns.find(c => c.id === campaignId)?.name || '',
                pipelineStatus: status.pipelineStatus,
                overallProgress: status.overallProgress,
                currentStage: status.currentStage,
                stages: {},
                summary: {
                  leadsFound: status.totalLeads,
                  leadsEnriched: cumulative(['enriched', 'qualified', 'contacted', 'engaged', 'negotiating', 'closed_won']),
                  leadsQualified: cumulative(['qualified', 'contacted', 'engaged', 'negotiating', 'closed_won']),
                  leadsContacted: cumulative(['contacted', 'engaged', 'negotiating', 'closed_won']),
                  hotLeads: status.byTier?.hot || 0,
                  warmLeads: status.byTier?.warm || 0,
                  coldLeads: status.byTier?.cold || 0,
                },
                errors: [],
              };
            }
          }
          if (Object.keys(newStatuses).length > 0) {
            setPipelineStatuses(prev => ({ ...prev, ...newStatuses }));
          }
        }
      } catch (batchError) {
        // Batch endpoint failure should not block the page
        console.warn('Batch pipeline status check failed, skipping:', batchError);
      }
    } catch (error) {
      console.error('Error loading campaigns:', error);
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
    }
  }

  // ============================================================
  // Pipeline Status Polling
  // ============================================================

  function pollPipelineStatus(campaignId: string) {
    // Don't start duplicate polling
    if (pollingRef.current.has(campaignId)) return;
    pollingRef.current.add(campaignId);

    // Safety: Stop polling after 5 minutes max regardless of status
    const MAX_POLL_DURATION = 5 * 60 * 1000;
    const pollStartTime = Date.now();
    let consecutiveErrors = 0;

    const fetchStatus = async () => {
      // Safety: Stop polling after max duration
      if (Date.now() - pollStartTime > MAX_POLL_DURATION) {
        console.warn(`[Polling] Max poll duration reached for campaign ${campaignId}, stopping`);
        stopPolling(campaignId);
        loadCampaigns();
        return;
      }

      try {
        const status = await safeFetchJSON<PipelineStatusResponse>(
          `/api/campaigns/${campaignId}/pipeline-status`
        );
        consecutiveErrors = 0; // Reset on success
        setPipelineStatuses(prev => ({
          ...prev,
          [campaignId]: status,
        }));

        // If pipeline is no longer running, stop polling and reload campaign data
        if (status.pipelineStatus === 'completed' || status.pipelineStatus === 'failed' || status.pipelineStatus === 'idle') {
          stopPolling(campaignId);
          // Reload campaigns to get updated lead counts
          loadCampaigns();
        }
      } catch (error) {
        consecutiveErrors++;
        console.error(`Error polling pipeline status for ${campaignId}:`, error);
        // After 5 consecutive errors, stop polling to prevent infinite retry
        if (consecutiveErrors > 5) {
          console.warn(`[Polling] Too many errors for campaign ${campaignId}, stopping`);
          stopPolling(campaignId);
        }
      }
    };

    // Fetch immediately
    fetchStatus();

    // Then poll every 5 seconds (increased from 3 to reduce server load)
    pollingTimersRef.current[campaignId] = setInterval(fetchStatus, 5000);
  }

  function stopPolling(campaignId: string) {
    pollingRef.current.delete(campaignId);
    if (pollingTimersRef.current[campaignId]) {
      clearInterval(pollingTimersRef.current[campaignId]);
      delete pollingTimersRef.current[campaignId];
    }
  }

  // Initial load — runs once on mount (declared after `loadCampaigns`; see
  // the ordering note above). Data loading on mount is the canonical use of
  // an effect; the set-state warning is a known pattern across this codebase
  // (see analytics-view, settings, admin pages) — suppressed here so the CI
  // ratchet stays at its locked baseline.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time data load; the setState calls inside loadCampaigns all follow awaits
    loadCampaigns();
    return () => {
      // Clean up all polling timers on unmount
      for (const timer of Object.values(pollingTimersRef.current)) {
        clearInterval(timer);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================
  // Campaign Creation
  // ============================================================

  const handleCreate = async () => {
    if (!formName.trim()) return;
    setFormCreating(true);
    try {
      const newCampaign = await safeFetchJSON<CampaignWithCounts & {
        pipeline?: { started: boolean; status: string; message: string }
      }>('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName,
          searchKeywords: formKeywords,
          description: formDesc,
          targetIndustry: formIndustry,
          targetLocation: formLocation,
          targetCompanySize: formSize,
          // autoRun defaults to false on the API — we trigger the new
          // 8-agent SSE pipeline from the CampaignDetailView instead.
          autoRun: false,
        }),
      });

      // Add the new campaign to the list
      setCampaigns((prev) => [newCampaign, ...prev]);
      setCreateOpen(false);
      resetForm();

      // Navigate the user directly to the new campaign's detail page
      // AND auto-start the 8-agent SSE pipeline on arrival. The button is
      // labeled "Create & Run Pipeline" — the user expects the pipeline
      // to start running immediately after creation, not just to land on
      // a static detail page.
      setSelectedCampaignId(newCampaign.id);
      setAutoRunPipelineOnSelect(true);
      setActiveView('campaign-detail');
      toast.success('Campaign created', {
        description: `Starting the 8-agent pipeline for "${newCampaign.name}"…`,
      });
    } catch (error) {
      console.error('Error creating campaign:', error);
      toast.error('Failed to create campaign', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    } finally {
      setFormCreating(false);
    }
  };

  // ============================================================
  // Run Pipeline (for existing campaigns)
  // ───────────────────────────────────────────────────────────
  // The "Start Pipeline" / "Re-Run Pipeline" buttons in the campaign
  // cards used to call POST /api/campaigns/[id]/run-pipeline (the legacy
  // detached 4-stage worker). That endpoint spawns a background process
  // and gives NO visible feedback to the user — so from the user's
  // perspective "nothing happens."
  //
  // The CORRECT pipeline is the 8-agent SSE orchestrator at POST
  // /api/campaigns/[id]/stream, which is wired into CampaignDetailView's
  // "Run Discovery Pipeline" button and shows the live Atlas→Scout→
  // Forge→Sage→Judge→Bard→Flow→Echo pipeline visualization.
  //
  // So instead of calling /run-pipeline, we navigate the user to the
  // campaign-detail view and set `autoRunPipelineOnSelect=true` in the
  // Zustand store. CampaignDetailView consumes that flag on mount and
  // kicks off the SSE pipeline automatically.
  // ============================================================

  const handleRunPipeline = (campaignId: string, campaignName: string) => {
    setSelectedCampaignId(campaignId);
    setAutoRunPipelineOnSelect(true);
    setActiveView('campaign-detail');
    toast.info('Starting 8-agent pipeline', {
      description: `"${campaignName}" — discovery + enrichment will run live.`,
    });
  };

  const resetForm = () => {
    setFormName('');
    setFormKeywords('');
    setFormDesc('');
    setFormIndustry('');
    setFormLocation('');
    setFormSize('');
  };

  const handleStatusChange = async (id: string, status: CampaignStatus) => {
    try {
      await fetch(`/api/campaigns/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      setCampaigns((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status } : c))
      );
    } catch (error) {
      console.error('Error updating campaign:', error);
    }
  };

  // ============================================================
  // Filtering
  // ============================================================

  const filteredCampaigns = campaigns.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.targetIndustry || '').toLowerCase().includes(search.toLowerCase()) ||
      (c.targetLocation || '').toLowerCase().includes(search.toLowerCase())
  );

  // ============================================================
  // Helpers
  // ============================================================

  const statusBadge = (status: string) => {
    const styles: Record<string, string> = {
      active: 'border-emerald-500/20 text-emerald-400 bg-emerald-500/5',
      paused: 'border-amber-500/20 text-amber-400 bg-amber-500/5',
      completed: 'border-cyan-500/20 text-cyan-400 bg-cyan-500/5',
      archived: 'border-gray-500/20 text-gray-500 dark:text-gray-400 bg-gray-500/5',
    };
    return styles[status] || styles.active;
  };

  const getStageLabel = (stageKey: string): string => {
    const stage = PIPELINE_STAGES.find(s => s.key === stageKey);
    return stage?.label || stageKey;
  };

  // ============================================================
  // Loading State
  // ============================================================

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-10 w-48 bg-secondary/30" />
          <Skeleton className="h-10 w-32 bg-secondary/30" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56 rounded-xl bg-secondary/30" />
          ))}
        </div>
      </div>
    );
  }

  // ============================================================
  // Render
  // ============================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Campaigns</h2>
          <p className="text-sm text-muted-foreground">
            Create campaigns and run the autonomous agent pipeline to discover, enrich, qualify, and outreach leads
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold gap-2 transition-all duration-200"
        >
          <Plus className="h-4 w-4" />
          New Campaign
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search campaigns..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 bg-secondary/30 border-border/40 focus:border-emerald-500/30"
        />
      </div>

      {/* Campaign Grid */}
      {filteredCampaigns.length === 0 ? (
        <div className="text-center py-16">
          <Target className="h-12 w-12 mx-auto text-muted-foreground/30" />
          <h3 className="mt-4 text-lg font-medium text-foreground/80">No campaigns yet</h3>
          <p className="text-sm text-muted-foreground">
            Create your first campaign — the agent pipeline will automatically discover and qualify leads
          </p>
          <Button
            className="mt-4 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold transition-all"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Create Campaign
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredCampaigns.map((campaign) => {
            const pipelineStatus = pipelineStatuses[campaign.id];
            const isPipelineRunning = pipelineStatus?.pipelineStatus === 'running';
            const isPipelineCompleted = pipelineStatus?.pipelineStatus === 'completed';
            const isPipelineFailed = pipelineStatus?.pipelineStatus === 'failed';
            // Use _count?.leads (actual Lead row count) as the most reliable source,
            // fall back to leadsFound / pipelineStatus summary
            const actualLeadCount = campaign._count?.leads ?? 0;
            const hasLeads = actualLeadCount > 0 || campaign.leadsFound > 0 || (pipelineStatus?.summary?.leadsFound || 0) > 0;

            // Use pipeline status summary if available, then _count?.leads, then campaign data
            const displayFound = pipelineStatus?.summary?.leadsFound ?? actualLeadCount ?? campaign.leadsFound;
            const displayQualified = pipelineStatus?.summary?.leadsQualified ?? campaign.leadsQualified;
            const displayContacted = pipelineStatus?.summary?.leadsContacted ?? campaign.leadsContacted;

            return (
              <Card
                key={campaign.id}
                className="card-premium border-border/30 relative overflow-hidden group cursor-pointer hover:border-cyan-500/40 hover:shadow-lg hover:shadow-cyan-500/5 transition-all"
                onClick={() => {
                  setSelectedCampaignId(campaign.id);
                  setActiveView('campaign-detail');
                }}
              >
                <div
                  className="absolute top-0 left-0 right-0 h-0.5"
                  style={{
                    backgroundColor: isPipelineRunning
                      ? '#06b6d4'
                      : isPipelineCompleted
                      ? '#10b981'
                      : isPipelineFailed
                      ? '#ef4444'
                      : hasLeads
                      ? '#10b981'
                      : '#6b7280',
                  }}
                />
                {isPipelineRunning && (
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-cyan-400 animate-pulse" />
                )}
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-sm truncate text-foreground/90">
                        {campaign.name}
                      </h3>
                      {campaign.description && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {campaign.description}
                        </p>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-popover border-border/60">
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCampaignId(campaign.id);
                            setActiveView('leads');
                          }}
                        >
                          <Eye className="h-3.5 w-3.5 mr-2" />
                          View Leads
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRunPipeline(campaign.id, campaign.name);
                          }}
                          disabled={isPipelineRunning}
                        >
                          <Zap className="h-3.5 w-3.5 mr-2" />
                          {hasLeads ? 'Re-Run Pipeline' : 'Start Pipeline'}
                        </DropdownMenuItem>
                        {campaign.status === 'active' && (
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusChange(campaign.id, 'paused');
                            }}
                          >
                            <Pause className="h-3.5 w-3.5 mr-2" />
                            Pause
                          </DropdownMenuItem>
                        )}
                        {campaign.status === 'paused' && (
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusChange(campaign.id, 'active');
                            }}
                          >
                            <Play className="h-3.5 w-3.5 mr-2" />
                            Resume
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStatusChange(campaign.id, 'archived');
                          }}
                        >
                          <Archive className="h-3.5 w-3.5 mr-2" />
                          Archive
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-3">
                    <Badge variant="outline" className={`text-[10px] ${statusBadge(campaign.status)}`}>
                      {campaign.status}
                    </Badge>
                    {campaign.targetIndustry && (
                      <Badge variant="outline" className="text-[10px] border-border/30 text-muted-foreground">
                        {campaign.targetIndustry}
                      </Badge>
                    )}
                    {campaign.targetLocation && (
                      <Badge variant="outline" className="text-[10px] border-border/30 text-muted-foreground">
                        {campaign.targetLocation}
                      </Badge>
                    )}
                  </div>

                  {/* Pipeline Progress — Running */}
                  {isPipelineRunning && pipelineStatus ? (
                    <div className="mt-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                        <span className="text-xs text-cyan-400 font-medium">
                          {pipelineStatus.currentStage
                            ? `${getStageLabel(pipelineStatus.currentStage)}...`
                            : 'Pipeline Running...'}
                        </span>
                        <span className="text-[10px] text-muted-foreground ml-auto">
                          {pipelineStatus.overallProgress}%
                        </span>
                      </div>
                      <Progress
                        value={pipelineStatus.overallProgress}
                        className="h-1.5 bg-secondary/40"
                      />
                      {/* Stage indicators */}
                      <div className="flex gap-1">
                        {PIPELINE_STAGES.map((stage) => {
                          const stageStatus = pipelineStatus.stages[stage.key];
                          const isRunning = stageStatus?.status === 'running';
                          const isDone = stageStatus?.status === 'completed';
                          const isFailed = stageStatus?.status === 'failed';
                          // 'stale' = a run that died mid-stage (old 'running'
                          // task past the staleness window); 'cancelled' =
                          // superseded by a newer run. Both render amber.
                          const isStale = stageStatus?.status === 'stale' || stageStatus?.status === 'cancelled';
                          return (
                            <div
                              key={stage.key}
                              className={`flex-1 h-1 rounded-full transition-all duration-300 ${
                                isDone
                                  ? 'bg-emerald-400'
                                  : isRunning
                                  ? 'bg-cyan-400 animate-pulse'
                                  : isFailed
                                  ? 'bg-red-400'
                                  : isStale
                                  ? 'bg-amber-400'
                                  : 'bg-secondary/30'
                              }`}
                              title={`${stage.label}: ${stageStatus?.status || 'pending'} (${stageStatus?.progress || 0}%)`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex justify-between text-[9px] text-muted-foreground">
                        {PIPELINE_STAGES.map((stage) => (
                          <span key={stage.key} className="flex-1 text-center">{stage.label}</span>
                        ))}
                      </div>
                    </div>
                  ) : !hasLeads ? (
                    <div className="mt-4">
                      <Button
                        size="sm"
                        className="w-full gap-2 bg-emerald-600/80 hover:bg-emerald-500 text-white text-xs h-8"
                        onClick={() => handleRunPipeline(campaign.id, campaign.name)}
                        disabled={isPipelineRunning}
                      >
                        <Zap className="h-3 w-3" />
                        Start Agent Pipeline
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Qualification Progress</span>
                        <span className="font-semibold text-foreground/80">
                          {displayFound > 0
                            ? Math.round((displayQualified / displayFound) * 100)
                            : 0}
                          %
                        </span>
                      </div>
                      <Progress
                        value={
                          displayFound > 0
                            ? Math.round((displayQualified / displayFound) * 100)
                            : 0
                        }
                        className="h-1.5 bg-secondary/40"
                      />
                    </div>
                  )}

                  {/* Pipeline Result Banner */}
                  {isPipelineCompleted && pipelineStatus && (
                    <div className="mt-3 rounded-md p-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                      <div className="flex items-center gap-1.5 font-medium text-[10px]">
                        <CheckCircle2 className="h-3 w-3" />
                        Pipeline Complete
                      </div>
                      <div className="mt-1 text-[10px] text-muted-foreground">
                        {pipelineStatus.summary.leadsFound} found → {pipelineStatus.summary.leadsEnriched} enriched → {pipelineStatus.summary.leadsQualified} qualified ({pipelineStatus.summary.hotLeads} hot)
                      </div>
                    </div>
                  )}

                  {/* Pipeline Error Banner */}
                  {isPipelineFailed && pipelineStatus && (
                    <div className="mt-3 rounded-md p-2 bg-red-500/10 border border-red-500/20 text-red-400">
                      <div className="flex items-center gap-1.5 font-medium text-[10px]">
                        <AlertCircle className="h-3 w-3" />
                        Pipeline Issues
                      </div>
                      {pipelineStatus.errors.length > 0 && (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {pipelineStatus.errors.map(e => e.error).filter(Boolean).join('; ')}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                    <div className="rounded-md bg-secondary/20 p-2">
                      <div className="text-sm font-bold text-foreground/90">
                        {displayFound}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Found</div>
                    </div>
                    <div className="rounded-md bg-secondary/20 p-2">
                      <div className="text-sm font-bold text-foreground/90">
                        {displayQualified}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Qualified</div>
                    </div>
                    <div className="rounded-md bg-secondary/20 p-2">
                      <div className="text-sm font-bold text-foreground/90">
                        {displayContacted}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Contacted</div>
                    </div>
                  </div>

                  {/* Re-run pipeline link for campaigns with existing leads */}
                  {hasLeads && !isPipelineRunning && (
                    <div className="mt-3 flex justify-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-[10px] text-muted-foreground hover:text-foreground gap-1 h-6"
                        onClick={() => handleRunPipeline(campaign.id, campaign.name)}
                      >
                        <RotateCw className="h-3 w-3" />
                        Re-run Pipeline
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Campaign Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg bg-card border-border/60">
          <DialogHeader>
            <DialogTitle className="text-foreground">Create New Campaign</DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              The agent pipeline will automatically run after creation: Discovery → Enrichment → Qualification → Outreach
            </p>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-foreground/80">Campaign Name *</Label>
              <Input
                placeholder="e.g., Accounting Firms in Dubai"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="bg-secondary/30 border-border/40 focus:border-emerald-500/30"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-foreground/80">Search Keywords</Label>
              <Input
                placeholder="e.g., saffron bulb suppliers, crocus sativus wholesale"
                value={formKeywords}
                onChange={(e) => setFormKeywords(e.target.value)}
                className="bg-secondary/30 border-border/40 focus:border-emerald-500/30"
              />
              <p className="text-[11px] text-muted-foreground">
                Main keywords the discovery agents will use to search the web. Leave empty to use the campaign name — results are filtered to match these keywords.
              </p>
            </div>
            <div className="space-y-2">
              <Label className="text-foreground/80">Description</Label>
              <Textarea
                placeholder="Describe the target audience and goals..."
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                rows={3}
                className="bg-secondary/30 border-border/40 focus:border-emerald-500/30 resize-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-foreground/80">Target Industry</Label>
                <Select value={formIndustry} onValueChange={setFormIndustry}>
                  <SelectTrigger className="bg-secondary/30 border-border/40">
                    <SelectValue placeholder="Select industry" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border/60">
                    {INDUSTRIES.map((ind) => (
                      <SelectItem key={ind} value={ind}>
                        {ind}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-foreground/80">Target Location</Label>
                <Select value={formLocation} onValueChange={setFormLocation}>
                  <SelectTrigger className="bg-secondary/30 border-border/40">
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border/60">
                    {LOCATIONS.map((loc) => (
                      <SelectItem key={loc} value={loc}>
                        {loc}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-foreground/80">Company Size</Label>
              <Select value={formSize} onValueChange={setFormSize}>
                <SelectTrigger className="bg-secondary/30 border-border/40">
                  <SelectValue placeholder="Select company size" />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border/60">
                  {COMPANY_SIZES.map((size) => (
                    <SelectItem key={size} value={size}>
                      {size} employees
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} className="border-border/40">
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!formName.trim() || formCreating}
              className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold transition-all gap-2"
            >
              {formCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Campaign...
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4" />
                  Create & Run Pipeline
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Campaign Detail Dialog */}
      <Dialog open={!!detailCampaign} onOpenChange={() => setDetailCampaign(null)}>
        <DialogContent className="sm:max-w-lg bg-card border-border/60">
          {detailCampaign && (
            <>
              <DialogHeader>
                <DialogTitle className="text-foreground">{detailCampaign.name}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                {detailCampaign.description && (
                  <p className="text-sm text-muted-foreground">
                    {detailCampaign.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className={statusBadge(detailCampaign.status)}>
                    {detailCampaign.status}
                  </Badge>
                  {detailCampaign.searchKeywords && (
                    <Badge variant="outline" className="border-emerald-500/30 text-emerald-400 bg-emerald-500/5">{detailCampaign.searchKeywords}</Badge>
                  )}
                  {detailCampaign.targetIndustry && (
                    <Badge variant="outline" className="border-border/30 text-muted-foreground">{detailCampaign.targetIndustry}</Badge>
                  )}
                  {detailCampaign.targetLocation && (
                    <Badge variant="outline" className="border-border/30 text-muted-foreground">{detailCampaign.targetLocation}</Badge>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  {[
                    { value: detailCampaign.leadsFound, label: 'Found' },
                    { value: detailCampaign.leadsQualified, label: 'Qualified' },
                    { value: detailCampaign.leadsContacted, label: 'Contacted' },
                    { value: detailCampaign.leadsResponded, label: 'Responded' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg bg-secondary/20 p-3">
                      <div className="text-xl font-bold text-foreground/90">{item.value}</div>
                      <div className="text-xs text-muted-foreground">{item.label}</div>
                    </div>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground">
                  Created {new Date(detailCampaign.createdAt).toLocaleDateString()} • Last updated{' '}
                  {new Date(detailCampaign.updatedAt).toLocaleDateString()}
                </div>

                {/* AI Campaign Brief */}
                <div className="pt-2 border-t border-border/30">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-violet-400" />
                      <span className="text-sm font-semibold text-foreground/90">AI Campaign Brief</span>
                      <Badge variant="outline" className="text-[9px] border-violet-500/20 text-violet-400 bg-violet-500/5">glm-4.6v-flash</Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1.5 text-[10px] text-violet-400 hover:text-violet-400 hover:bg-violet-500/10"
                      onClick={() => generateAIBrief(detailCampaign.id)}
                      disabled={aiBriefLoading}
                    >
                      {aiBriefLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                      {aiBrief ? 'Regenerate' : 'Generate'}
                    </Button>
                  </div>

                  {aiBriefError ? (
                    <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-400">
                      {aiBriefError}
                    </div>
                  ) : aiBriefLoading && !aiBrief ? (
                    <div className="rounded-lg border border-violet-500/10 bg-violet-500/5 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 text-violet-400 animate-spin" />
                        <span className="text-xs text-muted-foreground">AI is analyzing this campaign...</span>
                      </div>
                    </div>
                  ) : aiBrief ? (
                    <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3 space-y-3 text-xs">
                      {typeof aiBrief.targetSegmentAnalysis === 'string' && aiBrief.targetSegmentAnalysis && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-violet-400 mb-1">Target Segment</div>
                          <p className="text-foreground/90 leading-relaxed">{aiBrief.targetSegmentAnalysis}</p>
                        </div>
                      )}
                      {Array.isArray(aiBrief.recommendedOutreachAngles) && aiBrief.recommendedOutreachAngles.length > 0 && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-violet-400 mb-1">Outreach Angles</div>
                          <ul className="space-y-1">
                            {(aiBrief.recommendedOutreachAngles as Array<Record<string, string>>).map((a, i) => (
                              <li key={i} className="text-foreground/80">
                                <span className="font-medium">{a.angle}</span>
                                <span className="text-muted-foreground"> — {a.rationale}</span>
                                <Badge variant="outline" className="ml-2 text-[8px] capitalize">{a.priority}</Badge>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {Array.isArray(aiBrief.topLeadsToPrioritize) && aiBrief.topLeadsToPrioritize.length > 0 && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-violet-400 mb-1">Top Leads to Prioritize</div>
                          <ul className="space-y-1">
                            {(aiBrief.topLeadsToPrioritize as Array<Record<string, string>>).slice(0, 5).map((l, i) => (
                              <li key={i} className="text-foreground/80">
                                <span className="font-medium">{l.company}</span>
                                <span className="text-muted-foreground"> — {l.reason}</span>
                                <div className="text-[10px] text-violet-400 italic">→ {l.recommendedAction}</div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {Array.isArray(aiBrief.suggestedNextSteps) && aiBrief.suggestedNextSteps.length > 0 && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-violet-400 mb-1">Next Steps</div>
                          <ul className="space-y-1">
                            {(aiBrief.suggestedNextSteps as string[]).map((s, i) => (
                              <li key={i} className="text-foreground/80 flex gap-1.5">
                                <span className="text-violet-400">{i + 1}.</span>
                                {s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {typeof aiBrief.projectedOutcome === 'string' && aiBrief.projectedOutcome && (
                        <div className="pt-2 border-t border-border/20">
                          <div className="text-[10px] uppercase tracking-wider text-emerald-400 mb-1">Projected Outcome</div>
                          <p className="text-foreground/90 italic">{aiBrief.projectedOutcome}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border/30 bg-secondary/10 p-3 text-center">
                      <p className="text-xs text-muted-foreground mb-2">
                        Generate an AI-powered brief with outreach angles, top leads to prioritize, and next steps
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-[10px] border-violet-500/20 text-violet-400 hover:bg-violet-500/10 hover:text-violet-400"
                        onClick={() => generateAIBrief(detailCampaign.id)}
                      >
                        <Sparkles className="h-3 w-3" />
                        Generate AI Brief
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedCampaignId(detailCampaign.id);
                    setActiveView('leads');
                    setDetailCampaign(null);
                  }}
                  className="border-border/40"
                >
                  View Leads
                </Button>
                <Button
                  className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold gap-2"
                  onClick={() => {
                    handleRunPipeline(detailCampaign.id, detailCampaign.name);
                    setDetailCampaign(null);
                  }}
                  disabled={pipelineStatuses[detailCampaign.id]?.pipelineStatus === 'running'}
                >
                  {pipelineStatuses[detailCampaign.id]?.pipelineStatus === 'running' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Zap className="h-4 w-4" />
                  )}
                  {detailCampaign.leadsFound > 0 ? 'Re-Run Pipeline' : 'Start Pipeline'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
