/**
 * Короткий баннер-уведомление над полем. Вызывайте showBanner('Текст') из main.ts
 * при любом новом событии: баннер сам исчезнет, повторный вызов заменяет текст.
 */
let timer: number | undefined;

export function showBanner(text: string, ms = 2500): void {
  const el = document.getElementById('banner');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('on');
  // Перезапуск CSS-анимации при повторном показе.
  void el.offsetWidth;
  el.classList.add('on');
  window.clearTimeout(timer);
  timer = window.setTimeout(() => el.classList.remove('on'), ms);
}

export function hideBanner(): void {
  window.clearTimeout(timer);
  document.getElementById('banner')?.classList.remove('on');
}
