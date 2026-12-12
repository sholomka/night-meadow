import '../../src/main';
import { reportBrowserResult } from './report-result';
import { game } from './upgrade-cards-fixture';

const KEY = 'night-meadow-heroes';
const el = <T extends HTMLElement>(selector: string): T => {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error('Нет элемента ' + selector);
  return node;
};
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}
const points = () => Number(el('#campPoints').dataset.points);
const mightLevel = () => Number(el('[data-talent="might"]').dataset.level);

try {
  if (!sessionStorage.getItem('camp-test-seeded')) {
    // Маг в одном очке опыта от новой ступени.
    localStorage.setItem(KEY, JSON.stringify({ mage: { xp: 199, talents: {}, cleared: [] } }));
    sessionStorage.setItem('camp-test-seeded', '1');
    location.reload();
  } else if (!sessionStorage.getItem('camp-test-spent')) {
    check(el('#shopB').textContent!.startsWith('Camp'), 'Кнопка называется Camp');
    check(!document.querySelector<HTMLDialogElement>('#camp')!.open, 'Лагерь закрыт до нажатия');
    el('#startB').click();
    game.gems = [];
    game.time = game.objective.target;
    el('#introO').dispatchEvent(new PointerEvent('pointerdown'));
    while (!el('#wonO').classList.contains('on')) await new Promise(requestAnimationFrame);
    el('#menuWonB').click();
    el('#shopB').click();
    check(el('.camp-look').textContent === 'New look: Adept' && !!document.querySelector('.camp-unlock'), 'Новая ступень подсвечена');
    check(document.querySelector<HTMLDialogElement>('#camp')!.open, 'Лагерь открывается');
    check(points() === 2, 'У мага 3-го уровня два очка, а не ' + points());
    el('[data-talent="might"]').click();
    check(points() === 1 && mightLevel() === 1, 'Трата очка уменьшает счётчик и поднимает талант');
    check(JSON.parse(localStorage.getItem(KEY)!).mage.talents.might === 1, 'Талант записан в хранилище');
    sessionStorage.setItem('camp-test-spent', '1');
    location.reload();
  } else {
    el('#shopB').click();
    check(el('.camp-look').textContent === 'Adept', 'Ступень сохраняется без повторной вспышки');
    check(points() === 1, 'Очко осталось потраченным после перезагрузки');
    check(mightLevel() === 1, 'Талант сохранился после перезагрузки');
    el('#campReset').click();
    check(points() === 2 && mightLevel() === 0, 'Сброс возвращает очки');
    await reportBrowserResult();
  }
} catch (error) {
  await reportBrowserResult(error);
}
