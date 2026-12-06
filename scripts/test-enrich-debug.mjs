// Debug the contacts-focus enrichment: what does search return, what does the LLM answer?
import { exaSearch, webRead } from '../src/lib/agent-reach-bridge.ts';
import { callLLMForJSON, MODEL_PRIMARY } from '../src/lib/llm.ts';

const companyName = 'Deloitte Middle East';
const website = 'https://deloitte.com/me';

const contactQuery = `${companyName} decision maker CEO founder email phone linkedin`;
console.log('QUERY:', contactQuery);
const searchResult = await exaSearch(contactQuery, 5);
console.log('search success:', searchResult.success, 'results:', searchResult.data?.length);
for (const r of (searchResult.data || []).slice(0, 5)) {
  console.log('-', r.title?.slice(0, 70), '|', r.url?.slice(0, 60));
  console.log('  snippet:', r.snippet?.slice(0, 100));
}

const webData = (searchResult.data || []).map(r => `${r.title}: ${r.snippet}`).join('\n');
console.log('\n--- LLM fill test (contacts focus) ---');
const enriched = await callLLMForJSON(
  `You are a B2B data enrichment specialist. Fill in missing company fields based on the provided research data. Be factual — use null for anything you cannot determine. Always respond in English and return ONLY a valid JSON object.`,
  `COMPANY: ${companyName}
INDUSTRY: Accounting
WEBSITE: ${website}
CITY: Dubai, UAE

WEB RESEARCH DATA:
${webData || 'No web data available'}

FIELDS TO FILL:
phoneMain, generalEmail, ceoName, ceoEmail, keyContactName, keyContactTitle, keyContactEmail, linkedinUrl

Respond ONLY with a JSON object containing the filled fields. Use null for fields you cannot determine.`,
  { temperature: 0.2, maxTokens: 3000, model: MODEL_PRIMARY, thinkingBudget: 'standard' },
);
console.log('LLM response:', JSON.stringify(enriched, null, 2));
