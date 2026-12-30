import '../../src/main';
import { game } from './upgrade-cards-fixture';
import { reportBrowserResult } from './report-result';

const frame = () => new Promise(requestAnimationFrame);
const el = (id: string) => document.getElementById(id)!;
const stick = el('stick') as HTMLSelectElement;
const paused = el('pauseStick') as HTMLSelectElement;
function check(ok: boolean, message: string) { if (!ok) throw Error(message); }
function choose(select: HTMLSelectElement, value: string) {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}
function touch(target: HTMLElement, type: string, offset: number) {
  const r = el('view').getBoundingClientRect();
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch',
    pointerId: 7, button: 0, clientX: r.left + r.width / 2 + offset, clientY: r.top + r.height / 2 }));
}

try {
  if (sessionStorage.getItem('changed')) {
    check(stick.value === 'follow' && paused.value === 'follow', 'Mode lost on reload');
    await reportBrowserResult();
  } else {
    check(stick.value === 'floating' && stick.options.length === 4, 'Missing floating default');
    check((el('graphics') as HTMLSelectElement).value === (location.search.endsWith('2d') ? '2d' : '3d-high'), 'Graphics default or preference lost');
    if (!location.search.endsWith('2d')) {
      const graphics = el('graphics') as HTMLSelectElement;
      choose(graphics, '3d-ultra');
      check(graphics.value === '3d-ultra' && localStorage.getItem('night-meadow-graphics') === '3d-ultra', 'Ultra selection lost');
    }
    choose(stick, 'adaptive');
    check(el('world3d').hidden === location.search.endsWith('2d'), 'Unexpected renderer');
    function blocked(target: Element, type = 'touchstart') {
      const event = new Event(type, { bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    }
    check(!blocked(el('startB')), 'Start button lost its tap');
    el('startB').click();
    game.gems = [];
    const intro = el('introO');
    const title = intro.querySelector<HTMLElement>('.intro-stage')!;
    check(getComputedStyle(intro).touchAction === 'none' && blocked(title, 'touchmove'),
      'Intro allowed a vertical pan');
    touch(title, 'pointerdown', 0);
    check(!intro.classList.contains('on') && blocked(title), 'Skipping intro released the swipe');
    const canvas = el('view').querySelector('canvas:not([hidden])')!;
    check(!!canvas && blocked(canvas) && blocked(canvas, 'touchmove'), 'First swipe could scroll');
    await frame();
    const start = game.player.x;
    touch(el('view'), 'pointerdown', -80);
    touch(el('view'), 'pointermove', -56);
    await frame();
    await frame();
    check(game.player.x > start, 'Adaptive did not move right');
    el('playSettings').click();
    const settings = el('settings') as HTMLDialogElement;
    check(settings.open && game.phase === 'paused', 'Settings did not pause combat');
    settings.close();
    await frame();
    const field = el('view');
    const bounds = field.getBoundingClientRect();
    function checkField() {
      const rect = field.getBoundingClientRect();
      check(getComputedStyle(field).touchAction === 'none', 'Pause enabled scrolling on the game field');
      check(window.scrollY === 0 && rect.top === bounds.top && rect.height === bounds.height,
        'The field shifted across pause');
    }
    checkField();
    check(getComputedStyle(el('pauseO')).touchAction === 'pan-y', 'Pause must scroll independently');
    check(!blocked(paused) && !blocked(paused, 'touchmove'), 'Pause panel lost touch scrolling');
    touch(el('pauseSettings'), 'pointerdown', 0);
    el('pauseSettings').click();
    check(settings.open && game.phase === 'paused', 'Pause settings resumed combat');
    settings.close();
    await frame();
    touch(paused, 'pointerdown', 0);
    choose(paused, 'follow');
    check(stick.value === 'follow' && game.phase === 'paused', 'Selector resumed the game');
    touch(el('pauseO'), 'pointerdown', 0);
    check(game.phase === 'paused', 'Starting a scroll resumed combat');
    el('pauseO').click();
    const x = game.player.x;
    await frame();
    check(game.player.x === x, 'Movement stuck after pause');
    for (let i = 0; i < 3; i++) {
      el('pauseB').click();
      await frame();
      checkField();
      el('pauseO').click();
      await frame();
      checkField();
      const drag = new Event('touchmove', { bubbles: true, cancelable: true });
      field.dispatchEvent(drag);
      check(drag.defaultPrevented, 'First drag after pause could scroll the page');
    }
    touch(el('view'), 'pointerdown', -80);
    await frame();
    await frame();
    check(game.player.x < x, 'Follow Finger did not move on press');
    touch(el('view'), 'pointerup', -80);
    const end = game.player.x;
    await frame();
    check(game.player.x === end, 'Movement stuck after release');
    sessionStorage.setItem('changed', 'yes');
    location.reload();
  }
} catch (error) {
  await reportBrowserResult(error);
}
