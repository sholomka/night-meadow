import { ULTIMATES } from '../core/systems/ultimate';
import type { GameState } from '../core/types';

const sigils = {
  sovereign:'M16 5a11 11 0 1 0 0 22a11 11 0 1 0 0-22 M16 12a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M5 15C-10 29 42 13 27 9',
  mage:'M22 4A13 13 0 1 0 28 20A11 11 0 0 1 22 4Z M23 8L24 12L28 13L24 14L23 18L22 14L18 13L22 12Z',
  warden:'M16 2L28 7V14Q28 24 16 30Q4 24 4 14V7Z M16 8V23M10 14L16 20L22 14',
  seer:'M2 16Q16 0 30 16Q16 32 2 16Z M16 10L20 16L16 22L12 16Z M16 2V5M16 27V30',
  knight:'M16 2V30M4 9L28 23M4 23L28 9M12 5L16 9L20 5M12 27L16 23L20 27M5 14L10 12L9 7M23 25L22 20L27 18M5 18L10 20L9 25M23 7L22 12L27 14',
};

export class UltimateButton {
  private pending = false;
  constructor(private button: HTMLButtonElement) {
    button.addEventListener('click', () => this.request());
  }
  request() {
    if (!this.button.hidden && !this.button.disabled) this.pending = true;
  }
  consume() {
    const cast = this.pending;
    this.pending = false;
    return cast;
  }
  hide() {
    this.button.hidden = true;
    this.pending = false;
  }
  update(s: GameState) {
    const b = this.button, hero = s.heroId, percent = Math.floor(s.charge * 100);
    b.hidden = false;
    if (b.dataset.hero === hero && b.dataset.charge === String(percent)) return;
    b.dataset.hero = hero;
    b.dataset.charge = String(percent);
    b.style.setProperty('--charge', percent + '%');
    b.disabled = percent < 100;
    b.querySelector('path')!.setAttribute('d', sigils[hero]);
    b.querySelector('span')!.textContent = b.disabled ? percent + '%' : 'CAST';
    const name = ULTIMATES[hero].name;
    b.querySelector('small')!.textContent = name;
    b.setAttribute('aria-label', name + (b.disabled ? ' ' + percent + '%' : ' ready'));
  }
}
