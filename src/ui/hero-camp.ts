/**
 * Экран лагеря: портрет героя, уровень и опыт, дерево талантов и общие улучшения за золото.
 * Модуль только рисует и сообщает о выборах игрока; сохранение и состояние ведёт main.ts.
 */
import { forgePanel, applyForge } from './forge';
import { legacyPanel } from './legacy';
import { inspectHero } from './inspect';
import { runeTree } from './runes';
import { HEROES, isHeroUnlocked, type CampaignProgress, type HeroId } from '../core/campaign';
import { HERO_PROGRESS, META_BALANCE } from '../core/config';
import {
  capstoneProgress, heroLevelXp, heroTalents, talentPoints, type HeroProgress, type TalentBranch, type TalentId,
} from '../core/hero-progress';
import { metaUpgradeCost, type MetaProgress, type MetaUpgradeId } from '../core/systems/meta';
import type { Inventory } from '../core/equipment';
import { createGame } from '../core/game';
import { ULTIMATES } from '../core/systems/ultimate';
import { HeroPortrait } from '../render/portrait';
import { characterStats } from './character-stats';
import type { Wardrobe } from './inventory';
import './talent-tree.css';
import { heroTier, newLookText, nextHeroTier, tierReached, type HeroTier } from '../render/hero-tiers';

export interface CampData {
  story?: boolean;
  completed?: boolean;
  saveForge?:(inventory:Inventory,gold:number)=>void;
  inventory?: Inventory;
  wardrobe?: Wardrobe;
  heroes: HeroProgress;
  meta: MetaProgress;
  campaign: CampaignProgress;
  heroId: HeroId;
}

export interface CampHandlers {
  onSelectHero(id: HeroId): void;
  onSpendTalent(heroId: HeroId, talent: TalentId): void;
  onResetTalents(heroId: HeroId): void;
  onBuyMeta(id: MetaUpgradeId): void;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}


/** Подпись общего улучшения лавки: что даёт и сколько стоит. */
export function metaUpgradeLabel(meta: MetaProgress, id: MetaUpgradeId): { text: string; atMax: boolean; affordable: boolean } {
  const upgrade = META_BALANCE.upgrades[id];
  const level = meta.levels[id];
  const cost = metaUpgradeCost(meta, id);
  const atMax = level >= upgrade.maxLevel;
  const bonus = id === 'heart'
    ? `+${META_BALANCE.upgrades.heart.hpPerLevel} health`
    : `+${Math.round(100 * META_BALANCE.upgrades.speed.speedPerLevel)}% speed`;
  return {
    atMax,
    affordable: !atMax && meta.gold >= cost,
    text: atMax ? `${upgrade.name} · max` : `${upgrade.name} ${level}/${upgrade.maxLevel} · ${bonus} · ${cost} gold`,
  };
}

/** Подпись ступени облика под уровнем: текущая и когда откроется следующая. */
export function heroLookLabel(rank: number): string {
  const tier = heroTier(rank);
  const next = nextHeroTier(rank);
  return next ? `Look: ${tier.name} · next look at level ${next.minRank}: ${next.name}` : `Look: ${tier.name} · final look`;
}

/**
 * Запоминает уже показанную ступень каждого героя и сообщает о новой.
 * Первый взгляд на героя только запоминает: вспышка — лишь при росте уровня на глазах игрока.
 */
export class LookTracker {
  private readonly seen: Partial<Record<HeroId, number>> = {};

  observe(heroId: HeroId, rank: number): HeroTier | null {
    const before = this.seen[heroId];
    this.seen[heroId] = Math.max(before ?? 1, rank);
    return before === undefined ? null : tierReached(before, rank);
  }
}

export class HeroCamp {
  private data: CampData | null = null;
  private readonly looks = new LookTracker();
  /** Ступень, которую ещё надо торжественно показать (вспышка в лагере). */
  private reveal: { heroId: HeroId; tier: HeroTier } | null = null;
  private revealNode: HTMLElement | null = null;

  private portrait?: HeroPortrait;
  private page = 'Inventory';
  constructor(private readonly root: HTMLElement, private readonly handlers: CampHandlers) {
    root.closest('dialog')?.addEventListener('close',()=>this.portrait?.stop());
  }

  openInventory() { this.page = 'Inventory'; }

  update(data: CampData): void {
    this.data = data;
    this.render();
  }

