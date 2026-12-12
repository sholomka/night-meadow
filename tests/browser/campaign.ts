import '../../src/main';
import { RUN_LENGTH } from '../../src/core/config';
import { game } from './upgrade-cards-fixture';
import { reportBrowserResult } from './report-result';

const button = (selector: string) => {
  const element = document.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error('Нет кнопки ' + selector);
  return element;
};
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}

async function reachDawn(): Promise<void> {
  game.gems = [];
  game.time = game.objective.target;
  for (let frame = 0; frame < 5 && game.phase === 'playing'; frame++) {
    await new Promise<number>(requestAnimationFrame);
  }
  check(game.phase === 'won', 'Рассвет должен завершить главу');
}

try {
  if (location.search.includes('legacy')) {
    if (!sessionStorage.getItem('legacy-seeded')) {
      localStorage.removeItem('night-meadow-campaign');
      localStorage.setItem('night-meadow-best', String(RUN_LENGTH));
      sessionStorage.setItem('legacy-seeded', '1');
      location.reload();
    } else {
      check(!button('#heroes [data-id=warden]').disabled, 'Старая победа открывает Стражницу');
      button('#startB').click();
      check(game.chapterId === 'marsh', 'Победитель старой версии продолжает в Топи');
      await reportBrowserResult();
    }
  } else if (!sessionStorage.getItem('campaign-test-reload')) {
    check(button('#chapters [data-id="marsh"]').disabled, 'Топь закрыта в новой кампании');
    button('#startB').click();
    await reachDawn();
    check(!button('#nextB').hidden, 'На Поляне должен открыться переход');
    button('#nextB').click();
    check(game.chapterId === 'marsh', 'Переход ведёт в Топь');
    await reachDawn();
    button('#menuWonB').click();
    button('#chapters [data-id="ruins"]').click();
    button('#heroes [data-id="seer"]').click();
    button('#startB').click();
    check(game.chapterId === 'ruins' && game.heroId === 'seer', 'Руины и Провидица доступны');
    await reachDawn();
    button('#nextB').click();
    check(game.chapterId === 'peaks', 'Из Руин переход ведёт в горы');
    await reachDawn();
    check(button('#nextB').hidden, 'Горы завершают кампанию');
    sessionStorage.setItem('campaign-test-reload', '1');
    location.reload();
  } else {
    check(!button('#chapters [data-id="ruins"]').disabled, 'Пройденные главы доступны после перезагрузки');
    check(!button('#heroes [data-id="seer"]').disabled, 'Открытые герои сохраняются');
    await reportBrowserResult();
  }
} catch (error) {
  await reportBrowserResult(error);
}
