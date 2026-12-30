import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { buildICP, scoreLeadAgainstICP, type ICPCriteria } from '@/lib/agents/icp-builder';

// ============================================================
// GET — List all ICP profiles
// ============================================================
export async function GET() {
  try {
    const profiles = await db.iCPProfile.findMany({
      orderBy: { updatedAt: 'desc' },
    });

    // Parse JSON fields back into arrays
    const parsed = profiles.map((p) => ({
      ...p,
      industries: safeParseJSON<string[]>(p.industries) || [],
      companySizes: safeParseJSON<string[]>(p.companySizes) || [],
      locations: safeParseJSON<string[]>(p.locations) || [],
      requiredTech: safeParseJSON<string[]>(p.requiredTech) || [],
      preferredTech: safeParseJSON<string[]>(p.preferredTech) || [],
      values: safeParseJSON<string[]>(p.values) || [],
      challenges: safeParseJSON<string[]>(p.challenges) || [],
      goals: safeParseJSON<string[]>(p.goals) || [],
      cultureTypes: safeParseJSON<string[]>(p.cultureTypes) || [],
      buyingSignals: safeParseJSON<string[]>(p.buyingSignals) || [],
      engagementPatterns: safeParseJSON<string[]>(p.engagementPatterns) || [],
      triggerEvents: safeParseJSON<string[]>(p.triggerEvents) || [],
      expansionSignals: safeParseJSON<string[]>(p.expansionSignals) || [],
      complianceNeeds: safeParseJSON<string[]>(p.complianceNeeds) || [],
      criteria: safeParseJSON<Record<string, unknown>>(p.criteria) || {},
    }));

    return NextResponse.json({ profiles: parsed });
  } catch (error) {
    console.error('Error listing ICP profiles:', error);
    return NextResponse.json({ error: 'Failed to list ICP profiles' }, { status: 500 });
  }
}

// ============================================================
// POST — Create or update an ICP profile
// ============================================================
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, id, profile, lead, icp } = body;

    // ---- Build ICP from criteria ----
    if (action === 'build') {
      if (!profile?.name) {
        return NextResponse.json({ error: 'Profile name is required' }, { status: 400 });
      }
      const built = buildICP(profile as ICPCriteria);
      return NextResponse.json({ icp: built }, { status: 201 });
    }

    // ---- Score a lead against an ICP ----
    if (action === 'score') {
      if (!lead || !icp) {
        return NextResponse.json({ error: 'lead and icp are required for score action' }, { status: 400 });
      }
      // Normalize the caller-supplied ICP through buildICP so every
      // dimension exists with safe defaults — prevents TypeErrors (500)
      // when callers pass a partial ICP (e.g. only name + industry).
      const normalized = buildICP(icp as ICPCriteria);
      const result = scoreLeadAgainstICP(lead, normalized);
      return NextResponse.json({ score: result });
    }

    // ---- Save (create or update) an ICP profile ----
    if (action === 'save') {
      if (!profile?.name) {
        return NextResponse.json({ error: 'Profile name is required' }, { status: 400 });
      }

      const data = icpProfileToData(profile);

      let saved;
      if (id) {
        saved = await db.iCPProfile.update({ where: { id }, data });
      } else {
        saved = await db.iCPProfile.create({ data });
      }

      return NextResponse.json({ profile: saved, id: saved.id }, { status: id ? 200 : 201 });
    }

    // ---- Delete an ICP profile ----
    if (action === 'delete') {
      if (!id) {
        return NextResponse.json({ error: 'id is required for delete action' }, { status: 400 });
      }
      await db.iCPProfile.delete({ where: { id } });
      return NextResponse.json({ success: true });
    }

    // ---- Build ICP from existing leads (Leads → ICP Builder flow) ----
    // Aggregates the highest-scoring leads (hot tiers / advanced stages)
    // and derives a SAVED ICP profile from the patterns they share, so the
    // ICP Builder can start from what the Leads tool already knows.
    if (action === 'from_leads') {
      const leads = await db.lead.findMany({
        where: {
          OR: [
            { leadTier: { in: ['super_hot', 'hot'] } },
            { stage: { in: ['qualified', 'enriched', 'contacted'] } },
          ],
        },
        orderBy: [{ leadScore: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      });
      if (leads.length === 0) {
        return NextResponse.json(
          { success: false, error: 'No qualified leads to analyze yet — run discovery or enrich some leads first (tier hot/super-hot, or stage qualified and beyond).' },
          { status: 400 },
        );
      }

      const tally = (values: Array<string | null | undefined>) => {
        const counts = new Map<string, number>();
        for (const v of values) {
          if (!v) continue;
          for (const part of String(v).split(/[,;|]/)) {
            const t = part.trim();
            if (t.length > 1) counts.set(t, (counts.get(t) || 0) + 1);
          }
        }
        return [...counts.entries()]
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count);
      };
      const top = (list: Array<{ name: string; count: number }>, n: number, minCount: number) =>
        list.filter((x) => x.count >= minCount).slice(0, n).map((x) => x.name);

      const industries = tally(leads.map((l) => l.industry));
      const locations = tally(leads.map((l) => l.country));
      const tech = tally(leads.map((l) => l.techStack));
      const sizes = tally(leads.map((l) => l.employeeCount));

      const profile = {
        name: `ICP from Leads (${leads.length} companies)`,
        description:
          `Derived automatically from the ${leads.length} highest-scoring leads. ` +
          `Dominant patterns: ${industries.slice(0, 3).map((i) => i.name).join(', ') || 'n/a'}` +
          `${locations.length > 0 ? ` in ${locations[0].name}` : ''}.`,
        firmographic: {
          industries: top(industries, 5, 2),
          companySizes: top(sizes, 4, 1),
          locations: top(locations, 4, 2),
        },
        technographic: { requiredTech: top(tech, 5, 2) },
        psychographic: {},
        behavioral: {},
        situational: {},
        economic: {},
      };

      const saved = await db.iCPProfile.create({ data: icpProfileToData(profile) });
      return NextResponse.json({
        success: true,
        id: saved.id,
        profile: {
          ...saved,
          industries: safeParseJSON<string[]>(saved.industries) || [],
          companySizes: safeParseJSON<string[]>(saved.companySizes) || [],
          locations: safeParseJSON<string[]>(saved.locations) || [],
          requiredTech: safeParseJSON<string[]>(saved.requiredTech) || [],
          preferredTech: safeParseJSON<string[]>(saved.preferredTech) || [],
          criteria: safeParseJSON<Record<string, unknown>>(saved.criteria) || {},
        },
        message: `Built "ICP from Leads" from ${leads.length} leads`,
      }, { status: 201 });
    }

    return NextResponse.json({ error: `Unknown action: ${action}. Use "build", "score", "save", "from_leads", or "delete"` }, { status: 400 });
  } catch (error) {
    console.error('Error processing ICP request:', error);
    return NextResponse.json({ error: 'Failed to process ICP request' }, { status: 500 });
  }
}