  private render(): void {
    const data = this.data;
    if (!data) return;
    const { heroId, heroes, meta, campaign } = data;
    const record = heroes[heroId];
    const xp = heroLevelXp(record);
    const points = talentPoints(record);
    const tier = heroTier(xp.level);
    const reached = this.looks.observe(heroId, xp.level);
    if (reached) this.showReveal(heroId, reached);

    const title = h('h2', '', 'Character');
    title.id = 'campTitle';

    const tabs = h('div', 'camp-heroes');
    tabs.setAttribute('role', 'tablist');
    for (const hero of HEROES) {
      const open = isHeroUnlocked(campaign, hero.id);
      const tab = h('button', 'camp-hero', open ? hero.name : '???');
      tab.type = 'button';
      tab.dataset.hero = hero.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(hero.id === heroId));
      tab.disabled = !open;
      tab.addEventListener('click', () => this.handlers.onSelectHero(hero.id));
      tabs.append(tab);
    }

    const simulate=(inventory?:Inventory)=>{
      const s=createGame({story:data.story, heroId, heroProgress:heroes, campaign, meta, inventory, seed:1});
      applyForge(s);
      return s;
    };
    const current=simulate(data.inventory);
    const open=this.root.closest('dialog')?.open;
    if(open) this.portrait ??= new HeroPortrait();
    const portrait = this.portrait?.canvas ?? h('canvas');
    portrait.className='camp-portrait';
    portrait.setAttribute('aria-hidden', 'true');
    portrait.dataset.tier = tier.id;
    if (this.reveal?.heroId === heroId) portrait.classList.add('camp-new-look');

    const info = h('div', 'camp-info');
    const name = HEROES.find((x) => x.id === heroId)!;
    const level = h('div', 'camp-level');
    level.id = 'campLevel';
    level.textContent = `${name.name} · level ${xp.level}${xp.level >= HERO_PROGRESS.maxLevel ? ' (max)' : ''}`;
    const look = h('small', 'camp-look', heroLookLabel(xp.level));
    look.id = 'campLook';
    look.dataset.tier = tier.id;
    const bar = h('div', 'bar camp-xp');
    const fill = h('i');
    fill.style.width = xp.need ? `${Math.round((100 * xp.into) / xp.need)}%` : '100%';
    bar.append(fill);
    const xpText = h('small', '', xp.need ? `${xp.into} / ${xp.need} XP to the next level` : 'Maximum level reached');
    const pointsText = h('div', 'camp-points', `Talent points: ${points}`);
    pointsText.id = 'campPoints';
    pointsText.dataset.points = String(points);
    const power=ULTIMATES[heroId];
    const effect={
      mage:'Arcane blast',warden:'Repels enemies',seer:'Restores up to '+ULTIMATES.seer.heal+' HP',
      knight:'Slows enemies for '+ULTIMATES.knight.frostDuration+'s',
      sovereign:'Pulls enemies toward the center',
    }[heroId];
    info.append(level,look,bar,xpText,pointsText,h('small','signature',power.name+' · '+power.damage+' damage'),h('small','',effect));
    const head = h('div', 'camp-head');
    const inspect = h('button','inspect-hero');
    inspect.type = 'button';
    inspect.setAttribute('aria-label','Inspect '+name.name);
    inspect.append(portrait,h('span','','Inspect'));
    inspect.onclick = () => {
      if (this.portrait) inspectHero(this.portrait,current,tier.index,name.name);
    };
    head.append(inspect, info);
    const stats=h('div','sheet-stats');
    for (const line of characterStats(current)) {
      const row=h('div');
      row.append(h('span','',line.label),h('b','',line.value));
      stats.append(row);
    }
    const profile=h('section','sheet-profile');
    profile.append(head,h('h3','','Starting stats'),stats);

    const tree = h('div', 'camp-tree');
    const talents = heroTalents(heroId);
    for (const branch of Object.keys(HERO_PROGRESS.branches) as TalentBranch[]) {
      const column = h('div', 'camp-branch');
      const label = HERO_PROGRESS.branches[branch];
      const roots = h('div', 'camp-roots');
      column.append(h('div', 'sec', label), roots);
      for (const talent of talents.filter((t) => t.branch === branch)) {
        const have = record.talents[talent.id];
        const atMax = have >= talent.maxLevel;
        const gate = capstoneProgress(record, talent.id);
        const button = h('button', 'camp-talent');
        button.type = 'button';
        button.dataset.talent = talent.id;
        button.dataset.level = String(have);
        button.disabled = atMax || points < 1 || !!gate?.locked;
        if (gate) {
          button.dataset.capstone = atMax ? 'owned' : gate.locked ? 'locked' : 'open';
          button.append(h('span', 'camp-capstone-label', atMax ? 'Mastered' : 'Capstone · 1 point'));
        }
        button.append(
          h('b', '', talent.name),
          h('span', 'lv', `${have}/${talent.maxLevel}`),
          h('small', '', talent.description),
        );
        button.addEventListener('click', () => this.handlers.onSpendTalent(heroId, talent.id));
        if (gate && !atMax) {
          const requirement = gate.locked
            ? `Requires ${gate.required} points in ${label} · ${gate.invested}/${gate.required}`
            : points ? 'Ready to learn' : 'Unlocked · Need 1 free point';
          button.append(h('small', 'camp-requirement', requirement));
        }
        (gate ? column : roots).append(button);
      }
      tree.append(column);
    }

