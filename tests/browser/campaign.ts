import '../../src/main';
import { RUN_LENGTH } from '../../src/core/config';
import { LEVEL_PROGRESS_KEY, LEVELS } from '../../src/core/levels';
import { game } from './upgrade-cards-fixture';
import { reportBrowserResult } from './report-result';

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error('Нет элемента ' + selector);
  return element;
};
const button = (selector: string) => $<HTMLButtonElement>(selector);
const node = (id: string) => button(`#worldMap [data-level="${id}"]`);
const isOn = (selector: string) => $(selector).classList.contains('on');
const frame = () => new Promise<number>(requestAnimationFrame);

/** Ждёт условие по кадрам, но не дольше заданного времени. */
async function until(done: () => boolean, ms: number): Promise<boolean> {
  const end = performance.now() + ms;
  while (!done() && performance.now() < end) await frame();
  return done();
}
const map = () => $('#worldMap');

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}

/** Нажимает Play на карте: появляется заставка, время уровня стоит. */
async function play(levelId: string, transition: boolean): Promise<void> {
  check(isOn('#introO'), `Перед уровнем ${levelId} должна идти заставка`);
  check(game.levelId === levelId, `Ожидался уровень ${levelId}, запущен ${game.levelId}`);
  check($('#introO').classList.contains('transition') === transition,
    `Переход между локациями перед ${levelId}: ожидалось ${transition}`);
  // Кристалл из фикстуры не нужен: проверяем поток кампании, а не выбор улучшений.
  game.gems = [];
  await frame();
  await frame();
  check(game.time === 0, 'Во время заставки время уровня не идёт');
}

/** Победа на уровне. Пока цели уровней в другой ветке, фазу выставляем вручную. */
async function win(hpShare: number): Promise<void> {
  game.player.hp = game.player.maxHp * hpShare;
  game.phase = 'won';
  for (let i = 0; i < 5 && !isOn('#wonO'); i++) await frame();
  check(isOn('#wonO'), 'После победы должен открыться экран итогов уровня');
}

const litStars = () => document.querySelectorAll('#wonStars .lit').length;
const saved = () => JSON.parse(localStorage.getItem(LEVEL_PROGRESS_KEY) ?? '{}').stars ?? {};

