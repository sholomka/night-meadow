import { reportBrowserResult } from './report-result';
import '../../src/main';
import { UPGRADES, type UpgradeId } from '../../src/core/upgrades';
import { game } from './upgrade-cards-fixture';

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

function checkSettings(): void {
  const settings = document.querySelector<HTMLDialogElement>('#settings')!;
  const volume = document.querySelector<HTMLInputElement>('#volume')!;
  document.querySelector<HTMLButtonElement>('#settingsB')!.click();
  expect(settings.open, 'Настройки должны открываться из главного меню.');
  volume.value = '35';
  volume.dispatchEvent(new Event('input'));
  expect(document.querySelector('#volumeValue')?.textContent === '35%', 'Громкость должна обновляться.');
  expect(localStorage.getItem('night-meadow-volume') === '35', 'Громкость должна сохраняться.');
  settings.close();
}

async function checkUpgradeCards(): Promise<void> {
  checkSettings();
  document.querySelector<HTMLButtonElement>('#startB')!.click();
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

const result = document.createElement('pre');
document.body.append(result);
try {
  await checkUpgradeCards();
  result.id = 'browser-test-passed';
  await reportBrowserResult();
} catch (error) {
  result.id = 'browser-test-failed';
  await reportBrowserResult(error);
  result.textContent = error instanceof Error ? error.message : String(error);
}
