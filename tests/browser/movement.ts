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
    check(stick.value === 'adaptive' && stick.options.length === 4, 'Missing adaptive default');
    check(el('world3d').hidden === location.search.endsWith('2d'), 'Unexpected renderer');
    el('startB').click();
    game.gems = [];
    touch(el('introO'), 'pointerdown', 0);
    await frame();
    const start = game.player.x;
    touch(el('view'), 'pointerdown', -80);
    touch(el('view'), 'pointermove', -56);
    await frame();
    await frame();
    check(game.player.x > start, 'Adaptive did not move right');
    el('pauseB').click();
    await frame();
    touch(paused, 'pointerdown', 0);
    choose(paused, 'follow');
    check(stick.value === 'follow' && game.phase === 'paused', 'Selector resumed the game');
    touch(el('pauseO'), 'pointerdown', 0);
    const x = game.player.x;
    await frame();
    check(game.player.x === x, 'Movement stuck after pause');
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
