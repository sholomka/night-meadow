/** Иконки улучшений: inline SVG без внешних файлов. Для неизвестного id — запасная руна. */
const ICONS: Record<string, string> = {
  damage: '<path d="M16 3c2 6 7 8 7 15a7 7 0 0 1-14 0c0-3 2-4 3-7 1 2 2 3 3 3 1-3 1-7 1-11z"/>',
  fireRate: '<path d="M18 3 7 18h8l-2 11 12-16h-8z"/>',
  multishot: '<circle cx="8" cy="16" r="3"/><circle cx="19" cy="8" r="3"/><circle cx="19" cy="24" r="3"/><path d="M11 16h7M11 15l5-5M11 17l5 5M22 8h5M22 24h5"/>',
  pierce: '<path d="M3 16h24M21 10l6 6-6 6"/><circle cx="12" cy="16" r="5"/>',
  orbit: '<circle cx="16" cy="16" r="3"/><ellipse cx="16" cy="16" rx="12" ry="6" transform="rotate(-30 16 16)"/><path d="M25 7l2-2"/>',
  speed: '<path d="M5 22c6 0 8-4 8-10h6v10h6v4H5z"/><path d="M5 18h8"/>',
  heart: '<path d="M16 28S4 20 4 12a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 8-12 16-12 16z"/>',
  magnet: '<path d="M7 5v12a9 9 0 0 0 18 0V5h-6v12a3 3 0 0 1-6 0V5z"/><path d="M7 9h6M19 9h6"/>',
  regen: '<path d="M16 4c5 6 8 10 8 15a8 8 0 0 1-16 0c0-5 3-9 8-15z"/><path d="M16 14v8M12 18h8"/>',
  lightning: '<path d="M19 3 8 17h7l-3 12 13-17h-8z"/><path d="M4 8l3 2M27 22l-3-2"/>',
  fireRing: '<circle cx="16" cy="18" r="9"/><path d="M16 3c1 3 4 4 4 7-2 0-3-1-4-2-1 1-2 2-2 4-2-1-3-3-1-6z"/>',
};

/** Запасная иконка: знак вопроса в круге. */
const FALLBACK = '<circle cx="16" cy="16" r="12"/><path d="M12 13a4 4 0 1 1 6 3c-1 1-2 1-2 3M16 23v1"/>';

export function hasIcon(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(ICONS, id);
}

export function iconSvg(id: string): string {
  const body = hasIcon(id) ? ICONS[id]! : FALLBACK;
  return `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
