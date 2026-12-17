import { activateOnTouch } from '../input/touch';

interface SpellbarData {
  mana: number;
  maxMana: number;
  skills: readonly { name: string; cost: number; remaining: number; duration: number }[];
  hero: string;
  ultimate: string;
  charge: number;
}

// Цветной силуэт и светлая гравировка в сетке 48 × 48.
function sigil(body: string, lines: string) {
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="currentColor" fill-rule="evenodd" d="${body}"/>
    <path fill="none" stroke="#fff9dc" stroke-width="1.7" stroke-linecap="round"
      stroke-linejoin="round" d="${lines}"/>
  </svg>`;
}

const spells = [
  sigil(
    'M45 3L34 26L32 20Q23 39 5 43L15 33L3 36Q12 30 18 18L16 26L27 15L21 14Z M8 26L14 15L13 22Z M27 38L37 29L32 37Z',
    'M10 38L41 7L33 18L26 22L20 31Z M26 14L41 7L34 22 M20 9V13M18 11H22',
  ),
  sigil(
    'M24 1L28 13L24 19L20 13Z M24 47L20 35L24 29L28 35Z M4 12L16 15L20 22L12 22Z M44 36L32 33L28 26L36 26Z M44 12L36 22L28 22L32 15Z M4 36L12 26L20 26L16 33Z M24 14L33 24L24 34L15 24Z',
    'M24 6V42M8 15L40 33M8 33L40 15M18 8L24 14L30 8M18 40L24 34L30 40M24 18L30 24L24 30L18 24Z M6 21L15 19L13 10M35 10L33 19L42 21M6 27L15 29L13 38M35 38L33 29L42 27',
  ),
  sigil(
    'M30 2L8 27L21 25L13 46L40 16L26 19Z M3 31L8 37L13 31L8 26Z M36 9L40 3L45 9L40 14Z',
    'M27 8L15 23L28 21L18 37L35 19 M4 18L13 12L11 19L20 17M29 27L39 26L34 34L45 29 M34 17L40 9M8 31L15 23',
  ),
  sigil(
    'M24 2Q38 16 24 27Q10 16 24 2 M22 29Q5 29 4 11Q18 14 22 29M26 29Q43 29 44 11Q30 14 26 29 M23 40Q8 42 3 28Q15 27 23 40M25 40Q40 42 45 28Q33 27 25 40',
    'M24 44V26M9 17Q15 27 24 31Q33 27 39 17M10 32L24 40L38 32M24 10V21M19 16H29 M35 4V10M32 7H38',
  ),
];

const ultimates = new Map([
  ['sovereign', sigil('M24 7A17 17 0 1 0 24 41A17 17 0 1 0 24 7 M24 13A11 11 0 1 1 24 35A11 11 0 1 1 24 13 M24 17L29 24L24 31L19 24Z',
    'M8 22C-18 46 66 20 40 14 M24 2V9M24 39V46')],
  ['mage', sigil('M28 3A21 21 0 1 0 45 29A17 17 0 0 1 28 3 M32 6L35 15L44 18L35 21L32 30L29 21L20 18L29 15Z',
    'M18 9A17 17 0 0 0 35 38M32 13V23M27 18H37M14 25V31M11 28H17')],
  ['warden', sigil('M24 2L43 10Q42 35 24 46Q6 35 5 10Z M24 7L10 13Q12 32 24 40Q36 32 38 13Z M24 9L34 28L24 24L14 28Z',
    'M24 13V39M14 23L24 32L34 23M17 16L24 23L31 16')],
  ['seer', sigil('M1 24Q24 -5 47 24Q24 53 1 24 M6 24Q24 6 42 24Q24 42 6 24 M24 13L32 24L24 35L16 24Z',
    'M24 2V9M24 39V46M10 7L14 12M38 7L34 12M10 41L14 36M38 41L34 36M24 20V28')],
  ['knight', sigil('M24 1L29 18L42 6L35 22L47 24L35 27L42 42L29 31L24 47L19 31L6 42L13 27L1 24L13 22L6 6L19 18Z',
    'M24 7V41M10 10L38 38M10 38L38 10M24 14L34 24L24 34L14 24Z')],
]);

const kits:Record<string,string[]> = {
  sovereign:['Pierce enemies with plasma','Slow nearby foes and guard','Chain lightning between foes','Heal and guard'],
  warden:['Cleave foes ahead','Freeze nearby foes and guard','Strike a ring of foes','Block incoming damage'],
  seer:['Fire three piercing rays','Freeze a distant area','Burst around the first target','Heal and guard'],
  knight:['Strike the first foe','Freeze a cone ahead','Call lightning on one foe','Guard and chill nearby foes'],
};
const descriptions = [
  'Pierce enemies along your aim or toward the nearest foe',
  'Slow and damage nearby enemies',
  'Jump between nearby enemies',
  'Restore health',
];
const keys = ['1', '2', '3', '4', 'Q'];
const percent = (ratio: number) => Math.floor(Math.max(0, Math.min(1, ratio)) * 100);

export class Spellbar {
  private readonly slots;
  private readonly meter: HTMLElement;
  private readonly amount: HTMLElement;

  constructor(private root: HTMLElement, cast: (slot: number) => void) {
    this.hide();
    root.innerHTML = `<div class="sb-mana"><i></i><span></span></div>
      ${keys.map((key, i) => `<button type="button" disabled aria-keyshortcuts="${key}">
        <i>${spells[i] ?? ''}</i><kbd>${key}</kbd><b></b><small></small>
      </button>`).join('')}`;
    this.meter = root.querySelector('.sb-mana i')!;
    this.amount = root.querySelector('.sb-mana span')!;
    root.addEventListener('pointerdown', event => event.stopPropagation());
    this.slots = Array.from(root.querySelectorAll('button'), (button, i) => {
      activateOnTouch(button);
      button.addEventListener('click', () => {
        if (!root.hidden && !button.disabled) cast(i);
      });
      return {
        button, icon: button.querySelector('i')!, cost: button.querySelector('small')!,
        timer: button.querySelector('b')!,
      };
    });
  }

  hide(): void {
    this.root.hidden = true;
  }

  update(data: SpellbarData): void {
    if (this.root.hidden) this.root.hidden = false;
    const mana = `MANA  ${Math.floor(data.mana)} / ${data.maxMana}`;
    if (this.amount.textContent !== mana) this.amount.textContent = mana;
    const width = percent(data.mana / (data.maxMana || 1)) + '%';
    if (this.meter.style.width !== width) this.meter.style.width = width;

    this.slots.forEach(({ button, icon, cost, timer }, i) => {
      const ultimate = i === spells.length;
      const skill = ultimate ? undefined : data.skills[i];
      if (ultimate && button.dataset.hero !== data.hero) {
        button.dataset.hero = data.hero;
        icon.innerHTML = ultimates.get(data.hero) ?? ultimates.get('mage')!;
      }
      const remaining = skill?.remaining ?? 0;
      const ready = ultimate ? data.charge >= 1 : !!skill && remaining <= 0 && data.mana >= skill.cost;
      const fill = ultimate ? percent(data.charge) : skill && skill.duration > 0
        ? percent(1 - remaining / skill.duration) : 100;
      const price = ultimate ? (ready ? 'READY' : fill + '%') : String(skill?.cost ?? '–');
      const time = remaining > 0 ? String(Math.ceil(remaining * 10) / 10) : '';
      const status = ready ? 'ready' : time ? time + 's' : ultimate ? 'charging' : 'low mana';
      const label = `${keys[i]} · ${ultimate ? data.ultimate : skill?.name ?? ''} · ${price}${ultimate ? '' : ' mana'}`;
      const title = ultimate ? (ready ? label : `${label} · ${status}`)
        : `${label} · ${status} · ${(kits[data.hero] ?? descriptions)[i]}`;
      if (button.style.getPropertyValue('--fill') !== fill + '%') button.style.setProperty('--fill', fill + '%');
      if (button.title === title) return;
      button.title = title;
      button.setAttribute('aria-label', title);
      button.disabled = !ready;
      timer.textContent = time;
      cost.textContent = price;
    });
  }
}