    const reset = h('button', 'snd', 'Reset talents');
    reset.type = 'button';
    reset.id = 'campReset';
    reset.disabled = !Object.values(record.talents).some((v) => v > 0);
    reset.addEventListener('click', () => this.handlers.onResetTalents(heroId));

    const shop = h('div', 'camp-shop');
    const gold = h('output', 'camp-gold', `Gold: ${meta.gold}`);
    gold.id = 'gold';
    shop.append(h('div', 'sec', 'Shared upgrades (all heroes)'), gold);
    for (const id of ['heart', 'speed'] as const) {
      const label = metaUpgradeLabel(meta, id);
      const button = h('button', 'snd', label.text);
      button.type = 'button';
      button.dataset.meta = id;
      button.disabled = !label.affordable;
      button.addEventListener('click', () => this.handlers.onBuyMeta(id));
      shop.append(button);
    }

    const done = h('button', 'snd', 'Done');
    done.value = 'close';
    const header=h('div','sheet-header');
    header.append(title,h('span','',meta.gold+' gold'),done);

    // Фокус и прокрутка сохраняются между перерисовками, чтобы клавиатурой можно было тратить подряд.
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : null;
    const scroll = this.root.scrollTop;
    const gear=data.inventory && data.wardrobe?.render(data.inventory,current,simulate);
    const talentsPage=h('section','sheet-talents');
    talentsPage.append(tree,reset);
    const pages = new Map([['Talents',talentsPage],['Shop',shop]]);
    pages.set('Runes',runeTree(heroId,xp.level));
    if(gear) pages.set('Inventory',gear);
    if(data.saveForge && data.inventory) pages.set('Forge',forgePanel({
      hero:heroId, inventory:data.inventory, gold:meta.gold, save:data.saveForge,
    }));
    pages.set('Legacy',legacyPanel(!!data.completed));
    if(!pages.has(this.page)) this.page='Talents';
    const pane=h('div','sheet-pane');
    const nav=h('nav','sheet-nav');
    nav.style.gridTemplateColumns='repeat(3,minmax(0,1fr))';
    const select=(key:string)=>{
      this.page=key;
      for(const [id,body] of pages) body.hidden=id!==key;
      for(const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.page===key));
    };
    for(const key of ['Inventory','Talents','Runes','Forge','Shop','Legacy']) {
      if(!pages.has(key)) continue;
      const button=h('button','',key==='Talents' && points ? key+' · '+points : key);
      button.type='button';
      button.dataset.page=key;
      button.addEventListener('click',()=>{
        select(key);
        if(matchMedia('(max-width:760px)').matches) nav.scrollIntoView({block:'start'});
      });
      nav.append(button);
    }
    select(this.page);
    pane.append(nav,...pages.values());
    this.root.replaceChildren(header,tabs,profile,pane);
    if(open) this.portrait?.show(current,tier.index);
    this.root.scrollTop = scroll;
    const key = focused?.talent ? `[data-talent="${focused.talent}"]` : focused?.meta ? `[data-meta="${focused.meta}"]` : null;
    const next = key ? this.root.querySelector<HTMLButtonElement>(key) : null;
    if (next && !next.disabled) next.focus();
  }

  /**
   * Вспышка «New look: Adept» поверх лагеря. Узел живёт вне перерисовок формы, поэтому трата
   * талантов не перезапускает анимацию; если лагерь закрыт, CSS-анимация начнётся при открытии.
   */
  private showReveal(heroId: HeroId, tier: HeroTier): void {
    this.reveal = { heroId, tier };
    this.revealNode?.remove();
    const node = h('div', 'camp-reveal');
    node.id = 'campReveal';
    node.dataset.tier = tier.id;
    node.setAttribute('role', 'status');
    node.append(h('b', '', newLookText(tier)), h('small', '', `${HEROES.find((x) => x.id === heroId)!.name} looks stronger`));
    node.addEventListener('animationend', () => {
      node.remove();
      if (this.revealNode === node) { this.revealNode = null; this.reveal = null; }
      this.root.querySelector('.camp-new-look')?.classList.remove('camp-new-look');
    });
    (this.root.parentElement ?? this.root).append(node);
    this.revealNode = node;
  }
}
