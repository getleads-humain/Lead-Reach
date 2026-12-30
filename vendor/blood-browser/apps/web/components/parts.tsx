import type { ReactNode } from 'react';

/** A framed section: a line across the page above it, one under its heading, and a dot on each crossing. */
export function Section({ id, title, accent, lead, aside, children }: { id: string; title: string; accent: string; lead?: string; aside?: ReactNode; children?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <div className="rule head">
        <div className="col split">
          <div>
            <h2 id={`${id}-title`}>{title} <em>{accent}</em></h2>
            {lead && <p className="lead">{lead}</p>}
          </div>
          {aside}
        </div>
      </div>
      {children && <div className="rule body"><div className="col">{children}</div></div>}
    </section>
  );
}

export interface Panel { id: string; label: string; html: string; code: string }

/** Tabs that all stay in the page. The script in public/site.js switches them; without it they are a list. */
export function Tabs({ name, label, panels, foot }: { name: string; label: string; panels: Panel[]; foot?: ReactNode }) {
  return (
    <div className="tabs" data-tabs>
      <div className="tabbar">
        <div role="tablist" aria-label={label}>
          {panels.map((p, i) => (
            <button key={p.id} type="button" role="tab" id={`${name}-${p.id}`} aria-controls={`${name}-${p.id}-panel`} aria-selected={i === 0} tabIndex={i === 0 ? 0 : -1}>{p.label}</button>
          ))}
        </div>
        <button type="button" className="copy" data-copy aria-label="Copy the code"><CopyIcon /></button>
      </div>
      <div className="panels">
        {panels.map((p, i) => (
          <div key={p.id} role="tabpanel" id={`${name}-${p.id}-panel`} aria-labelledby={`${name}-${p.id}`} tabIndex={0} className={i === 0 ? 'on' : undefined} dangerouslySetInnerHTML={{ __html: p.html }} />
        ))}
      </div>
      {foot}
    </div>
  );
}

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path className="sheet" d="M5.5 3.5v-1a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-1" /><rect className="sheet" x="2.5" y="4.5" width="8" height="10" rx="1" />
      <path className="tick" d="m3 8.5 3.2 3.2L13 5" />
    </svg>
  );
}
