/**
 * Deterministic reply-sentiment classifier — Liaison agent (doc Gap 9).
 * ==================================================================
 *
 * Reply sentiment must be EXPLAINABLE, not LLM-guessed: the classifier is a
 * transparent lexicon with negation handling and a visible match list, so a
 * human can audit exactly why a reply was labelled positive or negative.
 * Feeds the relationship-sentiment health component (10%, doc §8).
 */

export type ReplySentiment = 'positive' | 'neutral' | 'negative';

export interface SentimentResult {
  sentiment: ReplySentiment;
  /** -100 (very negative) … +100 (very positive); 0 when no signals match. */
  score: number;
  /** Lexicon terms that fired — audit evidence, shown in health evidence strings. */
  matched: string[];
}

// ── Lexicons (business-outreach vocabulary; kept deliberately small and auditable) ──
const POSITIVE_TERMS = [
  'interested', 'interesting', 'sounds good', 'sounds great', 'great', 'love', 'loved',
  'yes', 'sure', 'definitely', 'absolutely', 'happy to', 'pleased', 'excited', 'exciting',
  'looks good', 'looks great', 'works for us', 'works for me', 'let\'s', 'lets do', "let's do",
  'book', 'schedule', 'calendar', 'invite', 'available', 'availability', 'send over', 'send me',
  'pricing', 'quote', 'proposal', 'demo', 'trial', 'pilot', 'pocs', 'poc',
  'thanks', 'thank you', 'appreciated', 'appreciate', 'helpful', 'useful', 'valuable',
  'keen', 'intrigued', 'worth', 'relevant', 'align', 'aligned', 'forward', 'looking forward',
  'welcome', 'onboard', 'contract', 'signature', 'sign', 'approved', 'budget', 'green light',
];

const NEGATIVE_TERMS = [
  'not interested', 'no interest', 'no thanks', 'unsubscribe', 'remove me', 'stop emailing',
  'do not contact', 'don\'t contact', 'dont contact', 'opt out', 'opt-out',
  'spam', 'spamming', 'annoying', 'harassment',
  'no budget', 'budget cut', 'cut budget', 'hiring freeze', 'frozen',
  'happy with', 'already have', 'we use', 'currently using', 'locked in', 'contract with',
  'too expensive', 'too pricey', 'expensive', 'costly', 'over budget',
  'bad timing', 'not a fit', 'not the right fit', 'wrong person', 'not my area',
  'no time', 'too busy', 'later', 'next year', 'next quarter', 'circle back',
  'decline', 'pass', 'passing', 'no need', 'not now', 'never',
  'disappointed', 'frustrating', 'frustrated', 'angry', 'unhappy', 'cancel', 'cancellation',
  'churn', 'leaving', 'left us', 'switching', 'switched',
];

// Negations flip a subsequent weak-positive term ("not interested" is already a
// strong negative phrase, so only apply negation flipping to short positives).
const NEGATORS = ['not', 'no', 'never', "don't", 'dont', "won't", 'wont', "can't", 'cant', 'isn\'t', 'isnt'];

function normalize(text: string): string {
  return text.toLowerCase().replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Classify an inbound reply. Long negative phrases are checked FIRST so
 * "not interested" wins over the bare "interested".
 */
export function classifySentiment(text: string): SentimentResult {
  const t = ` ${normalize(text)} `;
  if (t.trim().length === 0) return { sentiment: 'neutral', score: 0, matched: [] };

  const matched: string[] = [];
  let positive = 0;
  let negative = 0;

  for (const term of NEGATIVE_TERMS) {
    if (t.includes(` ${term} `) || t.includes(` ${term}.`) || t.includes(` ${term},`) || t.includes(` ${term}!`) || t.includes(` ${term}?`)) {
      negative += 2;
      matched.push(term);
    }
  }
  for (const term of POSITIVE_TERMS) {
    if (t.includes(` ${term} `) || t.includes(` ${term}.`) || t.includes(` ${term},`) || t.includes(` ${term}!`) || t.includes(` ${term}?`)) {
      // Skip positives that are substrings of matched negatives ("interested" in "not interested")
      if (matched.some((m) => m.includes(term))) continue;
      // Negation flip: "not interested" style short positives
      const idx = t.indexOf(term);
      const prefix = t.slice(Math.max(0, idx - 18), idx);
      const negated = NEGATORS.some((n) => prefix.trimEnd().endsWith(n));
      if (negated) {
        negative += 1;
        matched.push(`not ${term}`);
      } else {
        positive += 1;
        matched.push(term);
      }
    }
  }

  const raw = positive + negative === 0 ? 0 : Math.round(((positive - negative) / (positive + negative)) * 100);
  const sentiment: ReplySentiment = raw > 15 ? 'positive' : raw < -15 ? 'negative' : 'neutral';
  return { sentiment, score: raw, matched: [...new Set(matched)].slice(0, 8) };
}

/** Map a sentiment label to a 0-100 health-style score (50 = neutral). */
export function sentimentToHealthScore(sentiment: string | null | undefined): number | null {
  switch (sentiment) {
    case 'positive': return 90;
    case 'negative': return 15;
    case 'neutral': return 50;
    default: return null;
  }
}