// ============================================================
// Helpers
// ============================================================

/**
 * Map a nested ICP profile (firmographic/technographic/… shape) to the
 * flattened ICPProfile row Prisma expects (JSON-stringified arrays).
 * Shared by the "save" and "from_leads" actions.
 */
function icpProfileToData(profile: Record<string, any>): Prisma.ICPProfileUncheckedCreateInput {
  return {
    name: profile.name,
    description: profile.description || null,
    industries: JSON.stringify(profile.firmographic?.industries || []),
    companySizes: JSON.stringify(profile.firmographic?.companySizes || []),
    locations: JSON.stringify(profile.firmographic?.locations || []),
    revenueRange: profile.firmographic?.revenueRange || null,
    requiredTech: JSON.stringify(profile.technographic?.requiredTech || []),
    preferredTech: JSON.stringify(profile.technographic?.preferredTech || []),
    techSophisticationLevel: profile.technographic?.techSophisticationLevel || 'medium',
    digitalMaturityScore: profile.technographic?.digitalMaturityScore || 50,
    values: JSON.stringify(profile.psychographic?.values || []),
    challenges: JSON.stringify(profile.psychographic?.challenges || []),
    goals: JSON.stringify(profile.psychographic?.goals || []),
    cultureTypes: JSON.stringify(profile.psychographic?.cultureTypes || []),
    buyingSignals: JSON.stringify(profile.behavioral?.buyingSignals || []),
    engagementPatterns: JSON.stringify(profile.behavioral?.engagementPatterns || []),
    triggerEvents: JSON.stringify(profile.situational?.triggerEvents || []),
    expansionSignals: JSON.stringify(profile.situational?.expansionSignals || []),
    complianceNeeds: JSON.stringify(profile.situational?.complianceNeeds || []),
    budgetRange: profile.economic?.budgetRange || null,
    decisionTimeline: profile.economic?.decisionTimeline || null,
    priceSensitivity: profile.economic?.priceSensitivity || 'medium',
    lifetimeValuePotential: profile.economic?.lifetimeValuePotential || 'medium',
    criteria: JSON.stringify(profile.criteria || {}),
  };
}

function safeParseJSON<T>(value: string | null | undefined): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}
