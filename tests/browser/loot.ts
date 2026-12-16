import '../../src/main';
import { game } from './upgrade-cards-fixture';
import { reportBrowserResult } from './report-result';
import { spawnEnemy } from '../../src/core/systems/spawning';
import { ITEMS } from '../../src/core/equipment';

const frame=()=>new Promise<number>(requestAnimationFrame);
const click=(selector:string)=>document.querySelector<HTMLButtonElement>(selector)!.click();
const verify=(ok:boolean,msg:string)=>{if(!ok) throw Error(msg);};
const key='night-meadow-equipment-v1';
try {
  const saved=sessionStorage.getItem('gear-id');
  click('#startB');
  game.gems=[];
  if(saved) {
    verify(game.equipment.length===1 && game.equipment[0]?.id===saved,'Комплект не применился после перезагрузки');
    game.chests.push({x:game.player.x,y:game.player.y,collected:false});
    document.querySelector('#introO')!.dispatchEvent(new PointerEvent('pointerdown'));
    await frame();
    verify(!document.querySelector('#loot')?.textContent?.includes('Yours to keep'),'Обучение повторилось');
    verify(!localStorage.getItem('night-meadow-first-gear'),'Осталась подсказка о первом предмете');
    await reportBrowserResult();
  } else {
    game.chests.push({x:game.player.x,y:game.player.y,collected:false});
    document.querySelector('#introO')!.dispatchEvent(new PointerEvent('pointerdown'));
    await frame();
    const id=JSON.parse(localStorage.getItem(key)!).owned[0];
    const item=ITEMS.find(i=>i.id===id)!;
    verify(document.querySelector('#loot')?.textContent?.includes(item.name)===true,'Не показана находка');
    verify(document.querySelector('#loot')?.textContent?.includes('Yours to keep')===true,'Нет обучения в сундуке');
    click('#cards button');
    game.player.hp=1;
    game.fireTimer=10;
    game.projectiles=[];
    game.stats.orbitBlades=game.stats.lightningLevel=0;
    spawnEnemy(game,'golem',{x:game.player.x,y:game.player.y});
    await frame();
    verify(game.phase==='dead','Ожидалось поражение');
    const recap=document.querySelector('#deathRecap')!;
    verify(recap.checkVisibility() && recap.textContent!.includes('Grave Golem') && recap.textContent!.includes('Close contact'),'Нет причины смерти');
    verify(recap.textContent!.includes('Lantern Village · start of the level'),'Неверная точка повтора без сохранения');
    click('#lootGuide button');
    verify(!!document.querySelector('.gear-guide'),'Нет обучения при первой примерке');
    verify(!!document.querySelector('[data-preview="'+id+'"][aria-pressed=true]'),'Первая находка не выбрана');
    verify(document.querySelectorAll('.sheet-stats b').length>=8,'Нет характеристик');
    click('[data-slot="'+item.slot+'"]');
    const selector='[data-item="'+id+'"]';
    click(selector);
    verify(!document.querySelector('.gear-guide, #lootGuide'),'Обучение осталось после экипировки');
    verify(document.querySelector(selector)?.textContent==='Remove','Нет кнопки снятия');
    verify(JSON.parse(localStorage.getItem(key)!).equipped.mage[item.slot]===id,'Не сохранена экипировка');
    const camp=document.querySelector('#camp')!;
    verify(camp.scrollWidth<=camp.clientWidth+1,'Горизонтальная прокрутка лагеря');
    click(selector);
    verify(!JSON.parse(localStorage.getItem(key)!).equipped.mage[item.slot],'Не удалось снять предмет');
    click(selector);
    sessionStorage.setItem('gear-id',id);
    location.reload();
  }
} catch(error) { await reportBrowserResult(error); }
