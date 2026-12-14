import type { HeroId } from '../core/campaign';
import { ITEMS, type Inventory, type Slot } from '../core/equipment';
import './inventory.css';

const symbols = {
  crown: 'M3 9L10 15L16 5L22 15L29 9L25 24H7Z M7 20H25M16 12L19 16L16 19L13 16Z',
  mantle: 'M12 5H20L28 10L23 14L27 27L16 23L5 27L9 14L4 10Z M12 5L16 12L20 5 M16 12V23 M8 10L16 15L24 10',
  relic: 'M16 2L27 15L16 30L5 15Z M16 8L21 15L16 23L11 15Z M5 15H11M21 15H27',
};
const slots: Slot[] = ['crown','mantle','relic'];

function icon(slot:Slot) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 32 32');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',symbols[slot]);
  svg.append(path);
  return svg;
}

function node<K extends keyof HTMLElementTagNameMap>(tag:K,text:string) {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}

export class Wardrobe {
  private slot: Slot | null = null;
  private hero?: HeroId;
  constructor(private change:(hero:HeroId,id:string)=>void) {}

  render(inv:Inventory, hero:HeroId) {
    if(this.hero!==hero) this.slot=null;
    this.hero=hero;
    const panel=node('section','');
    panel.className='wardrobe';
    const title=node('header','Equipment');
    title.append(node('span',inv.owned.length+' / '+ITEMS.length+' found'));
    const tabs=node('div','');
    const list=node('div','');
    list.className='gear-list';
    panel.append(title,tabs,list);
    const owned=ITEMS.filter(item=>inv.owned.includes(item.id));
    const worn=inv.equipped[hero];
    const select=(slot:Slot|null)=>{
      this.slot=slot;
      for(const tab of tabs.children) tab.setAttribute('aria-expanded',String((tab as HTMLElement).dataset.slot===slot));
      list.replaceChildren();
      if(!slot) return;
      const choices=owned.filter(item=>item.slot===slot);
      const equipped=worn[slot];
      choices.sort((a,b)=>Number(b.id===equipped)-Number(a.id===equipped));
      for(const item of choices) {
        const row=node('div','');
        row.style.setProperty('--gem',item.color);
        const info=node('div','');
        const name=node('strong',item.name);
        name.append(node('small',item.rarity));
        info.append(name,node('span',item.description));
        const active=equipped===item.id;
        const button=node('button',active?'Remove':'Equip');
        button.type='button';
        button.dataset.item=item.id;
        button.setAttribute('aria-label',button.textContent+' '+item.name);
        button.addEventListener('click',()=>this.change(hero,item.id));
        row.append(icon(item.slot),info,button);
        list.append(row);
      }
      if(owned.length && !choices.length) list.append(node('p','Open elite chests or clear a stage to find gear. Bosses guard rarer treasures.'));
    };
    for(const slot of slots) {
      const current=owned.find(item=>item.id===worn[slot]);
      const count=owned.filter(item=>item.slot===slot).length;
      const tab=node('button','');
      tab.type='button';
      tab.dataset.slot=slot;
      if(current) tab.style.setProperty('--gem',current.color);
      tab.append(icon(slot),node('small',slot+' · '+count),node('b',current?.name??'Empty'));
      tab.addEventListener('click',()=>select(slot===this.slot?null:slot));
      tabs.append(tab);
    }
    select(this.slot);
    if(!owned.length) panel.append(node('p','Find equipment in elite chests and stage rewards.'));
    return panel;
  }
}
