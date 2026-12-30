import type { Bench, Measure } from '@/lib/bench';
import { Dots } from '@/lib/dots.mjs';
import { Section } from './parts';

const COLS = 48;
const figure = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en') : v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));

/** One bar: two rows of dots, solid for the measured share of the longest bar and hollow for the rest. */
function bar(share: number) {
  const g = new Dots(COLS, 2), n = share ? Math.max(1, Math.round(share * COLS * 2)) : 0;
  g.each((c, r) => g.set(c, r, c * 2 + r < n ? '#' : ','));
  return g.svg({ attrs: ' aria-hidden="true"' });
}

function Card({ title, note, unit, values }: Measure) {
  const top = Math.max(...values.map((v) => v.value ?? 0));
  // Browsers that waited for the same thing say so once, under the card's title.
  const same = values.every((v) => v.wait === values[0].wait) ? values[0].wait : undefined;
  return (
    <article className="card measure">
      <h4>{title}</h4>
      <p>{note}{same && <> Each browser {same[0].toLowerCase() + same.slice(1)}.</>}</p>
      <dl>
        {values.map((v) => (
          <div key={v.name} className={v.ours ? 'ours' : 'other'}>
            <dt>{v.name}</dt>
            <dd>{v.value === null ? 'Didn’t finish' : <><b>{figure(v.value)}</b> {unit}</>}</dd>
            <span dangerouslySetInnerHTML={{ __html: bar(v.value === null ? 0 : v.value / top) }} />
            {(v.note || !same) && <dd className="said">{[!same && v.wait, v.note].filter(Boolean).join('. ')}.</dd>}
          </div>
        ))}
      </dl>
    </article>
  );
}

/** Measured against other browsers. There is nothing here until bench/results/final exists. */
export function Comparison({ data, href }: { data: Bench | null; href: string }) {
  if (!data) return null;
  return (
    <Section id="compare" title="Measured" accent={data.rivals}
      lead={`${data.sample ? 'SAMPLE FIGURES, NOT MEASURED. ' : ''}The same pages for every browser, on an idle machine without a network. What each one waited for is part of the result, so it’s written beside it.`}
      aside={<a className="pill line" href={href}>How it was measured</a>}>
      {data.groups.map((g, i) => (
        <details className="bench" key={g.id} open={i === 0}>
          <summary><h3>{g.title}</h3></summary>
          <div className="about"><p>{g.text}</p><p className="on">{g.machine}</p></div>
          <div className="cards two">{g.measures.map((m) => <Card key={m.title} {...m} />)}</div>
        </details>
      ))}
    </Section>
  );
}
