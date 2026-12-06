#!/usr/bin/env python3
"""Audit all leads for enrichment-pipeline data corruption.

Checks:
1. hqAddress that does not reference the lead's city (wrong-entity writes,
   e.g. a global parent's London HQ on a Dubai regional entity)
2. Literal 'null'/'n/a'/'unknown' strings stored in fillable fields
3. Stored composite (leadScore) inconsistent with the canonical formula
   from the stored dimension columns
4. dataCompleteness inconsistent with the canonical field-set computation
"""
import re
import sqlite3
import sys

DB = '/home/z/my-project/db/custom.db'

FILLABLE = ['industry','subIndustry','website','hqAddress','city','stateProvince','country','postalCode',
            'phoneMain','generalEmail','supportEmail','ceoName','ceoEmail','keyContactName','keyContactTitle',
            'keyContactEmail','employeeCount','revenueEstimate','foundingYear','ownershipType','linkedinUrl',
            'techStack','naicsCode','sicCode','legalName','twitterHandle','facebookPage']

# Canonical computeDataCompleteness field groups (src/lib/leads/scoring.ts — exact)
COMPLETENESS_GROUPS = {
    'identity': ['industry', 'website', 'city', 'country'],
    'reach':    ['phoneMain', 'generalEmail', 'keyContactEmail'],
    'people':   ['keyContactName', 'keyContactTitle', 'ceoName'],
    'firmographics': ['employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType'],
    'digital':  ['linkedinUrl', 'techStack'],
}
WEIGHTS = {'identity': 0.20, 'reach': 0.30, 'people': 0.25, 'firmographics': 0.15, 'digital': 0.10}

def is_empty(v):
    if v is None or v == '':
        return True
    return bool(re.match(r'^(null|none|n/a|nan|unknown|not available|not found|-)$', str(v).strip(), re.I))

def canonical_completeness(d):
    total = 0.0
    for group, fields in COMPLETENESS_GROUPS.items():
        filled = sum(1 for f in fields if not is_empty(d.get(f)))
        total += (filled / len(fields)) * WEIGHTS[group]
    return round(total * 100)

def clamp(v):
    try:
        v = int(v)
    except (TypeError, ValueError):
        return 0
    return max(0, min(100, v))

def composite(d):
    return round(clamp(d.get('firmographicScore')) * .25 + clamp(d.get('intentScore')) * .22 +
                 clamp(d.get('reachabilityScore')) * .20 + clamp(d.get('strategicScore')) * .20 +
                 canonical_completeness(d) * .13)

def tier_for(score):
    if score >= 88: return 'super_hot'
    if score >= 70: return 'hot'
    if score >= 45: return 'warm'
    if score >= 25: return 'cold'
    return 'unqualified'

def norm_city(s):
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z\s]', '', str(s or '').lower())).strip()

def main():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    rows = conn.execute('SELECT * FROM Lead').fetchall()
    issues = []
    for r in rows:
        d = dict(r)
        name = d.get('companyName', '?')
        lid = d['id'][:12]

        # 1. wrong-entity hqAddress
        city = norm_city(d.get('city'))
        hq = str(d.get('hqAddress') or '')
        if hq and city and len(city) > 2:
            hq_norm = norm_city(hq)
            if city not in hq_norm:
                issues.append((lid, name, 'HQ_MISMATCH', f'city={d.get("city")!r} but hqAddress={hq[:60]!r}'))

        # 2. literal junk strings in fillable fields
        for f in FILLABLE:
            v = d.get(f)
            if isinstance(v, str) and re.match(r'^(null|none|n/a|nan|unknown|not available|not found|-)$', v.strip(), re.I):
                issues.append((lid, name, 'JUNK_VALUE', f'{f}={v!r}'))

        # 3. composite inconsistency
        expected_score = composite(d)
        stored_score = d.get('leadScore')
        if stored_score is not None and abs(int(stored_score) - expected_score) > 2:
            issues.append((lid, name, 'SCORE_MISMATCH',
                           f'stored={stored_score} expected={expected_score} '
                           f'(dims {d.get("firmographicScore")}/{d.get("intentScore")}/{d.get("reachabilityScore")}/{d.get("strategicScore")}, compl {canonical_completeness(d)})'))

        # 4. completeness inconsistency
        expected_compl = canonical_completeness(d)
        stored_compl = d.get('dataCompleteness')
        if stored_compl is not None and abs(int(stored_compl) - expected_compl) > 2:
            issues.append((lid, name, 'COMPL_MISMATCH', f'stored={stored_compl} expected={expected_compl}'))

        # 5. tier mismatch with score
        if stored_score is not None:
            expected_tier = tier_for(int(stored_score))
            if d.get('leadTier') and d.get('leadTier') != expected_tier:
                issues.append((lid, name, 'TIER_MISMATCH', f'tier={d.get("leadTier")} but score={stored_score} → {expected_tier}'))

    print(f'{len(rows)} leads audited, {len(issues)} issues found:')
    for lid, name, kind, detail in issues:
        print(f'  [{kind}] {name} ({lid}): {detail}')

if __name__ == '__main__':
    main()
