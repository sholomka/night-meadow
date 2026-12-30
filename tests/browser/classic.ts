import '../../src/main';
import { spawnEnemy } from '../../src/core/systems/spawning';
import { game } from './upgrade-cards-fixture';
import { reportBrowserResult } from './report-result';

const frame = () => new Promise(requestAnimationFrame);
const el = (id: string) => document.getElementById(id)!;
const checkpoint = 'nightMeadow.story.1.meadow-1.mage';
function check(ok: unknown, message: string) { if (!ok) throw Error(message); }

try {
  if (!sessionStorage.getItem('old-mode')) {
    sessionStorage.setItem('old-mode', '1');
    localStorage.setItem('nightMeadow.mode', 'adventure');
    localStorage.setItem(checkpoint, '{"level":2,"skills":[],"xp":0}');
    location.reload();
  } else {
    for (const id of ['playMode','continueStory','dailyB','restartStory'])
      check(!el(id)?.getClientRects().length, 'Retired action still visible: ' + id);
    el('startB').click();
    game.gems = [];
    game.spawnTimer = Infinity;
    check(!game.story && !game.adventure && game.magic, 'Legacy preference started another mode');
    el('introO').dispatchEvent(new PointerEvent('pointerdown'));
    await frame();
    const bar = el('spellbar');
    const slots = bar.querySelectorAll('button');
    check(!bar.hidden && slots.length === 5 && bar.textContent?.includes('MANA'), 'Missing skill bar');
    const toast = document.querySelector<HTMLElement>('.achievement-toast')!;
    toast.textContent = 'Achievement unlocked';
    check(toast.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top, 'Achievement covers spells');
    toast.textContent = '';
    const mana = game.magic!.mana;
    spawnEnemy(game,'bat',{x:game.player.x + 150,y:game.player.y});
    game.fireTimer = 0;
    slots[0]!.click();
    await frame();
    check(game.magic!.mana < mana && slots[0]!.disabled, 'Spell ignored or cooldown missing');
    check(game.fireTimer > 0, 'Casting interrupted autofire');
    el('pauseB').click();
    await frame();
    check(bar.hidden, 'Spells cover pause');
    el('pauseO').click();
    await frame();
    check(!bar.hidden && game.magic!.mana < mana, 'Resume reset mana');
    check(localStorage.getItem(checkpoint) === '{"level":2,"skills":[],"xp":0}', 'Lost checkpoint');
    game.kills = 7;
    const gold = () => JSON.parse(localStorage.getItem('night-meadow-meta') ?? '{}').gold ?? 0;
    const before = gold();
    el('pauseB').click();
    await frame();
    const leave = document.querySelector<HTMLButtonElement>('#pauseO .leave-run')!;
    const dialog = el('leaveRun') as HTMLDialogElement;
    leave.click();
    check(dialog.open && el('leaveGold').textContent?.includes('+7 gold'), 'Missing exit reward');
    dialog.querySelector('button')!.click();
    check(!dialog.open && game.phase === 'paused' && gold() === before, 'Cancel changed run');
    el('resumeB').click();
    await frame();
    check(!bar.hidden, 'Resume failed');
    el('pauseB').click();
    await frame();
    leave.click();
    el('confirmLeave').click();
    el('confirmLeave').click();
    await frame();
    check(el('startO').classList.contains('on') && gold() === before + 7, 'Exit payout or map');
    el('startB').click();
    el('introO').dispatchEvent(new PointerEvent('pointerdown'));
    await frame();
    await frame();
    document.querySelector<HTMLButtonElement>('#lvlO .leave-run')!.click();
    check(dialog.open, 'Exit during level up');
    el('confirmLeave').click();
    check(el('startO').classList.contains('on'), 'Level up exit failed');
    await reportBrowserResult();
  }
} catch (error) { await reportBrowserResult(error); }
