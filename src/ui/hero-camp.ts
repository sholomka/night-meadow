/**
 * Экран лагеря: портрет героя, уровень и опыт, дерево талантов и общие улучшения за золото.
 * Модуль только рисует и сообщает о выборах игрока; сохранение и состояние ведёт main.ts.
 */
import { HEROES, isHeroUnlocked, type CampaignProgress, type HeroId } from '../core/campaign';
import { HERO_PROGRESS, META_BALANCE } from '../core/config';
import {
  heroLevelXp, heroTalents, talentPoints, type HeroProgress, type TalentBranch, type TalentId,
} from '../core/hero-progress';
import { metaUpgradeCost, type MetaProgress, type MetaUpgradeId } from '../core/systems/meta';
import { drawHero } from '../render/hero';
import { BASE_GEAR, heroTier, newLookText, type HeroTier } from '../render/hero-tiers';

export interface CampData {
  heroes: HeroProgress;
  meta: MetaProgress;
  campaign: CampaignProgress;
  heroId: HeroId;
  newLook: boolean;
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

function drawPortrait(canvas: HTMLCanvasElement, heroId: HeroId, tier: HeroTier): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.translate(canvas.width / 2, canvas.height * 0.68);
  g.scale(1.95, 1.95);
  drawHero(g, 0, 0, { walk: 0, run: 0, time: 0, facing: 1 }, heroId, { ...BASE_GEAR, tier: tier.index });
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

export class HeroCamp {
  private data: CampData | null = null;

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
    const tier = heroTier(xp.level);
    drawPortrait(portrait, heroId, tier);

    const info = h('div', 'camp-info');
    const name = HEROES.find((x) => x.id === heroId)!;
    const level = h('div', 'camp-level');
    level.id = 'campLevel';
    level.textContent = `${name.name} · level ${xp.level}${xp.level >= HERO_PROGRESS.maxLevel ? ' (max)' : ''}`;
    const bar = h('div', 'bar camp-xp');
    const fill = h('i');
    fill.style.width = xp.need ? `${Math.round((100 * xp.into) / xp.need)}%` : '100%';
    bar.append(fill);
    const xpText = h('small', '', xp.need ? `${xp.into} / ${xp.need} XP to the next level` : 'Maximum level reached');
    const pointsText = h('div', 'camp-points', `Talent points: ${points}`);
    pointsText.id = 'campPoints';
    pointsText.dataset.points = String(points);
    const look = h('div', 'camp-look', data.newLook ? newLookText(tier) : tier.name);
    if (data.newLook) {
      portrait.classList.add('camp-unlock');
      look.setAttribute('role', 'status');
    }
    info.append(level, look, bar, xpText, pointsText, h('small', '', name.description));
    const head = h('div', 'camp-head');
    head.append(portrait, info);

    const tree = h('div', 'camp-tree');
    for (const branch of Object.keys(HERO_PROGRESS.branches) as TalentBranch[]) {
      const column = h('div', 'camp-branch');
      column.append(h('div', 'sec', HERO_PROGRESS.branches[branch]));
      for (const talent of heroTalents(heroId).filter((t) => t.branch === branch)) {
        const have = record.talents[talent.id];
        const atMax = have >= talent.maxLevel;
        const button = h('button', 'camp-talent');
        button.type = 'button';
        button.dataset.talent = talent.id;
        button.dataset.level = String(have);
        button.disabled = atMax || points < 1;
        button.append(
          h('b', '', talent.name),
          h('span', 'lv', `${have}/${talent.maxLevel}`),
          h('small', '', talent.description),
        );
        button.addEventListener('click', () => this.handlers.onSpendTalent(heroId, talent.id));
        column.append(button);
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
    this.root.replaceChildren(title, tabs, head, tree, reset, shop, done);
    this.root.scrollTop = scroll;
    const key = focused?.talent ? `[data-talent="${focused.talent}"]` : focused?.meta ? `[data-meta="${focused.meta}"]` : null;
    const next = key ? this.root.querySelector<HTMLButtonElement>(key) : null;
    if (next && !next.disabled) next.focus();
  }
}