try {
  if (location.search.includes('sovereign')) {
    const selector = '#heroes [data-id="sovereign"]';
    check(!button(selector).disabled, 'Повелитель доступен с начала игры');
    button(selector).click();
    check(button(selector).getAttribute('aria-checked') === 'true', 'Повелитель выбран');
    button('#characterB').click();
    button('.inspect-hero').click();
    const inspect = $<HTMLDialogElement>('.inspect-dialog');
    const view = $<HTMLCanvasElement>('.inspect-dialog canvas');
    const fingerprint = () => view.toDataURL();
    await frame();
    const fullBody = fingerprint();
    $('input[value="face"]').click();
    await frame();
    check(inspect.open && $('input[value="face"]').matches(':checked') && fingerprint() !== fullBody,
      'Переключение на крупный план героя');
    inspect.close();
    $<HTMLDialogElement>('#camp').close();
    button('#startB').click();
    await play('meadow-1', true);
    check(game.heroId === 'sovereign' && $('#introO .intro-hero-name').textContent === 'AI Sovereign',
      'Заставка и игра используют выбранного героя');
    await reportBrowserResult();
  } else if (location.search.includes('dawn')) {
    button('#startB').click();
    await play('meadow-1', true);
    check(game.objective.target === RUN_LENGTH, 'Classic начинается с цели 10:00');
    $('#introO').dispatchEvent(new PointerEvent('pointerdown'));
    game.spawnTimer = game.swarm.nextAt = Infinity;
    game.time = RUN_LENGTH;
    check(await until(() => isOn('#wonO'), 1500), 'Рассвет открывает экран победы');
    check(!document.getElementById('continueNightB'), 'Unexpected Endless action');
    const shared: ShareData[] = [];
    Object.defineProperties(navigator, {
      canShare: { value: () => true, configurable: true },
      share: { value: async (data: ShareData) => {
        shared.push(data);
        throw new DOMException('Cancelled', 'AbortError');
      } },
    });
    button('#shareWon').click();
    await frame();
    check(shared[0]?.url === 'https://apps.apple.com/app/apple-store/id6849500361?pt=130025510&ct=nm_share&mt=8'
      && !!shared[0].text?.includes('10:00') && $('#wonO .share-options').hidden, 'Share link and cancellation');
    const card = shared[0]!.files![0]!;
    const bitmap = await createImageBitmap(card);
    check(card.type === 'image/png' && bitmap.width === 1080 && bitmap.height === 1080, 'Result PNG');
    bitmap.close();
    Object.defineProperty(navigator, 'canShare', { value: () => false });
    button('#shareWon').click();
    check($<HTMLAnchorElement>('#wonO a[download]').href.startsWith('data:image/png;base64,'), 'Save PNG fallback');
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    button('#wonO .share-options button').click();
    check($<HTMLTextAreaElement>('#wonO textarea').value.includes(shared[0]!.url!), 'Manual copy fallback');
    button('#againWonB').click();
    check(!!game.magic && !game.story && !game.adventure && game.time === 0, 'Replay lost Classic magic');
    await reportBrowserResult();
  } else if (location.search.includes('legacy')) {
    if (!sessionStorage.getItem('legacy-seeded')) {
      localStorage.removeItem('night-meadow-campaign');
      localStorage.removeItem(LEVEL_PROGRESS_KEY);
      localStorage.setItem('night-meadow-best', String(RUN_LENGTH));
      sessionStorage.setItem('legacy-seeded', '1');
      location.reload();
    } else {
      check(!button('#heroes [data-id=warden]').disabled, 'Старая победа открывает Стражницу');
      check(node('meadow-3').classList.contains('cleared'), 'Старая глава засчитывается на карте');
      check(node('marsh-1').classList.contains('current'), 'Победитель старой версии стоит у входа в Топь');
      button('#startB').click();
      check(game.chapterId === 'marsh' && game.levelId === 'marsh-1', 'Победитель старой версии продолжает в Топи');
      check(game.heroId === 'warden', 'Старое сохранение получает героя Топи');
      check(saved()['meadow-1'] === 1, 'Перенесённый прогресс сохраняется в новом ключе');
      await reportBrowserResult();
    }
  } else if (location.search.includes('finale')) {
    if (!sessionStorage.getItem('finale-seeded')) {
      const stars = Object.fromEntries(LEVELS.slice(0, -1).map(l => [l.id, 2]));
      localStorage.setItem(LEVEL_PROGRESS_KEY, JSON.stringify({ stars }));
      sessionStorage.setItem('finale-seeded', '1');
      location.reload();
    } else {
      check(node('peaks-6').classList.contains('current'), 'Последний уровень открыт и текущий');
      check(!button('#heroes [data-id=knight]').disabled, 'Ледяной рыцарь открыт');
      button('#switchMap').click();
      check(node('peaks-3').classList.contains('cleared'), 'Original map unavailable');
      button('#switchMap').click();
      node('ruins-4').click();
      check(button('#heroes [data-id=seer]').getAttribute('aria-checked') === 'true', 'В Руинах выбрана Провидица');
      node('peaks-6').click();
      button('#startB').click();
      await play('peaks-6', true);
      check(game.heroId === 'knight' && $('#introO').textContent?.includes('Frost Knight') === true,
        'В горах заставка и забег показывают рыцаря');
      $('#introO').dispatchEvent(new PointerEvent('pointerdown'));
      await win(1);
      check(button('#nextB').textContent === 'Epilogue', 'После последнего уровня Next ведёт к финалу');
      button('#nextB').click();
      check(isOn('#endO'), 'Финальный экран кампании');
      check($('#endStars').textContent === '★ 49 / 72', 'Финал показывает все звёзды: ' + $('#endStars').textContent);
      button('#endMapB').click();
      check(isOn('#startO') && node('peaks-6').classList.contains('cleared'), 'Из финала возвращаемся на карту');
      check(map().dataset.dawn === 'true' && document.querySelectorAll('#worldMap .wm-freed').length === 4, 'Вся кампания: рассвет над всеми землями');
      check(await until(() => map().dataset.journey !== 'staged' && map().dataset.journey !== 'walking', 6000) , 'Рассвет доигрывает');
      check(node('peaks-6').classList.contains('has-trophy'), 'На месте последнего босса трофей');
      await reportBrowserResult();
    }
  } else if (!sessionStorage.getItem('campaign-test-reload')) {
    // Новая кампания: открыт только первый уровень.
    check(node('marsh-1').disabled && node('meadow-2').disabled, 'Дальние уровни закрыты');
    check(node('meadow-1').classList.contains('current'), 'Герой стоит на первом уровне');
    check($('#levelCard .lc-goal').textContent === 'Survive 10:00', 'Карточка показывает время до рассвета в Classic');
    check($('#starTotal').textContent === '★ 0 / 72', 'Счёт звёзд пуст');
    check(document.querySelectorAll('#worldMap .wm-region[data-state="hidden"]').length === 3, 'Три неоткрытые локации скрыты туманом');
    check(document.querySelectorAll('#worldMap .wm-fog').length === 3, 'Над неоткрытыми локациями лежит туман');
    check($('#worldMap .wm-label[data-region="marsh"] b').textContent === '???', 'Название скрытой локации заменено знаками вопроса');
    check(!map().dataset.journey, 'На новом профиле анимации пути нет');

    button('#startB').click();
    await play('meadow-1', true);
    $('#introO').dispatchEvent(new PointerEvent('pointerdown'));
    check(!isOn('#introO'), 'Клик пропускает заставку');
    await frame();
    await frame();
    check(game.time > 0, 'После заставки уровень идёт');
    for (const [time, label] of [[35, 'Rush in'], [45, 'Enemy rush'], [60, 'Regroup']] as const) {
      game.time = time;
      await frame();
      check(!$('#wave').hidden && $('#wave').textContent?.startsWith(label) === true, 'Нет подсказки ' + label);
    }
    await win(1);
    check(litStars() === 3, 'Полное здоровье даёт три звезды');
    check(saved()['meadow-1'] === 3, 'Звёзды уровня сохраняются');
    check(button('#nextB').textContent === 'Next level', 'Next ведёт к следующему этапу');

    button('#nextB').click();
    await play('meadow-2', false);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    check(!isOn('#introO'), 'Клавиша пропускает заставку');
    await win(0.5);
    check(litStars() === 2, 'Половина здоровья — две звезды');

    button('#againWonB').click();
    await play('meadow-2', false);
    $('#introO').dispatchEvent(new PointerEvent('pointerdown'));
    await win(1);
    check(saved()['meadow-2'] === 3, 'Повтор улучшает лучший результат');
    check([...document.querySelectorAll('#rewards li')].some(li => li.textContent === 'New best: 3 stars'), 'Награда за новый рекорд');

    button('#nextB').click();
    await play('meadow-3', false);
    $('#introO').dispatchEvent(new PointerEvent('pointerdown'));
    await win(0.2);
    const rewards = [...document.querySelectorAll('#rewards li')].map(li => li.textContent);
    check(rewards.includes('New hero: Warden') && rewards.includes('New location: Marsh'),
      'Пройденная локация открывает героя и новую локацию: ' + rewards.join(', '));
    check(button('#nextB').textContent === 'Next · Marsh', 'Next ведёт в новую локацию');

    button('#nextB').click();
    await play('marsh-1', true);
    check(game.heroId === 'warden' && $('#introO').textContent?.includes('Warden') === true,
      'При переходе в новую главу заставка и забег показывают Стражницу');
    check(game.chapterId === 'marsh' && $('#introO').dataset.chapter === 'marsh', 'Переход ведёт в Топь');
    check($('.intro-chapter').textContent === 'Chapter 2 — Marsh', 'Крупная надпись главы при переходе');
    $('#introO').dispatchEvent(new PointerEvent('pointerdown'));
    await win(1);

    button('#menuWonB').click();
    check(isOn('#startO'), 'Map возвращает на карту');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    check(reduced ? !map().dataset.journey : map().dataset.journey === 'walking', 'Герой идёт по тропе к следующему узлу: ' + map().dataset.journey);
    if (!reduced) {
      check(!!document.querySelector('#worldMap .wm-walker') && !!document.querySelector('#worldMap .wm-fog.clearing[data-region="marsh"]'),
        'Идёт фигурка героя, туман над Топью рассеивается');
      check(await until(() => map().dataset.journey === 'done', 6000), 'Анимация пути заканчивается');
      check(!document.querySelector('#worldMap .wm-walker'), 'После пути фигурка-ходок убрана');
    }
    check(!document.querySelector('#worldMap .wm-region[data-region="marsh"][data-state="hidden"]'), 'Топь открыта');
    check(node('meadow-3').classList.contains('has-trophy') && node('marsh-1').classList.contains('has-campfire')
      && node('meadow-1').classList.contains('has-flag'), 'Над пройденными узлами флаг, костёр и трофей босса');
    check(document.querySelectorAll('#worldMap .wm-freed').length === 1, 'Луг освобождён');
    check(node('marsh-2').classList.contains('current') && node('marsh-2').getAttribute('aria-pressed') === 'true',
      'На карте выбран следующий уровень');
    node('meadow-2').click();
    check(button('#heroes [data-id=mage]').getAttribute('aria-checked') === 'true', 'При возврате на Поляну выбран маг');
    check($('#levelCard .lc-name').textContent === 'Bat Hunt' && button('#startB').textContent === 'Replay',
      'Карточка пройденного уровня предлагает повтор');
    button('#heroes [data-id="warden"]').click();
    button('#startB').click();
    check(game.levelId === 'meadow-2' && game.heroId === 'warden', 'Выбранные уровень и герой запускаются');
    sessionStorage.setItem('campaign-test-reload', '1');
    location.reload();
  } else {
    check(node('meadow-3').classList.contains('cleared') && node('marsh-1').classList.contains('cleared'),
      'Пройденные уровни сохраняются после перезагрузки');
    check(node('meadow-1').querySelector('.wm-stars')?.textContent === '★★★', 'Звёзды видны на узле');
    check(node('marsh-2').classList.contains('current') && node('marsh-3').disabled, 'Текущий уровень после перезагрузки');
    check(!button('#heroes [data-id="warden"]').disabled, 'Открытые герои сохраняются');
    node('meadow-2').click();
    check(button('#heroes [data-id=warden]').getAttribute('aria-checked') === 'true', 'Ручной выбор на Поляне сохранён');
    node('marsh-2').click();
    button('#characterB').click();
    button('.camp-hero[data-hero=mage]').click();
    document.querySelector<HTMLDialogElement>('#camp')!.close();
    node('meadow-1').click();
    check(button('#heroes [data-id=warden]').getAttribute('aria-checked') === 'true', 'Лагерь меняет только текущую главу');
    node('marsh-1').click();
    button('#startB').click();
    check(game.heroId === 'mage', 'Ручной выбор из лагеря действует на всех этапах главы');
    check($('#starTotal').textContent === '★ 10 / 72', 'Общий счёт звёзд: ' + $('#starTotal').textContent);
    await reportBrowserResult();
  }
} catch (error) {
  await reportBrowserResult(error);
}
