import '../../src/main';
import { game } from './upgrade-cards-fixture';
import { area } from '../../src/core/areas';
import { reportBrowserResult } from './report-result';

const frame = () => new Promise(requestAnimationFrame);
const button = (id: string) => document.querySelector<HTMLButtonElement>(id)!;
function check(value: unknown, message: string) { if (!value) throw Error(message); }

try {
  const resumed = sessionStorage.getItem('crossed');
  if (resumed) check(button('#startB').textContent==='Resume','Нет продолжения');
  button('#startB').click();
  game.gems = [];
  button('#introO').dispatchEvent(new PointerEvent('pointerdown'));
  await frame();
  if (resumed) {
    check(game.story?.zone==='forest' && game.story.skills.length===1,'Не восстановились лес и навык');
    await reportBrowserResult();
  } else {
    check(game.story?.zone==='village','Не запущена деревня');
    for (const i of [0,1,3]) {
      const site = area('village').sites[i]!;
      game.player.x=site.x; game.player.y=site.y;
      await frame();
      check(!button('#storyAction').hidden,'Нет взаимодействия у '+site.name);
      game.enemies=[];
      if (i===0) window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
      else button('#storyAction').click();
      await frame();
      if (i===1) {
        check(game.phase==='levelUp','Нет награды за ключ');
        button('#cards .card').click();
        await frame();
      }
    }
    check(game.story?.zone==='forest','Не сработал переход');
    sessionStorage.setItem('crossed','true');
    location.reload();
  }
} catch (error) { await reportBrowserResult(error); }
