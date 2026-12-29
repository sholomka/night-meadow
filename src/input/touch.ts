/** Пока другие пальцы заняты, браузер может не прислать click для этой кнопки. */
export function activateOnTouch(button: HTMLButtonElement): void {
  let touched = false;
  button.addEventListener('pointerdown', event => {
    touched = event.pointerType === 'touch';
    if (!touched || event.button !== 0 || button.disabled) return;
    event.preventDefault();
    button.click();
  });
  // Пропускаем клавиатуру и программный click, подавляем повтор после отпускания.
  button.addEventListener('click', event => {
    if (touched && event.detail > 0) event.stopImmediatePropagation();
  }, true);
}

/** Safari может вернуть страницу без парного pointerup или pointercancel. */
export function onInputReset(clear: () => void, endTouches: (cancelled: boolean) => void): void {
  for (const type of ['blur', 'pagehide', 'orientationchange']) addEventListener(type, clear);
  // Первичная загрузка ресурсов может закончиться уже после первого касания.
  addEventListener('pageshow', e => { if (e.persisted) clear(); });
  for (const type of ['visibilitychange', 'fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(type, clear);
  }
  matchMedia('(orientation: portrait)').addEventListener('change', clear);
  for (const type of ['touchend', 'touchcancel'] as const) {
    document.addEventListener(type, e => {
      // Touch.identifier и pointerId не обязаны совпадать.
      if (!e.touches.length) endTouches(type === 'touchcancel');
    }, { capture: true, passive: true });
  }
}

export function capturePointer(owner: HTMLElement, event: PointerEvent): boolean {
  try {
    owner.setPointerCapture(event.pointerId);
    return true;
  } catch (error) {
    // У синтетического события нет системного указателя.
    if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
    return !event.isTrusted;
  }
}

export function releasePointer(owner: HTMLElement, id: number): void {
  try {
    if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
  }
}
