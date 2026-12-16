import '../../src/main';
import { game } from './upgrade-cards-fixture';
import { spawnEnemy } from '../../src/core/systems/spawning';
import { area } from '../../src/core/areas';
import { reportBrowserResult } from './report-result';

const frame = () => new Promise(requestAnimationFrame);
const button = (id: string) => document.querySelector<HTMLButtonElement>(id)!;
function check(value: unknown, message: string) { if (!value) throw Error(message); }

try {
  const resumed = sessionStorage.getItem('crossed');
  const resume = button('#continueStory');
  if (resumed) {
    check(!resume.hidden && resume.textContent?.includes('Mage · Whispering Wood · Cleanse Root Shrine'), 'Wrong checkpoint');
    resume.click();
    check(!button('#introO').classList.contains('on') && button('#playMode').value === 'story', 'Continue needs another click');
  } else {
    check(resume.hidden, 'Unexpected checkpoint');
    button('#startB').click();
  }
  game.gems = [];
  if (!resumed) button('#introO').dispatchEvent(new PointerEvent('pointerdown'));
  await frame();
  if (resumed) {
    check(button('#autoFire').getAttribute('aria-pressed')==='true','Auto was not restored');
    check(game.story?.zone==='forest' && game.story.skills.length===1,'Не восстановились лес и навык');
    check(game.player.maxHp===Number(sessionStorage.getItem('villageHp')),'В лесу пропала награда Нелл');
    game.player.hp=1;
    game.player.invuln=0;
    spawnEnemy(game,'golem',game.player);
    for (let i=0;i<5 && game.phase==='playing';i++) await frame();
    const retry=document.querySelector('#deathRecap')!.textContent!;
    check(retry.includes(area('forest').name+' · checkpoint'),'Разбор не называет контрольную точку: '+retry);
    button('#againB').click();
    check(game.phase==='playing' && game.story?.zone==='forest','Повтор начался не с обещанной точки');
    await reportBrowserResult();
  } else {
    check(game.story?.zone==='village','Не запущена деревня');
    const canvas=button('#c');
    const attack=button('#attack');
    const rect=canvas.getBoundingClientRect();
    const pointer=(el:HTMLElement,type:string,x:number,y:number,kind='mouse')=>
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:42,pointerType:kind,
        clientX:rect.left+x,clientY:rect.top+y}));
    check(!attack.hidden,'Скрыта кнопка атаки');
    pointer(canvas,'pointerdown',rect.width*.8,rect.height/2);
    pointer(canvas,'pointerup',rect.width*.8,rect.height/2);
    await frame();
    check((game.projectiles[0]?.vx ?? 0)>0,'Потерян короткий клик');
    await frame();
    check(!game.story?.aim,'Стрельба не остановилась');
    game.fireTimer=0;
    pointer(attack,'pointerdown',300,350,'touch');
    pointer(attack,'pointermove',300,285,'touch');
    await frame();
    check((game.projectiles.at(-1)?.vy ?? 0)<0,'Неверное направление сенсорной атаки');
    pointer(attack,'pointercancel',300,285,'touch');
    await frame();
    check(!game.story?.aim,'Прерванный жест не сброшен');
    game.fireTimer=0;
    pointer(attack,'pointerdown',300,350,'touch');
    pointer(attack,'pointerup',300,350,'touch');
    await frame();
    check(game.fireTimer>0,'Потеряно касание атаки');
    game.projectiles=[];
    const slots = document.querySelectorAll<HTMLButtonElement>('#spellbar button');
    check(slots.length===5 && button('#ultimate').hidden,'Не отображается панель заклинаний');
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit2'}));
    await frame();
    check(game.magic && game.magic.mana<game.magic.maxMana && slots[1]!.disabled,'Не сработала ледяная волна');
    game.player.hp-=10;
    slots[3]!.click();
    await frame();
    check(game.player.hp===game.player.maxHp && slots[3]!.disabled,'Не сработало лечение');
    game.player.x=340; game.player.y=1290;
    await frame();
    check(button('#storyAction').textContent?.includes('Nell'),'Нет диалога с Нелл');
    button('#storyAction').click();
    await frame();
    const dialog = document.querySelector<HTMLDialogElement>('#conversation')!;
    check(dialog.open && button('#speech').textContent?.includes('wax seals'),'Нет задания с печатями');
    const frozen=game.time;
    await frame();
    await frame();
    check(dialog.open && game.time===frozen,'Combat advanced during conversation');
    button('#conversation button').click();
    check(!dialog.open,'Continue did not close the dialogue');
    for (const [x,y] of [[560,1510],[1260,1040],[340,1290],[1710,845]] as const) {
      game.player.x=x; game.player.y=y;
      game.enemies=[];
      await frame();
      check(!button('#storyAction').hidden,'Недоступно взаимодействие в деревне');
      button('#storyAction').click();
      await frame();
      if (dialog.open) button('#conversation button').click();
    }
    const bag=JSON.parse(localStorage.getItem('night-meadow-equipment-v1') ?? '{}');
    check(bag.owned?.includes('thorn'),'Покупка кузнеца не сохранена');
    for (const i of [0,1,3]) {
      const site = area('village').sites[i]!;
      game.player.x=site.x; game.player.y=site.y;
      await frame();
      check(!button('#storyAction').hidden,'Нет взаимодействия у '+site.name);
      game.enemies=[];
      if (i===0) window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
      else button('#storyAction').click();
      await frame();
      if (i===0) {
        check(dialog.open && button('#speaker').textContent===site.name,'Missing story speaker');
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
        check(!dialog.open,'E did not resume Story');
        button('#pauseB').click();
        await frame();
        check(!button('#pauseStory').hidden && button('#pauseEvent').textContent?.includes(site.name)
          && button('#pauseGoal').textContent?.includes('Take Mill Key'), 'Missing story recap');
        button('#pauseB').click();
        await frame();
      }
      if (i===1) {
        check(game.phase==='levelUp','Нет награды за ключ');
        button('#cards .card').click();
        await frame();
      }
    }
    check(game.story?.zone==='forest','Не сработал переход');
    button('#autoFire').click();
    check(button('#autoFire').getAttribute('aria-pressed')==='true','Auto did not switch on');
    sessionStorage.setItem('villageHp',String(game.player.maxHp));
    sessionStorage.setItem('crossed','true');
    localStorage.setItem('nightMeadow.mode', 'classic');
    location.reload();
  }
} catch (error) { await reportBrowserResult(error); }
