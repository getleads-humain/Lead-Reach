#!/usr/bin/env python3
"""Repair the Deloitte Middle East lead corrupted by the (pre-fix)
orchestrator pipeline run on 2026-12-07:

1. hqAddress = "2 New Street Square, London..." — the GLOBAL parent's HQ,
   written by the unguarded processWebEnrich (Deloitte ME is in Dubai).
   -> NULL it so the fixed pipeline can re-find the real regional address.
2. techStack = "SAP, Oracle, Microsoft Dynamics..." — produced by the
   "Never return null — always estimate" invention prompt, not by research.
   -> NULL it.
3. Dimension scores 65/60/75/80 were FORCE-OVERWRITTEN (no monotonic
   merge) from the researched values 98/85/82/95, dropping the composite
   90 (super_hot) -> 64. -> Restore the researched dimensions; the
   composite/tier/completeness are then recomputed canonically.
"""
import sqlite3

DB = '/home/z/my-project/db/custom.db'
COMPANY = 'Deloitte Middle East'

# Researched dimension scores (original discovery/seed values, destroyed
# by the pre-merge orchestrator write)
DIMS = dict(firmographicScore=98, intentScore=85, reachabilityScore=82, strategicScore=95)

WEIGHTS = dict(firmographic=.25, intent=.22, reachability=.20, strategic=.20, completeness=.13)

def main():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    lead = dict(conn.execute("SELECT * FROM Lead WHERE companyName = ?", (COMPANY,)).fetchone())

    # 1+2: null the fabricated fields
    lead['hqAddress'] = None
    lead['techStack'] = None

    # 3: restore researched dims
    lead.update(DIMS)

    # Canonical completeness (src/lib/leads/scoring.ts groups — exact)
    groups = {
        'identity': (['industry', 'website', 'city', 'country'], 0.20),
        'reach': (['phoneMain', 'generalEmail', 'keyContactEmail'], 0.30),
        'people': (['keyContactName', 'keyContactTitle', 'ceoName'], 0.25),
        'firmographics': (['employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType'], 0.15),
        'digital': (['linkedinUrl', 'techStack'], 0.10),
    }
    import re
    def empty(v):
        if v is None or v == '':
            return True
        return bool(re.match(r'^(null|none|n/a|nan|unknown|not available|not found|-)$', str(v).strip(), re.I))
    total = 0.0
    for gname, (fields, w) in groups.items():
        filled = sum(1 for f in fields if lead.get(f) not in ('[]',) and not empty(lead.get(f)))
        total += (filled / len(fields)) * w
        print(f'  {gname}: {filled}/{len(fields)} filled')
    completeness = round(total * 100)

    score = round(lead['firmographicScore'] * WEIGHTS['firmographic'] +
                  lead['intentScore'] * WEIGHTS['intent'] +
                  lead['reachabilityScore'] * WEIGHTS['reachability'] +
                  lead['strategicScore'] * WEIGHTS['strategic'] +
                  completeness * WEIGHTS['completeness'])
    tier = 'super_hot' if score >= 88 else 'hot' if score >= 70 else 'warm' if score >= 45 else 'cold' if score >= 25 else 'unqualified'

    conn.execute(
        """UPDATE Lead SET hqAddress=NULL, techStack=NULL,
           firmographicScore=?, intentScore=?, reachabilityScore=?, strategicScore=?,
           dataCompleteness=?, leadScore=?, leadTier=? WHERE companyName=?""",
        (lead['firmographicScore'], lead['intentScore'], lead['reachabilityScore'],
         lead['strategicScore'], completeness, score, tier, COMPANY),
    )
    conn.commit()
    print(f'Repaired {COMPANY}: dims {lead["firmographicScore"]}/{lead["intentScore"]}/{lead["reachabilityScore"]}/{lead["strategicScore"]}, '
          f'completeness {completeness}, score {score} ({tier}), hqAddress+techStack nulled')

if __name__ == '__main__':
    main()
