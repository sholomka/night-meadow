import type { HeroId } from '../core/campaign';
import { equip, gearSets, ITEMS, SLOTS, type Inventory, type Item, type Slot } from '../core/equipment';
import type { GameState } from '../core/types';
import { characterStats } from './character-stats';
import { gearArt } from './gear-art';
import './inventory.css';


function node<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='') {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=cls;
  return el;
}
function action(text:string,fn:()=>void) {
  const b=node('button',text);
  b.type='button';
  b.addEventListener('click',fn);
  return b;
}

export class Wardrobe {
  private slot?:Slot;
  private choice?:string;
  private hero?:HeroId;
  constructor(private change:(hero:HeroId,id:string)=>void) {}

  select(item:Item,hero:HeroId) {
    this.hero=hero;
    this.slot=item.slot;
    this.choice=item.id;
  }

  render(inv:Inventory, current:GameState, simulate:(inv:Inventory)=>GameState) {
    const hero=current.heroId;
    const owned=ITEMS.filter(i=>inv.owned.includes(i.id));
    if(!this.slot || this.hero!==hero) {
      this.hero=hero;
      this.slot=owned[0]?.slot ?? 'crown';
      this.choice=undefined;
    }
    const panel=node('section','','wardrobe');
    const title=node('header','Equipment');
    title.append(node('span',inv.owned.length+' / '+ITEMS.length+' collected'));
    const tabs=node('div','','gear-slots');
    const grid=node('div','','gear-grid');
    const detail=node('section','','gear-detail');
    detail.setAttribute('aria-live','polite');
    const reveal=()=>{
      if(matchMedia('(max-width:760px)').matches) detail.scrollIntoView({block:'nearest'});
    };
    panel.append(title,tabs,grid,detail);
    const worn=inv.equipped[hero];
    const sets=gearSets(current.equipment);
    const inspect=(item:Item)=>{
      this.choice=item.id;
      const active=worn[item.slot]===item.id;
      const available=inv.owned.includes(item.id);
      for(const tile of grid.querySelectorAll('button')) tile.setAttribute('aria-pressed',String(tile.dataset.preview===item.id));
      detail.style.setProperty('--gem',item.color);
      const info=node('div','','gear-title');
      const name=node('div');
      name.append(node('small',item.rarity+' · '+item.slot),node('h3',item.name),node('p',item.description));
      info.append(gearArt(item),name);
      detail.replaceChildren(info);
      const preview=available ? simulate(equip(inv,hero,item.id)) : current;
      const nextSets=gearSets(preview.equipment);
      for(const [index,set] of sets.entries()) {
        const next=nextSets[index]!;
        const selected=set.pieces.some(id=>id===item.id);
        if(!selected && set.count===next.count) continue;
        const group=node('div','','gear-set');
        const count=set.count===next.count ? String(set.count) : set.count+' → '+next.count;
        group.append(node('b',set.name+' · '+count+' / '+set.pieces.length));
        for(const [i,bonus] of set.bonuses.entries()) {
          const after=next.bonuses[i]!.active;
          const status=after===bonus.active ? (after?'Active':'') : after?'Gain':'Lose';
          group.append(node('span',bonus.required+' pieces · '+bonus.text+(status?' · '+status:''),
            after?'gain':bonus.active?'loss':''));
        }
        if(selected) {
          const members=node('details');
          members.append(node('summary','Set pieces'));
          for(const id of set.pieces) {
            const piece=ITEMS.find(i=>i.id===id)!;
            const label=worn[piece.slot]===id?'Worn':inv.owned.includes(id)?'Owned':'Locked';
            const link=action(piece.name+' · '+label,()=>{
              this.choice=id;
              chooseSlot(piece.slot);
              reveal();
              tabs.querySelector<HTMLButtonElement>('[data-slot="'+piece.slot+'"]')?.focus({preventScroll:true});
            });
            members.append(link);
          }
          group.append(members);
        }
        detail.append(group);
      }
      if(!available) {
        detail.append(node('p','Not collected yet. Find gear in elite chests or stage rewards. Bosses drop rarer items more often.','gear-hint'));
        return;
      }
      const old=current.equipment.find(i=>i.slot===item.slot);

      const comparison=node('div','','gear-compare');
      comparison.append(node('b',active?'If removed':old?'Replacing '+old.name:'Equipping in empty slot'));
      if(old && !active) comparison.append(node('p',old.description));
      const stats=characterStats(current,preview);
      // Вещи могут дать герою умения другого класса.
      for(const [id,label] of [['projectiles','Sparks per shot'],['pierce','Spark pierce'],
        ['orbitBlades','Lunar blades'],['lightningLevel','Lightning level']] as const) {
        const value=current.stats[id], next=preview.stats[id];
        if(value===next || stats.some(line=>line.id===id)) continue;
        stats.push({id,label,value:String(value),next:String(next),better:next>value,
          delta:(next>value?'+':'')+(next-value)});
      }
      for(const stat of stats) {
        if(stat.better===null) continue;
        const line=node('div');
        line.append(node('span',stat.label),node('span',stat.value+' → '+stat.next),
          node('strong',stat.delta,stat.better?'gain':'loss'));
        comparison.append(line);
      }
      const button=action(active?'Remove':old?'Replace':'Equip',()=>this.change(hero,item.id));
      button.dataset.item=item.id;
      button.setAttribute('aria-label',button.textContent+' '+item.name);
      detail.append(comparison,button);
    };
    const chooseSlot=(slot:Slot)=>{
      this.slot=slot;
      for(const tab of tabs.querySelectorAll('button')) tab.setAttribute('aria-pressed',String(tab.dataset.slot===slot));
      const choices=ITEMS.filter(item=>item.slot===slot);
      grid.replaceChildren();
      for(const item of choices) {
        const tile=action('',()=>{ inspect(item); reveal(); });
        const active=worn[slot]===item.id;
        const has=inv.owned.includes(item.id);
        tile.dataset.preview=item.id;
        tile.style.setProperty('--gem',item.color);
        tile.className=has?'':'unfound';
        tile.append(gearArt(item),node('small',active?'Worn':has?item.rarity:'Locked'));
        tile.setAttribute('aria-label',item.name+' · '+item.rarity+(active?' · worn':has?'':' · not collected'));
        tile.title=item.name;
        grid.append(tile);
      }
      inspect(choices.find(i=>i.id===this.choice) ?? choices.find(i=>i.id===worn[slot]) ??
        choices.find(i=>inv.owned.includes(i.id)) ?? choices[0]!);
    };
    for(const slot of SLOTS) {
      const currentItem=owned.find(i=>i.id===worn[slot]);
      const tab=action('',()=>{ chooseSlot(slot); reveal(); });
      tab.dataset.slot=slot;
      if(currentItem) {
        tab.style.setProperty('--gem',currentItem.color);
        tab.append(gearArt(currentItem));
      }
      tab.append(node('small',slot+' · '+owned.filter(i=>i.slot===slot).length),node('b',currentItem?.name??'Empty'));
      tabs.append(tab);
    }
    chooseSlot(this.slot);
    return panel;
  }
}
