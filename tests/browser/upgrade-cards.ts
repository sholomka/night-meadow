import { spawnEnemy } from '../../src/core/systems/spawning';
import { reportBrowserResult } from './report-result';
import '../../src/main';
import { UPGRADES, type UpgradeId } from '../../src/core/upgrades';
import { game } from './upgrade-cards-fixture';
import { addPrivacyLink } from '../../src/ui/privacy';

const cards = () => [...document.querySelectorAll<HTMLButtonElement>('#cards > button')];
const overlay = document.querySelector<HTMLElement>('#lvlO')!;

function expect(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function expectCards(choices: UpgradeId[], round: string): void {
  const expected = choices.map((id, index) => `${index + 1}. ${UPGRADES[id].name}`);
  const actual = cards().map((card) => card.querySelector('b')?.textContent);
  expect(actual.length === 3 && expected.length === 3, `${round}: ожидалось три карточки.`);
  expect(actual.every((name, index) => name === expected[index]),
    `${round}: ожидалось «${expected.join(' / ')}», показано «${actual.join(' / ')}».`);
}

/** Заставка уровня держит время на месте: пропускаем её кликом. */
function skipIntro(): void {
  const intro = document.querySelector<HTMLElement>('#introO')!;
  expect(intro.classList.contains('on'), 'Перед уровнем должна идти заставка.');
  intro.dispatchEvent(new PointerEvent('pointerdown'));
}

async function checkSettings(): Promise<void> {
  const settings = document.querySelector<HTMLDialogElement>('#settings')!;
  const volume = document.querySelector<HTMLInputElement>('#volume')!;
  document.querySelector<HTMLButtonElement>('#settingsB')!.click();
  expect(settings.open, 'Настройки должны открываться из главного меню.');
  volume.value = '35';
  volume.dispatchEvent(new Event('input'));
  expect(document.querySelector('#volumeValue')?.textContent === '35%', 'Громкость должна обновляться.');
  expect(localStorage.getItem('night-meadow-volume') === '35', 'Громкость должна сохраняться.');
  addPrivacyLink(settings);
  const policy = settings.querySelector<HTMLAnchorElement>('.privacy-link')!;
  policy.click();
  const reader = document.querySelector<HTMLDialogElement>('.privacy-reader')!;
  expect(reader.open && settings.open, 'Политика должна открываться поверх настроек.');
  const page = reader.querySelector('iframe')!;
  await new Promise(resolve => page.addEventListener('load', resolve, { once: true }));
  expect(page.contentDocument?.querySelector('h1')?.textContent === 'Privacy policy', 'Нет локального текста политики.');
  const closed = new Promise(resolve => reader.addEventListener('close', resolve, { once: true }));
  reader.querySelector('button')!.click();
  await closed;
  expect(!reader.isConnected && document.activeElement === policy, 'Не удалось вернуться в настройки.');
  settings.close();
}

async function checkUpgradeCards(): Promise<void> {
  await checkSettings();
  document.querySelector<HTMLButtonElement>('#startB')!.click();
  skipIntro();
  await new Promise<number>(requestAnimationFrame);

  expect(overlay.classList.contains('on') && game.player.level === 2, 'Ожидался первый выбор на 2-м уровне.');
  const firstChoices = game.upgradeChoices;
  expectCards(firstChoices, 'Первый выбор');
  const firstUpgrade = firstChoices[0]!;
  cards()[0]!.click();
  expect(game.upgradeLevels[firstUpgrade] === 1, 'Первое улучшение должно примениться один раз.');

  // Второй выбор появляется сразу, пока оверлей остаётся открытым.
  expect(overlay.classList.contains('on') && game.player.level === 3, 'Ожидался второй выбор на 3-м уровне.');
  const secondChoices = game.upgradeChoices;
  expectCards(secondChoices, 'Второй выбор');

  const changedIndex = secondChoices.findIndex((id, index) => id !== firstChoices[index]);
  expect(changedIndex !== -1, 'Наборы должны отличаться.');
  const secondUpgrade = secondChoices[changedIndex]!;
  const levelBeforeClick = game.upgradeLevels[secondUpgrade] ?? 0;
  cards()[changedIndex]!.click();
  expect(game.upgradeLevels[secondUpgrade] === levelBeforeClick + 1,
    'Второй клик должен один раз применить улучшение с новой карточки.');
  const applied = Object.values(game.upgradeLevels).reduce((total, level) => total + level, 0);
  expect(applied === 2, 'После двух выборов должны примениться ровно два улучшения.');
  expect(game.phase === 'playing' && !overlay.classList.contains('on'), 'После второго выбора игра продолжается.');
}

async function checkUltimate(): Promise<void> {
  const button = document.querySelector<HTMLButtonElement>(game.magic ? '#spellbar button:last-child' : '#ultimate')!;
  const frame = () => new Promise<number>(requestAnimationFrame);
  for (const keyboard of [true,false]) {
    game.charge = 1;
    await frame();
    expect(!button.hidden && !button.disabled && button.offsetWidth >= 44, 'Нет доступной кнопки способности.');
    if (keyboard) window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyQ'}));
    else button.click();
    await frame();
    expect(game.charge < .05 && button.disabled, 'Способность не израсходовала заряд.');
  }
}

async function checkShop(): Promise<void> {
  const maxHp = game.player.maxHp;
  game.player.hp = 1;
  game.kills = 20;
  game.fireTimer = 10;
  game.player.invuln = 0;
  game.projectiles = [];
  game.stats.orbitBlades = 0;
  game.stats.lightningLevel = 0;
  spawnEnemy(game, 'slime', { x: game.player.x, y: game.player.y });
  for (let frame = 0; frame < 5 && game.phase !== 'dead'; frame++) {
    await new Promise<number>(requestAnimationFrame);
  }

  expect(document.querySelector('#deadO')?.classList.contains('on') === true, "Забег должен завершиться: " + game.phase + ', HP ' + game.player.hp);
  document.querySelector<HTMLButtonElement>('#menuB')!.click();
  document.querySelector<HTMLButtonElement>('#characterB')!.click();
  document.querySelector<HTMLButtonElement>('[data-page="Shop"]')!.click();
  const buyHeart = document.querySelector<HTMLButtonElement>('#camp [data-meta="heart"]')!;
  expect(!buyHeart.disabled, 'За забег должно хватить золота на покупку.');
  buyHeart.click();
  const saved = JSON.parse(localStorage.getItem('night-meadow-meta') ?? '{}');
  expect(saved.levels?.heart === 1 && saved.gold < 20, 'Покупка и остаток золота должны сохраниться.');
  document.querySelector<HTMLDialogElement>('#camp')!.close();
  document.querySelector<HTMLButtonElement>('#startB')!.click();
  skipIntro();
  expect(game.player.maxHp > maxHp, 'В новом забеге должно вырасти максимальное здоровье.');
}

const result = document.createElement('pre');
document.body.append(result);
try {
  await checkUpgradeCards();
  await checkUltimate();
  await checkShop();
  result.id = 'browser-test-passed';
  await reportBrowserResult();
} catch (error) {
  result.id = 'browser-test-failed';
  await reportBrowserResult(error);
  result.textContent = error instanceof Error ? error.message : String(error);
}
