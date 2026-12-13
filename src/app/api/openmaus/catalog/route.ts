/**
 * /api/openmaus/catalog — the OpenMausBot superpowers available to Lead-Reach
 *
 * GET: capabilities manifest, the embedded skill catalog (with scan
 * warnings and fitted agents), and any team packages already installed
 * from the platform.
 */
import { NextResponse } from 'next/server';

import { OPENMAUS_CAPABILITIES, OPENMAUS_UPSTREAM, vendoredSkillCatalog } from '@/lib/openmaus';
import { listInstalledPackageAgents } from '@/lib/openmaus/team-install';

export async function GET() {
  try {
    const skills = vendoredSkillCatalog();
    let installedAgents: Awaited<ReturnType<typeof listInstalledPackageAgents>> = [];
    try {
      installedAgents = await listInstalledPackageAgents();
    } catch {
      // DB not reachable — the static catalog still serves.
    }
    return NextResponse.json({
      upstream: OPENMAUS_UPSTREAM,
      capabilities: OPENMAUS_CAPABILITIES,
      skills: {
        count: skills.length,
        items: skills,
      },
      installedPackageAgents: installedAgents,
    });
  } catch (error) {
    console.error('[openmaus:catalog] GET error:', error);
    return NextResponse.json({ error: 'Failed to build OpenMausBot catalog' }, { status: 500 });
  }
}
