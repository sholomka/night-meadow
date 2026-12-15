import type { GameState } from '../core/types';
import { area } from '../core/areas';
import { sentinel } from '../core/systems/encounters';
import './arrival.css';

// Один титр между локациями и при выходе стража. Не блокирует управление.
export class Arrival {
  private stage = document.createElement('div');
  private until = 0;
  constructor(view:HTMLElement) {
    this.stage.className = 'arrival';
    this.stage.setAttribute('role','status');
    this.stage.hidden = true;
    view.append(this.stage);
  }

  show(s:GameState, boss:boolean, reduced:boolean) {
    if (!s.story) return;
    const zone = s.story.zone;
    const name = area(zone,s.levelId).name;
    const title = document.createElement('strong');
    const caption = document.createElement('small');
    caption.textContent = boss ? 'Guardian of ' + name : 'Beyond the gate';
    title.textContent = boss ? (zone === 'bridge' ? (s.chapterId==='meadow'?'The Toll Keeper':'Gate Guardian') : sentinel(s.levelId).name) : name;
    this.stage.classList.toggle('arrival-boss',boss);
    this.stage.replaceChildren(caption,title);
    this.stage.hidden = false;
    this.until = reduced ? 0 : performance.now() + (boss ? 1300 : 650);
    for (const animation of this.stage.getAnimations()) animation.cancel();
    const anim = this.stage.animate(reduced ? [{opacity:1},{opacity:1}] : [
      {opacity:boss ? 0 : 1,offset:0},
      {opacity:1,offset:.16},{opacity:1,offset:.68},{opacity:0,offset:1}
    ],{duration:boss ? 2350 : 1750});
    anim.onfinish = () => { this.stage.hidden = true; };
  }
  clear() {
    this.stage.hidden = true;
    this.until = 0;
  }
  speed(now:number) {
    return 1 - .78 * Math.min(1,Math.max(0,(this.until-now)/500));
  }
}
