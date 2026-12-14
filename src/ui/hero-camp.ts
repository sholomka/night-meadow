/**
 * Экран лагеря: портрет героя, уровень и опыт, дерево талантов и общие улучшения за золото.
 * Модуль только рисует и сообщает о выборах игрока; сохранение и состояние ведёт main.ts.
 */
import { HEROES, isHeroUnlocked, type CampaignProgress, type HeroId } from '../core/campaign';
import { HERO_PROGRESS, META_BALANCE } from '../core/config';
import {
  capstoneProgress, heroLevelXp, heroTalents, talentPoints, type HeroProgress, type TalentBranch, type TalentId,
} from '../core/hero-progress';
import { metaUpgradeCost, type MetaProgress, type MetaUpgradeId } from '../core/systems/meta';
import { loadout, type Inventory, type Item } from '../core/equipment';
import { drawAdornments } from '../render/adornments';
import type { Wardrobe } from './inventory';
import { drawHero } from '../render/hero';
import './talent-tree.css';
import { BASE_GEAR, heroTier, newLookText, nextHeroTier, tierReached, type HeroTier } from '../render/hero-tiers';

export interface CampData {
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

function drawPortrait(canvas: HTMLCanvasElement, heroId: HeroId, tier: number, items:readonly Item[]): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.translate(canvas.width / 2, canvas.height * 0.72);
  g.scale(2.4, 2.4);
  // Портрет рисуется тем же кодом, что и герой в забеге: видна ступень облика.
  drawHero(g, 0, 0, { walk: 0, run: 0, time: 1.3, facing: 1 }, heroId, { ...BASE_GEAR, tier });
  drawAdornments(g,items,heroId,1.3,1);
  g.restore();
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

  constructor(private readonly root: HTMLElement, private readonly handlers: CampHandlers) {}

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

    const title = h('h2', '', 'Camp');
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

    const portrait = h('canvas', 'camp-portrait');
    portrait.width = 120;
    portrait.height = 130;
    portrait.setAttribute('aria-hidden', 'true');
    portrait.dataset.tier = tier.id;
    if (this.reveal?.heroId === heroId) portrait.classList.add('camp-new-look');
    drawPortrait(portrait, heroId, tier.index, data.inventory ? loadout(data.inventory,heroId) : []);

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
    info.append(level, look, bar, xpText, pointsText, h('small', '', name.description));
    const head = h('div', 'camp-head');
    head.append(portrait, info);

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

    const done = h('button', 'go', 'Done');
    done.value = 'close';

    // Фокус и прокрутка сохраняются между перерисовками, чтобы клавиатурой можно было тратить подряд.
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : null;
    const scroll = this.root.scrollTop;
    const gear = data.inventory && data.wardrobe ? [data.wardrobe.render(data.inventory,heroId)] : [];
    this.root.replaceChildren(title, tabs, head, ...gear, tree, reset, shop, done);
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
