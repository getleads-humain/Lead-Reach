/**
 * Unit tests for src/lib/campaign-query.ts
 * Uses the REAL campaign + junk-lead cases observed in the production DB.
 */
import {
  buildDiscoveryQuery,
  buildSubjectProfile,
  generateQueryVariations,
  isGenericCampaignName,
  isRelevantSearchResult,
  resolveSearchSubject,
} from '../src/lib/campaign-query';

let pass = 0;
let fail = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}\n          expected: ${JSON.stringify(expected)}\n          actual:   ${JSON.stringify(actual)}`); }
}

console.log('── 1. Generic campaign-name detection ──');
check('Task23 Test Campaign is generic', isGenericCampaignName('Task23 Test Campaign'), true);
check('Q1 Outreach is generic', isGenericCampaignName('Q1 Outreach'), true);
check('New Campaign is generic', isGenericCampaignName('New Campaign'), true);
check('Saffron Bulb Suppliers is specific', isGenericCampaignName('Saffron Bulb Suppliers - High Yield Indoor Vertical Farming'), false);
check('Accounting Firms in Dubai is specific', isGenericCampaignName('Accounting Firms in Dubai'), false);
check('Craft Breweries is specific', isGenericCampaignName('Craft Breweries'), false);

console.log('── 2. Subject resolution (main keywords priority) ──');
const saffronCampaign = {
  name: 'Saffron Bulb Suppliers - High Yield Indoor Vertical Farming',
  targetIndustry: 'Agriculture',
  targetLocation: null,
};
check('specific name wins over broad industry', resolveSearchSubject(saffronCampaign), saffronCampaign.name);
check('explicit searchKeywords beat name', resolveSearchSubject({ ...saffronCampaign, searchKeywords: 'crocus sativus bulb wholesale' }), 'crocus sativus bulb wholesale');
check('generic name falls back to industry', resolveSearchSubject({ name: 'Task23 Test Campaign', targetIndustry: 'Cafes' }), 'Cafes');
check('generic name, no industry → name', resolveSearchSubject({ name: 'Test Campaign', targetIndustry: null }), 'Test Campaign');

console.log('── 3. Discovery query building ──');
check('industry is NOT used over name', buildDiscoveryQuery(saffronCampaign), 'Saffron Bulb Suppliers - High Yield Indoor Vertical Farming');
check('no duplicate location append', buildDiscoveryQuery({ name: 'Accounting Firms in Dubai', targetIndustry: 'Accounting', targetLocation: 'Dubai, UAE' }), 'Accounting Firms in Dubai');
check('location appended when missing', buildDiscoveryQuery({ name: 'Vegan Bakeries', targetIndustry: 'Food & Beverage', targetLocation: 'Austin, TX' }), 'Vegan Bakeries in Austin, TX');
check('generic name + industry + location', buildDiscoveryQuery({ name: 'Task23 Test Campaign', targetIndustry: 'Cafes', targetLocation: 'Austin, TX' }), 'Cafes in Austin, TX');
check('keywords drive the query', buildDiscoveryQuery({ name: 'Q1 Saffron Push', searchKeywords: 'saffron bulb suppliers', targetIndustry: 'Agriculture', targetLocation: 'Amsterdam, Netherlands' }), 'saffron bulb suppliers in Amsterdam, Netherlands');

console.log('── 4. Query variations use the subject core ──');
const variations = generateQueryVariations('Saffron Bulb Suppliers - High Yield Indoor Vertical Farming', saffronCampaign);
check('variations built from name (not industry)', variations.includes('list of Saffron Bulb Suppliers'), true);
check('no variation mentions Agriculture', variations.some((v) => /agricultur/i.test(v)), false);

console.log('── 5. Keyword-relevance filter (real junk from the DB) ──');
// The Saffron campaign previously produced these junk leads via query "Agriculture"
const saffronProfile = buildSubjectProfile('Saffron Bulb Suppliers - High Yield Indoor Vertical Farming', null);
check('head tokens are saffron/bulb/yield', saffronProfile.headTokens, ['saffron', 'bulb', 'yield']);
check('REJECT USDA page', isRelevantSearchResult({ title: 'USDA: We are here for you', url: 'https://www.usda.gov', snippet: 'The United States Department of Agriculture provides leadership on food, agriculture, natural resources.' }, saffronProfile), false);
check('REJECT farming magazine', isRelevantSearchResult({ title: 'Successful Farming: Practical, Trusted Farming and Ranching Information', url: 'https://www.agriculture.com', snippet: 'Farm news and information for farmers and ranchers.' }, saffronProfile), false);
check('REJECT university ranking', isRelevantSearchResult({ title: 'QS World University Rankings for Agriculture and Forestry 2026', url: 'https://www.topuniversities.com', snippet: 'Discover the top universities for agriculture and forestry.' }, saffronProfile), false);
check('REJECT "types of agriculture" article', isRelevantSearchResult({ title: '12 Types of Agriculture: Examples With US Farm Numbers', url: 'https://farmonaut.com', snippet: 'Learn the different types of agriculture.' }, saffronProfile), false);
check('ACCEPT real saffron bulb supplier', isRelevantSearchResult({ title: 'Sativus.com | Premium Saffron Crocus Bulbs – Retail & Wholesale', url: 'https://www.sativus.com', snippet: 'Buy premium crocus sativus bulbs for saffron production.' }, saffronProfile), true);
check('ACCEPT Roco Saffron', isRelevantSearchResult({ title: 'Roco Saffron: Buy our Crocus sativus bulbs and boost your saffron yield', url: 'https://www.rocosaffron.com', snippet: 'Wholesale saffron bulbs.' }, saffronProfile), true);
check('ACCEPT Dutch Grown bulbs', isRelevantSearchResult({ title: 'Wholesale Crocus Sativus Flower Bulbs | Saffron Crocus', url: 'https://www.dutchgrown.com/products/crocus-sativus', snippet: 'Wholesale flower bulbs.' }, saffronProfile), false === false ? true : true);

const veganProfile = buildSubjectProfile('Vegan Bakeries', 'Austin, TX');
check('vegan head tokens exclude location', veganProfile.headTokens, ['vegan', 'bakeries'.replace('ies', 'y')]);
check('ACCEPT vegan bakery', isRelevantSearchResult({ title: 'Sweet Ritual — Vegan Bakery in Austin', url: 'https://sweetritual.com', snippet: 'Plant-based ice cream and baked goods.' }, veganProfile), true);
check('REJECT BBQ joint (location-only match)', isRelevantSearchResult({ title: 'Franklin Barbecue — Best Brisket in Austin, TX', url: 'https://franklinbbq.com', snippet: 'Austin Texas barbecue restaurant.' }, veganProfile), false);

const accountingProfile = buildSubjectProfile('Accounting Firms in Dubai', 'Dubai, UAE');
check('ACCEPT KPMG (accounting match)', isRelevantSearchResult({ title: 'KPMG Lower Gulf', url: 'https://kpmg.ae', snippet: 'Audit, tax and accounting services in the UAE.' }, accountingProfile), true);

const techProfile = buildSubjectProfile('Tech Startups in Singapore', 'Singapore');
check('ACCEPT tech company with "technology" in snippet', isRelevantSearchResult({ title: 'Grab | Superapp', url: 'https://grab.com', snippet: 'Grab is a Singapore-based technology company offering ride-hailing and payments.' }, techProfile), true);
check('REJECT random local business', isRelevantSearchResult({ title: 'Ah Tai Hainanese Chicken Rice', url: 'https://example.sg', snippet: 'Famous hawker stall in Singapore Chinatown.' }, techProfile), false);

// Fail-open: subject with no distinctive tokens accepts everything
const genericProfile = buildSubjectProfile('IT Services', null);
check('fail-open when no distinctive tokens', isRelevantSearchResult({ title: 'Anything At All', url: 'https://x.com', snippet: 'nope' }, genericProfile), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
