// Hand-drawn 24×24 line icons (SF-Symbols-like weight). Filled variants for badges.

const P = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v10.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9"/>',
  path: '<circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="5.5" r="2.2"/><path d="M8.2 18.5H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.8"/>',
  repeat: '<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5"/><path d="M20 3.5v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.7L4 15.5"/><path d="M4 20.5v-5h5"/>',
  book: '<path d="M4.5 19V5.5A2.5 2.5 0 0 1 7 3h12.5v14H7a2.5 2.5 0 0 0-2.5 2.5v0A2.5 2.5 0 0 0 7 22h12.5v-5"/><path d="M8.5 7.5h7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5a8 8 0 0 1 16 0"/>',
  chart: '<path d="M3.5 3.5v17h17"/><path d="M8 16.5v-5"/><path d="M12.5 16.5v-9"/><path d="M17 16.5v-7"/>',
  trophy: '<path d="M8 21h8"/><path d="M12 16.5V21"/><path d="M7 3.5h10V9a5 5 0 0 1-10 0V3.5Z"/><path d="M17 5h3v1.5A3.5 3.5 0 0 1 16.6 10"/><path d="M7 5H4v1.5A3.5 3.5 0 0 0 7.4 10"/>',
  sliders: '<path d="M4 6.5h9M18 6.5h2M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15.5" cy="6.5" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="17.5" r="2.2"/>',
  flame: '<path d="M12 21.5c4.1 0 7-2.8 7-6.9 0-3.4-2.1-5.9-3.9-7.8-.4 1.9-1.4 3.2-2.9 3.9.3-3.3-1.2-6.5-3.9-8.7 0 3.8-3.3 6.2-3.3 10.6 0 4.3 2.9 8.9 7 8.9Z"/>',
  bolt: '<path d="M13.5 2.5 4.5 14h7l-1 7.5 9-11.5h-7l1-7.5Z"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  speaker: '<path d="M11 5.5 6.5 9H3.5v6h3l4.5 3.5v-13Z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6"/><path d="M18.3 6.2a8.5 8.5 0 0 1 0 11.6"/>',
  slow: '<path d="M11 5.5 6.5 9H3.5v6h3l4.5 3.5v-13Z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path d="M19 12h1.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>',
  dumbbell: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  crown: '<path d="m3.5 8 4.3 3.8L12 5l4.2 6.8L20.5 8l-1.8 10.5H5.3L3.5 8Z"/>',
  flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h11.5l-2 4 2 4H5.5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
  download: '<path d="M12 3.5v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20.5h14"/>',
  upload: '<path d="M12 16V4"/><path d="m7 8.5 5-5 5 5"/><path d="M5 20.5h14"/>',
  trash: '<path d="M4.5 6.5h15"/><path d="M9.5 6.5V4h5v2.5"/><path d="M6.5 6.5 7.5 20h9l1-13.5"/>',
  pen: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m14.5 7.5 2 2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/>',
  sparkle: '<path d="M12 3.5c.7 4.2 2.8 6.3 7 7-4.2.7-6.3 2.8-7 7-.7-4.2-2.8-6.3-7-7 4.2-.7 6.3-2.8 7-7Z"/><path d="M19 3v3M17.5 4.5h3"/>',
  ear: '<path d="M6.5 9a5.5 5.5 0 0 1 11 0c0 2.8-1.8 4-2.8 5.2-.9 1.1-1 2.3-1.5 3.6A2.9 2.9 0 0 1 7.5 17"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>',
  alert: '<path d="M12 9v4.5"/><path d="M12 17v.1"/><path d="M10.3 4 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4a2 2 0 0 0-3.4 0Z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  share: '<path d="M12 3.5v12"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M5.5 11.5v7.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-7.5"/>',
  layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8 12 3.5Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
  bulb: '<path d="M9 18.5h6"/><path d="M10 21.5h4"/><path d="M12 2.5a6.5 6.5 0 0 0-4 11.6c.7.6 1 1.4 1 2.3V16.5h6V16.4c0-.9.3-1.7 1-2.3A6.5 6.5 0 0 0 12 2.5Z"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 3.5v5h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  cap: '<path d="m2.5 9 9.5-5 9.5 5-9.5 5-9.5-5Z"/><path d="M6.5 11v5c3 2.5 8 2.5 11 0v-5"/><path d="M21.5 9v5.5"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  quote: '<path d="M9.5 7H6a1.5 1.5 0 0 0-1.5 1.5V12A1.5 1.5 0 0 0 6 13.5h3v1A3.5 3.5 0 0 1 5.5 18"/><path d="M19.5 7H16a1.5 1.5 0 0 0-1.5 1.5V12a1.5 1.5 0 0 0 1.5 1.5h3v1A3.5 3.5 0 0 1 15.5 18"/>',
  shuffle: '<path d="M3.5 7h3.3a4 4 0 0 1 3.3 1.8l3.8 6.4a4 4 0 0 0 3.3 1.8h3.3"/><path d="M3.5 17h3.3a4 4 0 0 0 3.3-1.8l.6-1M13.6 9.8l.6-1A4 4 0 0 1 17.5 7h3.3"/><path d="m18 4 3 3-3 3M18 14l3 3-3 3"/>',
  medal: '<circle cx="12" cy="14.5" r="5.5"/><path d="M8.5 10.2 6 3h4l2 4.5L14 3h4l-2.5 7.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
  wave: '<path d="M3 12h2M7 8v8M11 5v14M15 8v8M19 10.5v3M21 12h.5"/>',
};

const FILLED = new Set(['flame', 'bolt', 'star', 'crown', 'heart']);

export function icon(name, { size = 22, fill = false, cls = '', label } = {}) {
  const body = P[name] || P.info;
  const filled = fill && FILLED.has(name);
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${filled ? 1.2 : 2}" stroke-linecap="round" stroke-linejoin="round" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${body}</svg>`;
  return t.content.firstElementChild;
}
