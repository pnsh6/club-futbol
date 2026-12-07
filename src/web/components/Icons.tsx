const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const ImportIcon = () => (
  <svg {...base}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
);
export const RosterIcon = () => (
  <svg {...base}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>
);
export const AddPlayerIcon = () => (
  <svg {...base}><circle cx="10" cy="8" r="4" /><path d="M3 21c0-3.9 3.1-7 7-7 1.4 0 2.7.4 3.8 1.1" /><path d="M19 15v6M16 18h6" /></svg>
);
