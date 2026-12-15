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
