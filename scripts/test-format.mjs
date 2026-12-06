const alerts = [
  { severity: 'high', title: 'High Score with No Engagement' },
  { severity: 'medium', title: 'Early Stage Stagnation' },
];
const out = `${alerts.length} alerts: ${alerts.slice(0, 3).map(a => `${a.severity ? `[${a.severity}] ` : ''}${a.title || ''}`).join(' · ')}`;
console.log(out);
