/**
 * /api/openmaus/skills/sync — sync the vendored OpenMausBot built-in skills
 * into the platform's AgentSkill registry (idempotent; skill-fit ranking
 * decides which workforce agents carry which skill).
 *
 * POST {} — run the sync.
 */
import { NextResponse } from 'next/server';

import { syncVendoredSkills } from '@/lib/openmaus/skill-sync';

export async function POST() {
  try {
    const results = await syncVendoredSkills();
    const installed = results.filter((r) => r.installed);
    const failed = results.filter((r) => !r.installed);
    const warnings = [...new Set(installed.flatMap((r) => r.warnings))];
    return NextResponse.json({
      ok: failed.length === 0,
      installed: installed.length,
      failed: failed.length,
      warnings,
      results: results.map((r) => ({ name: r.name, installed: r.installed, assignedTo: r.assignedTo, error: r.error })),
    });
  } catch (error) {
    console.error('[openmaus:skills/sync] POST error:', error);
    return NextResponse.json({ error: 'Skill sync failed' }, { status: 500 });
  }
}
