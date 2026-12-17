// 细线图标：全部内联，离线可用，不依赖图标字体。
const PATHS = {
  utensils: '<path d="M5 3v6a2.5 2.5 0 0 0 5 0V3M7.5 3v18M16 3c-2 2-2.5 5.5-2.5 8.5 0 1.8 1.2 2.5 2.5 2.5V3Zm0 0v18"/><path d="M16 14v7"/>',
  bowl: '<path d="M3 12h18c0 5-3.5 8-9 8s-9-3-9-8ZM8 8c0-2 1.5-2.5 1.5-4M13 8c0-2 1.5-2.5 1.5-4"/><path d="M9 20h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.2 7.4A7 7 0 0 1 18.8 8M17.8 16.6A7 7 0 0 1 5.2 16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m4 20 4.2-1 10.9-10.9a2.3 2.3 0 0 0-3.2-3.2L5 15.8 4 20Z"/><path d="m14.5 6.5 3 3M4 20h6"/>',
  trash: '<path d="M4 7h16M9 7V4.8h6V7M6.5 7l.8 12.2h9.4L17.5 7M10 11v4.5M14 11v4.5"/>',
  sparkles: '<path d="m12 3 1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3ZM19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2ZM5 14l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h2M14 14h2M8 17h2"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  alert: '<path d="M12 3.5 22 20H2L12 3.5Z"/><path d="M12 9.5v5M12 17.3h.01"/>',
  leaf: '<path d="M20 4C10 4 5 8.5 5 14c0 3.5 2.5 6 6 6 6 0 9-6.5 9-16Z"/><path d="M4 21c1-6 5-10 11-13"/>',
  book: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5v-15ZM20 5.5C20 4.7 19.3 4 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5v-15Z"/><path d="M7 8h1M16 8h1"/>',
  sliders: '<path d="M4 7h7M15 7h5M4 17h3M11 17h9"/><circle cx="13" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  cook: '<path d="M7 3v7M10.5 3v7M7 3c0 5 0 7 1.8 7s1.7-2 1.7-7M8.8 10v11M16 3c-1.5 2-2 5.5-2 8 0 1.3.8 2 2 2s2-.7 2-2c0-2.5-.5-6-2-8ZM16 13v8"/>',
  flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.5 1.5-4.3 3-6 .2 1.7 1 2.7 2 3.2C11.3 8.5 11.5 5.5 12 3Z"/>',
  shield: '<path d="M12 3 4.5 6v6c0 4.4 3 7.4 7.5 9 4.5-1.6 7.5-4.6 7.5-9V6L12 3Z"/><path d="m8.5 12 2.4 2.4 4.5-5"/>',
  bulb: '<path d="M9 18h6M9.5 21h5M8 15.5a7 7 0 1 1 8 0c-.8.6-1 1.3-1 2.5h-6c0-1.2-.2-1.9-1-2.5Z"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7"/><path d="M14 10a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  server: '<rect x="3.5" y="4" width="17" height="6.5" rx="2"/><rect x="3.5" y="13.5" width="17" height="6.5" rx="2"/><path d="M7 7.2h.01M7 16.8h.01M11 7.2h5M11 16.8h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};

export function icon(name, extraClass = '') {
  const body = PATHS[name] || PATHS.info;
  return `<svg${extraClass ? ` class="${extraClass}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
