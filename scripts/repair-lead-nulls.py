#!/usr/bin/env python3
"""One-time data repair: convert literal 'null'/'n/a'/'unknown' strings that
LLM passes wrote into real NULLs, then recompute dataCompleteness / leadScore /
leadTier using the platform's canonical formulas (src/lib/leads/scoring.ts)."""
import re
import sqlite3

db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row

FILLABLE = [
    'industry', 'subIndustry', 'website', 'hqAddress', 'city', 'stateProvince',
    'country', 'postalCode', 'phoneMain', 'generalEmail', 'supportEmail',
    'ceoName', 'ceoEmail', 'keyContactName', 'keyContactTitle', 'keyContactEmail',
    'linkedinPersonUrl', 'employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType',
    'linkedinUrl', 'techStack', 'naicsCode', 'sicCode',
    'legalName', 'twitterHandle', 'facebookPage',
]
BAD = re.compile(r'^(null|none|n/a|nan|unknown|not available|not found|-)$', re.I)

COMPLETENESS_GROUPS = [
    (0.20, ['industry', 'website', 'city', 'country']),
    (0.30, ['phoneMain', 'generalEmail', 'keyContactEmail']),
    (0.25, ['keyContactName', 'keyContactTitle', 'ceoName']),
    (0.15, ['employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType']),
    (0.10, ['linkedinUrl', 'techStack']),
]
WEIGHTS = {'firmographic': 0.25, 'intent': 0.22, 'reach': 0.20, 'strategic': 0.20, 'data': 0.13}

def clamp(v):
    try:
        v = int(v or 0)
    except (TypeError, ValueError):
        v = 0
    return max(0, min(100, v))

def eff_empty(v):
    return v is None or v == '' or (isinstance(v, str) and BAD.match(v.strip()) is not None)

def completeness(row):
    total = 0.0
    for weight, fields in COMPLETENESS_GROUPS:
        filled = sum(1 for f in fields if row[f] != '[]' and not eff_empty(row[f]))
        total += (filled / len(fields)) * weight
    return round(total * 100)

def tier_for(score):
    if score >= 88: return 'super_hot'
    if score >= 70: return 'hot'
    if score >= 45: return 'warm'
    if score >= 25: return 'cold'
    return 'unqualified'

rows = db.execute('SELECT * FROM Lead').fetchall()
fixed_strings = 0
recomputed = 0
for row in rows:
    # 1. Literal-null strings → real NULL
    sets, params = [], []
    for f in FILLABLE:
        v = row[f]
        if isinstance(v, str) and BAD.match(v.strip()):
            sets.append(f'{f} = NULL')
            fixed_strings += 1
    if sets:
        db.execute(f"UPDATE Lead SET {', '.join(sets)} WHERE id = ?", (row['id'],))
    # 2. Recompute derived scores from the (possibly repaired) values
    r2 = dict(db.execute('SELECT * FROM Lead WHERE id = ?', (row['id'],)).fetchone())
    dc = completeness(r2)
    score = round(clamp(r2['firmographicScore']) * WEIGHTS['firmographic']
                  + clamp(r2['intentScore']) * WEIGHTS['intent']
                  + clamp(r2['reachabilityScore']) * WEIGHTS['reach']
                  + clamp(r2['strategicScore']) * WEIGHTS['strategic']
                  + dc * WEIGHTS['data'])
    tier = tier_for(score)
    if (dc, score, tier) != (r2['dataCompleteness'], r2['leadScore'], r2['leadTier']):
        db.execute('UPDATE Lead SET dataCompleteness = ?, leadScore = ?, leadTier = ? WHERE id = ?',
                   (dc, score, tier, row['id']))
        recomputed += 1

db.commit()
print(f'repaired {fixed_strings} literal-null strings across {len(rows)} leads')
print(f'recomputed derived scores for {recomputed} leads')
for r in db.execute("SELECT companyName, leadScore, leadTier, dataCompleteness FROM Lead ORDER BY leadScore DESC LIMIT 8"):
    print(f"  {r['companyName'][:28]:30} score={r['leadScore']:3} tier={r['leadTier']:10} dc={r['dataCompleteness']}%")
