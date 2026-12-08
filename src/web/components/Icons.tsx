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
export const InstagramIcon = () => (
  <svg {...base} width={18} height={18}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" /></svg>
);
export const FilterIcon = () => (
  <svg {...base}><path d="M4 6h16M7 12h10M10 18h4" /></svg>
);
export const EditIcon = () => (
  <svg {...base}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
);
export const StatusIcon = () => (
  <svg {...base}><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>
);
export const CameraIcon = () => (
  <svg {...base}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
);
export const PhoneIcon = () => (
  <svg {...base} width={18} height={18}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg>
);
export const WhatsAppIcon = () => (
  <svg {...base} width={18} height={18}><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7L4 20Z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2L9 9.5Z" /></svg>
);
