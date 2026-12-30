// Exercise every ordered pair, including invalid grammar: fr cannot be a
// minimum and fit-content() is a track, not a minmax() argument. Those
// declarations must fall back to the implicit auto track, as in Chrome.
export function gridTracks(add) {
  const values = ['0', '24px', '40%', 'auto', 'min-content', 'max-content', 'fit-content(52px)', '1fr'];
  const tracks = [...values, ...values.flatMap(lo => values.map(hi => `minmax(${lo},${hi})`))];
  for (const axis of ['columns','rows']) {
    const row = axis === 'rows';
    for (const size of ['min-content','max-content','120px','34px']) {
      for (const track of tracks) {
        const style = row ? `width:80px;height:${size}` : `width:${size}`;
        add('track-'+axis, `<div style="display:inline-grid;${style};grid-template-${axis}:${track}"><span>${row?'North<br>sky':'North sky'}</span></div>`);
      }
    }
  }
  // Adjacent tracks interact through the remaining space and the shared
  // flex fraction. In particular a partial fr can freeze at its minimum.
  const neighbors = [...values, 'minmax(0,auto)', 'minmax(0,1fr)', 'minmax(0,max-content)',
    'minmax(20px,60px)', '0.5fr', '2fr'];
  for (const first of neighbors) for (const second of neighbors) {
    for (const size of ['min-content','max-content','120px','34px']) {
      for (const axis of ['columns','rows']) {
        const row = axis === 'rows';
        const style = row ? `width:80px;height:${size}` : `width:${size}`;
        add('track-pairs', `<div style="display:inline-grid;${style};gap:5px;grid-template-${axis}:${first} ${second}"><span>${row?'North<br>sky':'North sky'}</span><span>${row?'Go':'To go'}</span></div>`);
      }
    }
  }
  for (const tag of ['button', 'a', 'div']) {
    for (const fixed of [0,24]) for (const text of ['Notifications','Settings','Subscriptions','Help']) {
      for (const flex of ['0 1 auto','1 0 auto']) {
        add('grid-label', `<${tag} style="display:inline-flex;padding:4px 12px;border:1px solid"><span style="display:grid;flex:${flex};grid-template-columns:min-content minmax(0,auto)"><span style="width:${fixed}px"></span><span style="white-space:nowrap">${text}</span></span></${tag}>`);
      }
    }
  }
}
