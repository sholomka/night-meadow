/**
 * Отрисовка на canvas. Читает GameState, но никогда его не меняет.
 * Визуальные эффекты (цифры урона, частицы, тряска) живут только здесь.
 *
 * Жуткая ночь: вокруг мага тёплый круг света, дальше густая (но не чёрная) тьма.
 * Враги читаются цветом тела и холодной лунной обводкой, глаза светятся поверх ночи.
 *
 * Слои кадра: земля → туман → враги и маг → темнота ночи (светлее у мага) → мгла поверх тьмы → погода и тонировка локации →
 * аддитивный свет (огонёк посоха, грибы, огоньки, светлячки и искры, обводка и глаза врагов, снаряды, клинки, кристаллы, молния) →
 * цифры урона → искажение при низком здоровье → виньетка → красная рамка →
 * кровавая луна → рассвет → снаряды стража, надписи, джойстик.
 */
import { SpellEffects } from './grimoire';
import { flatTown, storyGuide } from './story-guide';
import { drawGuide } from './route-guide';
import { sentinel } from '../core/systems/encounters';
import { BOSS, BOSS_NAMES, ELITE, ENEMIES, LUNAR_EVOLUTION, RUN_LENGTH } from '../core/config';
import { enemyRadius } from '../core/systems/elites';
import type { Enemy, GameEvent, GameState } from '../core/types';
import { orbitBladePosition } from '../core/systems/weapons';
import { hasLunarEvolution } from '../core/systems/evolution';
import { drawAdornments } from './adornments';
import { CombatEffects } from './combat-effects';
import { drawEliteEffects } from './elites';
import type { Joystick } from '../input/input';
import { CreatureSprites } from './creatures';
import { Effects } from './effects';
import { BIOMES, chapterLook } from './biomes';
import { BOSS_LOOKS, bossPose, type BossLook } from './bosses';
import { drawHamlet } from './hamlet';
import { drawWeather, Weather } from './weather';
import { drawWeatherEvents, fogLightScale } from './weather-events';
import { HERO_LIGHT, drawHero, heroLightAt, heroLook, type HeroLight } from './hero';
import type { HeroId } from '../core/campaign';
import { getLevel } from '../core/levels';
import { HERO_TIERS, heroGear, heroScale, runOrbs } from './hero-tiers';
import { Meadow } from './meadow';
import { HORROR, clamp01, heartbeat, lowHealthIntensity, nightAlpha, twitchOffset } from './horror';
import { GlowCache, makeLayer, rgb, type Layer } from './sprites';

import { drawFireRing } from './fire-ring';
import { ReplayGhostView } from './replay-ghost';

interface FloatText { critical?: boolean; x: number; y: number; text: string; life: number }
/** Момент, когда герой в забеге перешёл на новую ступень облика. Время — игровое. */
interface Ascension { start: number; name: string }
/** Длительность вспышки нового облика, секунды игрового времени. */
const ASCENSION_LIFE = 1.8;
/** Короткая вспышка на каждом новом уровне забега, секунды игрового времени. */
const LEVEL_PULSE_LIFE = 0.9;
/** Разряд молнии: ломаная с заранее выбранными изломами, чтобы не дрожала каждый кадр. */
interface Bolt { points: { x: number; y: number }[]; life: number }

const BOLT_LIFE = 0.15;
/** Крупные крепкие враги: над ними полоса здоровья, когда их ранили. */
const HEALTH_BAR_KINDS: ReadonlySet<Enemy['kind']> = new Set<Enemy['kind']>(['golem', 'iceGolem', 'lurker', 'gargoyle']);
const BOSS_ANNOUNCEMENT_LIFE = 2.5;
const FROST_LIFE = 0.6;
/** За сколько секунд до рассвета небо начинает светлеть (чисто визуально). */
const DAWN_GLOW = 30;
/** Запас за краем экрана, в котором враги ещё рисуются (тени и крылья выступают за радиус). */
const CULL_MARGIN = 70;
/**
 * Темнота ночи: цвет и радиус светового круга (доля меньшей стороны экрана, с пределами).
 * Плотность тьмы по расстоянию — nightAlpha() в horror.ts.
 */
const NIGHT = { share: 0.75, min: 320, max: 620 } as const;
/** Сколько точек градиента тьмы берём из nightAlpha(). */
const NIGHT_STOPS = 10;
const WARM_LIGHT = HORROR.ember;
/** Цифры урона цвета кости. */
const TEXT_COLOR = HORROR.bone;
/** Шрифт надписей на canvas: Pixelify Sans плохо читает кириллицу мелким кеглем. */
const CANVAS_FONT = '"Philosopher", "Inter", sans-serif';

export class Renderer {
  private spells = new SpellEffects();
  private combat = new CombatEffects();
  private replayGhost = new ReplayGhostView();
  private g: CanvasRenderingContext2D;
  private w = 800;
  private h = 500;
  private dpr = 1;
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private bossAnnouncement = 0;
  private texts: FloatText[] = [];
  private heroTierShown = -1;
  private heroLevelShown = 0;
  private levelPulse = -Infinity;
  private ascension: Ascension | null = null;
  private bolts: Bolt[] = [];
  private frost: { x: number; y: number; radius: number; age: number } | null = null;
  private effects = new Effects();
  private glow!: GlowCache;
  private creatures!: CreatureSprites;
  private meadow!: Meadow;
  /** Погода текущей локации: частицы живут здесь, а не в GameState. */
  private weather = new Weather(BIOMES.meadow.weather);
  private gemSprites = new Map<string, Layer>();
  /** Анимация бега мага: считаем по смещению между кадрами, логика об этом не знает. */
  private hero = { x: 0, y: 0, time: 0, walk: 0, run: 0 };
  /** Враги в кадре: второй проход рисует их глаза поверх темноты. */
  private visible: Enemy[] = [];
  private moon: { layer: Layer; size: number } | null = null;
  /** Игрок просит меньше движения: без тряски, подёргиваний и искажения, пульс рамки замирает. */
  private reducedMotion = false;

  constructor(private canvas: HTMLCanvasElement) {
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Canvas 2D is unavailable');
    this.g = g;
    this.buildCaches();
    const media = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (media) {
      this.reducedMotion = media.matches;
      media.addEventListener?.('change', (e) => { this.reducedMotion = e.matches; });
    }
  }

  /** Спрайты зависят от devicePixelRatio: пересобираем их, когда он меняется. */
  private buildCaches(): void {
    this.glow = new GlowCache(this.dpr);
    this.creatures = new CreatureSprites(this.dpr);
    this.meadow = new Meadow(this.dpr, this.glow, this.meadow?.biome);
    this.gemSprites.clear();
    this.moon = null;
  }

  /** Подгоняет canvas под размер контейнера; возвращает размер в CSS-пикселях. */
  aim(s: GameState, x: number, y: number, drag: boolean) {
    return drag ? {x,y} : { x:x-this.w/2+this.camX-s.player.x, y:y-this.h/2+this.camY-s.player.y };
  }

  resize(width: number, height: number): { w: number; h: number } {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (dpr !== this.dpr) {
      this.dpr = dpr;
      this.buildCaches();
    }
    this.w = width;
    this.h = height;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    return { w: width, h: height };
  }

  reset(state: GameState): void {
    this.combat.reset();
    this.replayGhost.reset();
    this.spells.reset();
    this.camX = state.player.x;
    this.camY = state.player.y;
    this.texts = [];
    this.effects.clear();
    this.bolts = [];
    this.frost = null;
    this.shake = 0;
    this.bossAnnouncement = 0;
    this.hero = { x: state.player.x, y: state.player.y, time: state.time, walk: 0, run: 0 };
    // Стартовый облик забега показываем без вспышки.
    this.heroTierShown = heroGear(state).tier;
    this.heroLevelShown = state.player.level;
    this.levelPulse = -Infinity;
    this.ascension = null;
  }

  handleEvents(events: GameEvent[]): void {
    this.combat.handle(events);
    for (const e of events) if (e.type === 'spell') this.spells.add(e);
    for (const ev of events) {
      if (ev.type === 'enemyHit') {
        this.texts.push({ x: ev.x, y: ev.y - 10, critical: ev.critical, text: (ev.shatter ? "SHATTER " : "") + String(Math.round(ev.amount * 10) / 10), life: 0.6 });
        this.effects.hit(ev.x, ev.y);
      } else if (ev.type === 'enemyKilled') {
        const def = ENEMIES[ev.kind];
        this.effects.death(ev.x, ev.y, def.color, def.radius);
      } else if (ev.type === 'playerHit') {
        this.shake = 0.2;
      } else if (ev.type === 'frostPulse') {
        this.frost = { ...ev, age: 0 };
      } else if (ev.type === 'lightning') {
        this.bolts.push({ points: jagged(ev.points), life: BOLT_LIFE });
      } else if (ev.type === 'bossSpawn') {
        this.bossAnnouncement = BOSS_ANNOUNCEMENT_LIFE;
      }
    }
  }

  /** Анимация эффектов идёт и на паузе выбора улучшения, поэтому отдельно от логики. */
  updateEffects(dt: number): void {
    this.spells.update(dt);
    for (const t of this.texts) { t.life -= dt; t.y -= 30 * dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.effects.update(dt);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    if (this.frost) {
      this.frost.age += dt;
      if (this.frost.age >= FROST_LIFE) this.frost = null;
    }
    this.shake = Math.max(0, this.shake - dt);
    this.bossAnnouncement = Math.max(0, this.bossAnnouncement - dt);
    this.weather.update(dt);
  }

  draw(state: GameState, joystick: Joystick | null, joyRadius: number): void {
    const g = this.g;
    const { w: W, h: H } = this;
    const p = state.player;
    const t = state.time;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.camX += (p.x - this.camX) * 0.15;
    this.camY += (p.y - this.camY) * 0.15;
    const shaking = this.shake > 0 && !this.reducedMotion;
    const sx = shaking ? (Math.random() - 0.5) * 8 : 0;
    const sy = shaking ? (Math.random() - 0.5) * 8 : 0;
    const ox = W / 2 - this.camX + sx;
    const oy = H / 2 - this.camY + sy;
    const hx = p.x + ox, hy = p.y + oy;
    const dawn = state.endless ? 0 : dawnProgress(t);
    // Туман сжимает круг света героя: видимость падает.
    const lightRadius = this.lightRadius() * fogLightScale(state);
    // Глава может смениться между забегами: земля другой главы запекается заново.
    const biome = BIOMES[chapterLook(state.chapterId)];
    if (this.meadow.biome !== biome) this.meadow = new Meadow(this.dpr, this.glow, biome);
    this.meadow.setStage(getLevel(state.levelId).stage);
    if (this.weather.kind !== biome.weather) this.weather = new Weather(biome.weather);
    const bossLook = BOSS_LOOKS[biome.id];

    // Мир: земля, туман, осколки, враги, маг.
    this.meadow.drawGround(g, this.camX, this.camY, ox, oy, W, H);
    flatTown(g,state,ox,oy);
    this.meadow.drawFog(g, this.camX, this.camY, ox, oy, W, H, t);
    this.effects.drawSolid(g, ox, oy);
    this.drawEnemies(state, ox, oy, bossLook);

    // Ночь: дальше от мага мир тонет в тьме, но силуэты различимы.
    this.drawNight(hx, hy, lightRadius, dawn);
    // Бледная мгла стелется и по тьме: силуэты угадываются, но не видны.
    this.meadow.drawFog(g, this.camX, this.camY, ox, oy, W, H, t, 0.32);
    // Погода над миром и тонировка света локации: по одному кадру видно, где герой.
    this.weather.draw(g, this.glow, 'solid', W, H, this.camX, this.camY);
    this.drawTint(biome.tint, biome.tintAlpha * (1 - dawn * 0.7), hx, hy, lightRadius);
    // Аура элит и стрелка роя поверх ночи, чтобы не тонули в темноте.
    drawEliteEffects(g, state, ox, oy, W, H);

    // Свет: аддитивное смешивание, перекрытия складываются в яркое сияние.
    g.globalCompositeOperation = 'lighter';
    const flicker = 1 + Math.sin(t * 9) * 0.03 + Math.sin(t * 23) * 0.02;
    g.globalAlpha = 0.55;
    this.glow.draw(g, WARM_LIGHT, hx, hy - 4, (125 + dawn * 60) * flicker);
    g.globalAlpha = 1;
    this.meadow.drawGlows(g, this.camX, this.camY, ox, oy, W, H, t);
    this.weather.draw(g, this.glow, 'glow', W, H, this.camX, this.camY);
    this.meadow.drawWatchers(g, this.camX, this.camY, ox, oy, W, H, t, hx, hy, lightRadius * 0.5, dawn);
    this.drawEnemyEyes(state, ox, oy);
    if (this.frost) this.drawFrostPulse(this.frost, ox, oy);
    this.drawBossAura(state, ox, oy, t, bossLook);
    this.drawGemGlows(state, ox, oy, t);
    this.drawBladeGlows(state, ox, oy);
    drawFireRing(g, state.fireRing, ox, oy);
    this.drawProjectiles(state, ox, oy);
    this.drawBolts(ox, oy);
    this.effects.drawGlow(g, this.glow, ox, oy);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    this.replayGhost.draw(g, state, v => v.x + ox, v => v.y + oy, 1);
    // Свет поля и частицы остаются за силуэтом героя.
    const orb = this.drawHero(state, hx, hy);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.65;
    this.glow.draw(g, orb.color, orb.x, orb.y, 12 * flicker);
    g.restore();

    // Яркие предметы поверх темноты: кристаллы и клинки не теряются в ночи.
    this.drawGems(state, ox, oy);
    this.drawBlades(state, ox, oy);

    g.font = `bold 14px ${CANVAS_FONT}`; g.textAlign = 'center'; g.fillStyle = TEXT_COLOR;
    for (const tx of this.texts) {
      g.globalAlpha = Math.min(1, tx.life * 3);
      if (tx.critical) {
        g.save();
        g.font = `bold 19px ${CANVAS_FONT}`;
        g.fillStyle = '#ffc347'; g.strokeStyle = '#260d04'; g.lineWidth = 3;
        g.strokeText('CRIT '+tx.text, tx.x + ox, tx.y + oy);
        g.fillText('CRIT '+tx.text, tx.x + ox, tx.y + oy);
        g.restore();
      } else g.fillText(tx.text, tx.x + ox, tx.y + oy);
    }
    g.globalAlpha = 1;

    const danger = lowHealthIntensity(p.hp, p.maxHp) * (1 - dawn * 0.6);
    this.drawDistortion(danger, t);

    // Виньетка: углы кадра тонут в черноте, середина экрана открыта.
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(2, 2, 5, 0)'); vg.addColorStop(1, `rgba(2, 2, 5, ${0.8 - dawn * 0.4})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    this.drawDangerFrame(danger, t);
    this.drawBloodMoon(dawn);
    this.drawDawn(dawn);
    drawWeatherEvents(g, state, W, H, v => v.x + ox, v => v.y + oy, 1, 1, this.reducedMotion);
    this.drawBossProjectiles(state.bossProjectiles, ox, oy, bossLook);
    if (state.story) {
      drawHamlet(g,state,v=>v.x+ox,v=>v.y+oy,1,1);
      drawWeather(g,state,W,H,this.reducedMotion);
    }
    storyGuide(g,state,v=>v.x+ox,v=>v.y+oy,1,1,W,H);
    if (!state.story) this.drawBossAnnouncement(state.adventure ? sentinel(state.levelId).name : BOSS_NAMES[biome.id]);
    drawGuide(g,state,v=>v.x+ox,v=>v.y+oy,1,1,W,H);

    this.combat.draw(g,state,v=>v.x+ox,v=>v.y+oy,1,1,this.reducedMotion);
    this.spells.draw(g,v=>v.x+ox,v=>v.y+oy,1,1,this.reducedMotion);
    if (joystick) {
      const len = Math.hypot(joystick.dx, joystick.dy) || 1;
      const k = Math.min(joyRadius, len) / len;
      g.strokeStyle = 'rgba(217, 211, 195, 0.35)'; g.lineWidth = 2;
      g.beginPath(); g.arc(joystick.x0, joystick.y0, joyRadius, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(217, 211, 195, 0.28)';
      g.beginPath(); g.arc(joystick.x0 + joystick.dx * k, joystick.y0 + joystick.dy * k, 16, 0, Math.PI * 2); g.fill();
    }
  }

  /**
   * Цветной свет локации: мягкое наложение не гасит тьму. У мага окно остаётся тёплым,
   * цвет локации набирает силу к краю света — холод гор и зелень топи вокруг огонька посоха.
   */
  private drawTint(color: string, alpha: number, hx: number, hy: number, radius: number): void {
    if (alpha <= 0) return;
    const g = this.g;
    const [r, gg, b] = rgb(color);
    const tint = g.createRadialGradient(hx, hy, radius * 0.2, hx, hy, radius);
    tint.addColorStop(0, `rgba(${r}, ${gg}, ${b}, 0)`);
    tint.addColorStop(1, `rgba(${r}, ${gg}, ${b}, ${alpha})`);
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = tint;
    g.fillRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  /** Радиус, за которым тьма самая густая. */
  private lightRadius(): number {
    return Math.max(NIGHT.min, Math.min(NIGHT.max, Math.min(this.w, this.h) * NIGHT.share));
  }

  /** Темнота с прозрачным «окном» вокруг мага по профилю nightAlpha(); к рассвету рассеивается. */
  private drawNight(hx: number, hy: number, radius: number, dawn: number): void {
    const g = this.g;
    const night = g.createRadialGradient(hx, hy, 0, hx, hy, radius);
    for (let i = 0; i <= NIGHT_STOPS; i++) {
      const f = i / NIGHT_STOPS;
      night.addColorStop(f, `rgba(${this.meadow.biome.night}, ${nightAlpha(f * radius, radius, dawn).toFixed(3)})`);
    }
    g.fillStyle = night;
    g.fillRect(0, 0, this.w, this.h);
  }

  /**
   * Низкое здоровье: мир едва заметно двоится и плывёт. Медленно (около 1 Гц),
   * при prefers-reduced-motion выключено.
   */
  private drawDistortion(k: number, t: number): void {
    if (k <= 0.05 || this.reducedMotion) return;
    const g = this.g;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.2 * k;
    const dx = Math.sin(t * 1.3) * 3.5 * k * this.dpr;
    const dy = Math.cos(t * 0.9) * 2 * k * this.dpr;
    g.drawImage(this.canvas, dx, dy);
    g.restore();
  }

  /** Красная рамка, бьющаяся в такт сердцу: тем сильнее, чем меньше здоровья. */
  private drawDangerFrame(k: number, t: number): void {
    if (k <= 0) return;
    const g = this.g;
    const { w: W, h: H } = this;
    const beat = this.reducedMotion ? 0.5 : heartbeat(t);
    const edge = clamp01((0.38 + 0.3 * beat) * k);
    const frame = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
    frame.addColorStop(0, 'rgba(143, 29, 36, 0)');
    frame.addColorStop(0.6, `rgba(143, 29, 36, ${edge * 0.35})`);
    frame.addColorStop(1, `rgba(120, 14, 22, ${edge})`);
    g.fillStyle = frame;
    g.fillRect(0, 0, W, H);
  }

  /** Кровавая луна в углу неба и красное зарево у верхнего края; к рассвету луна заходит. */
  private drawBloodMoon(dawn: number): void {
    const a = 1 - dawn;
    if (a <= 0) return;
    const g = this.g;
    const { w: W, h: H } = this;
    const r = Math.max(16, Math.min(40, Math.min(W, H) * 0.06));
    const x = W - Math.max(r * 2.4, W * 0.16), y = Math.min(H * 0.13, r * 2.6) + dawn * r * 2;

    const glowSky = g.createLinearGradient(0, 0, 0, H * 0.3);
    glowSky.addColorStop(0, `rgba(143, 29, 36, ${0.12 * a})`);
    glowSky.addColorStop(1, 'rgba(143, 29, 36, 0)');
    g.fillStyle = glowSky; g.fillRect(0, 0, W, H * 0.3);

    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.4 * a;
    this.glow.draw(g, HORROR.blood, x, y, r * 7);
    g.globalAlpha = 0.5 * a;
    this.glow.draw(g, '#b02a30', x, y, r * 2.6);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = a;
    const size = Math.ceil(r * 2 + 4);
    if (!this.moon || this.moon.size !== size) this.moon = { layer: bakeMoon(size, this.dpr), size };
    g.drawImage(this.moon.layer, x - size / 2, y - size / 2, size, size);
    g.globalAlpha = 1;
  }

  private drawEnemies(state: GameState, ox: number, oy: number, bossLook: BossLook): void {
    const g = this.g;
    const t = state.time;
    const minX = -CULL_MARGIN, maxX = this.w + CULL_MARGIN;
    const minY = -CULL_MARGIN, maxY = this.h + CULL_MARGIN;
    const bars: Enemy[] = [];
    const visible = this.visible;
    visible.length = 0;
    const still = this.reducedMotion;
    for (const e of state.enemies) {
      let x = e.x + ox, y = e.y + oy;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      visible.push(e);
      if (!still) {
        // Редкие судорожные рывки: только картинка, позиция в логике не меняется.
        const tw = twitchOffset(t, e.phase, e.elite ? 3 : 2);
        x += tw.x; y += tw.y;
      }
      if (e.kind === 'boss') {
        this.drawBoss(e, x, y, ENEMIES.boss.radius, e.flash > 0, t, bossLook);
        continue;
      }
      const set = this.creatures.get(e.kind);
      const frame = CreatureSprites.frameIndex(e.kind, t, e.phase);
      const sprite = (e.flash > 0 ? set.flash : set.frames)[frame]!;
      // Целые координаты: без субпиксельной фильтрации толпа рисуется быстрее.
      // Элита крупнее обычного врага: тот же спрайт, растянутый под её радиус.
      const half = e.elite ? set.half * ELITE.radiusMultiplier : set.half;
      g.drawImage(sprite, Math.round(x - half), Math.round(y - half), half * 2, half * 2);
      if (!state.story && (HEALTH_BAR_KINDS.has(e.kind) || e.elite) && e.hp < e.maxHp) bars.push(e);
    }
    for (const e of bars) {
      const r = enemyRadius(e);
      const x = e.x + ox, y = e.y + oy;
      g.fillStyle = '#07080c'; g.fillRect(x - r, y - r - 10, r * 2, 4);
      g.fillStyle = HORROR.bloodBright; g.fillRect(x - r, y - r - 10, (r * 2 * Math.max(0, e.hp)) / e.maxHp, 4);
    }
  }

  /** Кромка льда расходится от места срабатывания и гаснет у границы заморозки. */
  private drawFrostPulse(pulse: NonNullable<Renderer['frost']>, ox: number, oy: number): void {
    const g = this.g;
    const t = pulse.age / FROST_LIFE;
    const r = pulse.radius * (this.reducedMotion ? 1 : 1 - (1 - t) ** 4);
    g.save();
    g.translate(pulse.x + ox, pulse.y + oy);
    g.strokeStyle = HERO_LIGHT.knight;
    g.globalAlpha = 0.7 * (1 - t);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#b2efff';
    for (let i = 0; i < 24; i++) {
      g.rotate(Math.PI / 12);
      g.beginPath();
      g.moveTo(r, 0);
      g.lineTo(r - (i % 2 ? 10 : 18), -3);
      g.lineTo(r - 6, 2);
      g.fill();
    }
    g.restore();
  }

  /** Лунная обводка и глаза врагов поверх темноты (режим 'lighter'): силуэт отделяется от ночи. */
  private drawEnemyEyes(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    const t = state.time;
    const still = this.reducedMotion;
    g.globalAlpha = 1;
    for (const e of this.visible) {
      if (e.frostTime) {
        const r = enemyRadius(e);
        g.save();
        g.strokeStyle = HERO_LIGHT.knight;
        g.globalAlpha = Math.min(0.85, e.frostTime * 3);
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(e.x + ox, e.y + oy + r * 0.74, r, r * 0.33, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      if (e.kind === 'boss') continue;
      const set = this.creatures.get(e.kind);
      const frame = CreatureSprites.frameIndex(e.kind, t, e.phase);
      let x = e.x + ox, y = e.y + oy;
      if (!still) {
        const tw = twitchOffset(t, e.phase, e.elite ? 3 : 2);
        x += tw.x; y += tw.y;
      }
      const half = e.elite ? set.half * ELITE.radiusMultiplier : set.half;
      g.drawImage(set.overlay[frame]!, Math.round(x - half), Math.round(y - half), half * 2, half * 2);
    }
  }

  private drawHero(state: GameState, x: number, y: number): HeroLight {
    const p = state.player;
    const h = this.hero;
    const dt = state.time - h.time;
    if (dt > 0 && dt < 0.25) {
      const dist = Math.hypot(p.x - h.x, p.y - h.y);
      const target = Math.min(1, dist / dt / Math.max(1, p.speed));
      h.run += (target - h.run) * Math.min(1, dt * 10);
      h.walk += dist * 0.11;
    }
    h.x = p.x; h.y = p.y; h.time = state.time;
    const pose = { walk: h.walk, run: h.run, time: state.time, facing: p.facing };
    const look = heroLook(state.heroId);
    // Ступень облика из лагеря и разгорание по прокачке в забеге.
    const gear = heroGear(state);
    if (this.heroTierShown >= 0 && gear.tier > this.heroTierShown) {
      this.ascension = { start: state.time, name: HERO_TIERS[gear.tier]!.name };
    }
    this.heroTierShown = gear.tier;
    if (p.level > this.heroLevelShown) this.levelPulse = state.time;
    this.heroLevelShown = p.level;
    this.drawAscension(state, x, y);
    this.drawLevelPulse(state, x, y, look);
    // Мигание после удара: героя не видно через кадр, но его огонёк остаётся.
    // С каждой ступенью герой чуть крупнее: рост облика заметен и в толпе. Только отрисовка, хитбокс тот же.
    const k = heroScale(gear.tier, p.level);
    const scaled = (light: HeroLight): HeroLight => ({ ...light, x: x + (light.x - x) * k, y: y + (light.y - y) * k });
    if (p.invuln > 0 && Math.floor(state.time * 20) % 2) return scaled(heroLightAt(look, x, y, p.facing, gear.tier));
    this.drawRunOrbs(state, x, y, k, look, false);
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    const light = drawHero(g, 0, 0, pose, look, gear);
    if (state.equipment.length) {
      g.translate(0,-Math.abs(Math.sin(h.walk))*2*h.run);
      drawAdornments(g,state.equipment,look,state.time,p.facing);
    }
    g.restore();
    this.drawRunOrbs(state, x, y, k, look, true);
    return scaled({ ...light, x: x + light.x, y: y + light.y });
  }

  /**
   * Руны на орбите: по одной за каждый уровень забега. Каждый новый уровень заметен сразу,
   * даже если ступень облика ещё не сменилась. Цвет — огонёк героя.
   */
  private drawRunOrbs(state: GameState, x: number, y: number, k: number, look: HeroId, front: boolean): void {
    const count = runOrbs(state.player.level);
    if (count === 0) return;
    const g = this.g;
    const t = this.reducedMotion ? 0 : state.time;
    const color = HERO_LIGHT[look];
    const rx = 30 * k, ry = 13 * k;
    g.save();
    for (let i = 0; i < count; i++) {
      const a = t * 1.3 + (i / count) * Math.PI * 2;
      // Дальняя дуга проходит за головой, ближняя — перед ногами.
      if ((Math.sin(a) >= 0) !== front) continue;
      const ox = x + Math.cos(a) * rx;
      const oy = y + 4 * k + Math.sin(a) * ry - Math.sin(t * 2 + i) * 2;
      // Свежая руна ярче и крупнее, пока идёт вспышка уровня.
      const fresh = i === count - 1 ? Math.max(0, 1 - (state.time - this.levelPulse) / LEVEL_PULSE_LIFE) : 0;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.75 + 0.25 * fresh;
      this.glow.draw(g, color, ox, oy, 13 + 10 * fresh);
      // Четырёхлучевая звёздочка: читается как руна, а не как пылинка.
      const r = 4.5 + 3 * fresh;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = '#fff6dc';
      g.strokeStyle = 'rgba(5, 6, 10, 0.55)';
      g.lineWidth = 1;
      g.beginPath();
      for (let j = 0; j < 8; j++) {
        const rr = j % 2 === 0 ? r : r * 0.38;
        const aa = j * Math.PI / 4 + t * 0.8;
        if (j === 0) g.moveTo(ox + Math.cos(aa) * rr, oy + Math.sin(aa) * rr);
        else g.lineTo(ox + Math.cos(aa) * rr, oy + Math.sin(aa) * rr);
      }
      g.closePath();
      g.stroke();
      g.fill();
    }
    g.restore();
  }

  /** Короткая вспышка на каждом новом уровне забега: кольцо у ног цвета огонька героя. */
  private drawLevelPulse(state: GameState, x: number, y: number, look: HeroId): void {
    const age = state.time - this.levelPulse;
    if (!(age >= 0 && age < LEVEL_PULSE_LIFE)) return;
    const k = age / LEVEL_PULSE_LIFE;
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.9 * (1 - k);
    g.strokeStyle = HERO_LIGHT[look];
    g.lineWidth = 3 * (1 - k) + 1;
    g.beginPath();
    g.ellipse(x, y + 10, 16 + 60 * k, (16 + 60 * k) * 0.45, 0, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 0.3 * (1 - k);
    this.glow.draw(g, HERO_LIGHT[look], x, y, 40 * (1 - k) + 10);
    g.restore();
  }

  /**
   * Новый облик в забеге: столб света, расходящееся кольцо и надпись ступени над героем.
   * Идёт по игровому времени: пока открыт выбор улучшения, вспышка ждёт и играет после него.
   */
  private drawAscension(state: GameState, x: number, y: number): void {
    const a = this.ascension;
    if (!a) return;
    const age = state.time - a.start;
    if (age > ASCENSION_LIFE || age < 0) { this.ascension = null; return; }
    const g = this.g;
    const k = age / ASCENSION_LIFE;
    const fade = 1 - k;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // Столб света сверху.
    const beam = g.createLinearGradient(x, y - 260, x, y + 20);
    beam.addColorStop(0, 'rgba(255, 230, 160, 0)');
    beam.addColorStop(0.7, `rgba(255, 230, 160, ${0.45 * fade})`);
    beam.addColorStop(1, 'rgba(255, 230, 160, 0)');
    g.fillStyle = beam;
    const width = 26 + 30 * Math.sin(Math.min(1, k * 3) * Math.PI / 2);
    g.fillRect(x - width / 2, y - 260, width, 280);
    // Два расходящихся кольца.
    for (const delay of [0, 0.18]) {
      const t = Math.max(0, k - delay);
      if (t <= 0) continue;
      g.strokeStyle = `rgba(255, 217, 138, ${0.85 * (1 - t)})`;
      g.lineWidth = 3 * (1 - t) + 1;
      g.beginPath();
      g.ellipse(x, y + 10, 20 + 110 * t, (20 + 110 * t) * 0.45, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
    // Надпись ступени: вылетает вверх и гаснет.
    const rise = Math.min(1, k * 4);
    g.save();
    g.globalAlpha = Math.min(1, fade * 2.5) * rise;
    g.font = 'italic 700 30px "Cormorant Garamond", Georgia, serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(5, 6, 10, 0.85)';
    g.fillStyle = '#ffd98a';
    const ty = y - 58 - 18 * rise;
    g.strokeText(`${a.name}!`, x, ty);
    g.fillText(`${a.name}!`, x, ty);
    g.font = '600 12px Inter, system-ui, sans-serif';
    g.fillStyle = '#e8e2d2';
    g.strokeText('NEW LOOK', x, ty - 28);
    g.fillText('NEW LOOK', x, ty - 28);
    g.restore();
  }

  private drawBossAura(state: GameState, ox: number, oy: number, t: number, look: BossLook): void {
    const g = this.g;
    for (const e of state.enemies) {
      if (e.kind !== 'boss') continue;
      const r = ENEMIES.boss.radius;
      // Лунный контур тела: огромный силуэт виден и в глубокой тьме.
      const tw = this.reducedMotion ? { x: 0, y: 0 } : twitchOffset(t, e.phase, 2);
      g.save();
      g.translate(e.x + ox + tw.x, e.y + oy + tw.y);
      bossPose(g, t);
      g.globalAlpha = 0.55;
      g.strokeStyle = look.rim; g.lineWidth = 1.5; g.lineJoin = 'round';
      look.outline(g, r);
      g.stroke();
      g.restore();
      // Тяжёлое зарево цвета локации вокруг босса и горящие глаза; медленный пульс.
      const pulse = 0.8 + Math.sin(t * 2.4) * 0.2;
      g.globalAlpha = 0.55 * pulse;
      this.glow.draw(g, look.aura, e.x + ox, e.y + oy, r * 3.2);
      g.globalAlpha = 0.95;
      // Глаз много — каждый светит слабее, чтобы россыпь не слилась в пятно.
      const size = look.eyes.length > 2 ? 0.28 : 0.42;
      for (const [ex, ey] of look.eyes) {
        this.glow.draw(g, look.eye, e.x + ox + r * ex, e.y + oy + r * ey, r * size);
        this.glow.draw(g, look.eyeCore, e.x + ox + r * ex, e.y + oy + r * ey, r * 0.12);
      }
    }
    g.globalAlpha = 1;
  }

  private gemSprite(color: string): Layer {
    let sprite = this.gemSprites.get(color);
    if (!sprite) {
      const { canvas, g } = makeLayer(16, 20, this.dpr);
      g.translate(8, 10);
      g.fillStyle = color;
      g.beginPath(); g.moveTo(0, -8); g.lineTo(6, -1); g.lineTo(0, 8); g.lineTo(-6, -1); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.55)';
      g.beginPath(); g.moveTo(0, -8); g.lineTo(-6, -1); g.lineTo(0, -1); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0, 20, 60, 0.25)';
      g.beginPath(); g.moveTo(0, -1); g.lineTo(6, -1); g.lineTo(0, 8); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.fillRect(-2, -5, 1.5, 2.5);
      sprite = canvas;
      this.gemSprites.set(color, sprite);
    }
    return sprite;
  }

  private drawGemGlows(state: GameState, ox: number, oy: number, t: number): void {
    const g = this.g;
    for (const gem of state.gems) {
      const x = gem.x + ox, y = gem.y + oy;
      if (x < -20 || x > this.w + 20 || y < -20 || y > this.h + 20) continue;
      g.globalAlpha = 0.5 + Math.sin(t * 4 + gem.x * 0.05) * 0.15;
      this.glow.draw(g, gem.value > 3 ? HORROR.bloodBright : '#4f9fb8', x, y + bobGem(t, gem.x), gem.value > 3 ? 16 : 12);
    }
    g.globalAlpha = 1;
  }

  private drawGems(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    const t = state.time;
    const small = this.gemSprite('#8fcbdc');
    const big = this.gemSprite('#c8404c');
    for (const gem of state.gems) {
      const x = gem.x + ox, y = gem.y + oy;
      if (x < -20 || x > this.w + 20 || y < -20 || y > this.h + 20) continue;
      g.drawImage(gem.value > 3 ? big : small, x - 8, y - 10 + bobGem(t, gem.x), 16, 20);
    }
  }

  private bladeStyle(state: GameState): { lunar: boolean; scale: number; glow: string; fill: string } {
    const lunar = hasLunarEvolution(state);
    return {
      lunar,
      scale: lunar ? LUNAR_EVOLUTION.bladeRadiusMultiplier : 1,
      glow: lunar ? '#ffb547' : HORROR.moon,
      fill: lunar ? '#ffe4a8' : '#dbe5ee',
    };
  }

  /** Сияние клинков и короткий шлейф за ними (позиции в прошлом — та же формула орбиты). */
  private drawBladeGlows(state: GameState, ox: number, oy: number): void {
    const n = state.stats.orbitBlades;
    if (n <= 0) return;
    const g = this.g;
    const style = this.bladeStyle(state);
    for (let i = 0; i < n; i++) {
      for (let k = 3; k >= 0; k--) {
        const o = orbitBladePosition(k ? { ...state, time: state.time - k * 0.025 } : state, i);
        g.globalAlpha = k ? 0.28 - k * 0.06 : 0.75;
        this.glow.draw(g, style.glow, o.x + ox, o.y + oy, (k ? 11 : 20) * style.scale);
      }
    }
    g.globalAlpha = 1;
  }

  private drawBlades(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    const style = this.bladeStyle(state);
    for (let i = 0; i < state.stats.orbitBlades; i++) {
      const o = orbitBladePosition(state, i);
      g.save(); g.translate(o.x + ox, o.y + oy); g.rotate(o.angle + Math.PI / 2);
      if (style.lunar) g.scale(style.scale, style.scale);
      g.fillStyle = style.fill;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(5, 0); g.lineTo(0, 12); g.lineTo(-5, 0); g.fill();
      g.fillStyle = '#ffffffcc';
      g.beginPath(); g.moveTo(0, -10); g.lineTo(1.5, 0); g.lineTo(0, 10); g.lineTo(-1.5, 0); g.fill();
      g.restore();
    }
  }

  /** Огненные шарики мага: тёплое ядро и хвост по направлению полёта. Рисуется в режиме 'lighter'. */
  private drawProjectiles(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    for (const b of state.projectiles) {
      const x = b.x + ox, y = b.y + oy;
      if (x < -30 || x > this.w + 30 || y < -30 || y > this.h + 30) continue;
      const v = Math.hypot(b.vx, b.vy) || 1;
      const dx = -b.vx / v, dy = -b.vy / v;
      for (let k = 3; k >= 1; k--) {
        g.globalAlpha = 0.5 - k * 0.12;
        this.glow.draw(g, b.robot === undefined ? '#ff9a3c' : '#328aff', x + dx * k * 6, y + dy * k * 6, 10 - k * 1.5);
      }
      g.globalAlpha = 0.85;
      this.glow.draw(g, b.robot === undefined ? '#ffb547' : '#62eaff', x, y, 16);
      g.globalAlpha = 1;
      this.glow.draw(g, '#fff4d6', x, y, 6);
    }
    g.globalAlpha = 1;
  }

  private drawBossProjectiles(projectiles: GameState['bossProjectiles'], ox: number, oy: number, look: BossLook): void {
    if (projectiles.length === 0) return;
    const g = this.g;
    const r = BOSS.projectileRadius;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.7;
    for (const shot of projectiles) this.glow.draw(g, look.eye, shot.x + ox, shot.y + oy, r * 2.6);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = look.shotFill;
    g.strokeStyle = look.shotStroke;
    g.lineWidth = 2;
    for (const shot of projectiles) {
      const x = shot.x + ox, y = shot.y + oy;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x - r * 0.4, y); g.lineTo(x + r * 0.4, y);
      g.moveTo(x, y - r * 0.4); g.lineTo(x, y + r * 0.4); g.stroke();
    }
    g.restore();
  }

  private drawBossAnnouncement(title: string): void {
    if (this.bossAnnouncement <= 0) return;
    const g = this.g;
    const x = this.w / 2, y = Math.max(24, this.h * 0.15);
    g.save();
    g.globalAlpha = Math.min(1, this.bossAnnouncement / 0.5);
    g.font = `bold 24px ${CANVAS_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const halfWidth = g.measureText(title).width / 2 + 16;
    g.fillStyle = 'rgba(5, 6, 10, 0.88)'; g.fillRect(x - halfWidth, y - 18, halfWidth * 2, 36);
    g.fillStyle = HORROR.blood; g.fillRect(x - halfWidth, y + 16, halfWidth * 2, 2);
    g.fillStyle = HORROR.bone; g.fillText(title, x, y);
    g.restore();
  }

  /**
   * Последние секунды перед рассветом: тьма отступает, луна заходит, глаза гаснут,
   * небо наливается тёплым золотом — избавление. Состояние не меняется.
   */
  private drawDawn(k: number): void {
    if (k <= 0) return;
    const g = this.g;
    const sky = g.createLinearGradient(0, 0, 0, this.h);
    sky.addColorStop(0, `rgba(255, 206, 140, ${0.5 * k})`);
    sky.addColorStop(0.55, `rgba(240, 190, 150, ${0.22 * k})`);
    sky.addColorStop(1, `rgba(170, 196, 220, ${0.16 * k})`);
    // 'screen' только осветляет: утро смывает тьму, а не красит её в бурый.
    g.globalCompositeOperation = 'screen';
    g.fillStyle = sky; g.fillRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'source-over';
  }

  /** Молния в режиме 'lighter': широкое голубое сияние, белая сердцевина, вспышки в изломах. */
  private drawBolts(ox: number, oy: number): void {
    if (this.bolts.length === 0) return;
    const g = this.g;
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const b of this.bolts) {
      const a = Math.min(1, (b.life / BOLT_LIFE) * 1.5);
      g.beginPath();
      b.points.forEach((pt, i) => (i ? g.lineTo(pt.x + ox, pt.y + oy) : g.moveTo(pt.x + ox, pt.y + oy)));
      g.globalAlpha = a * 0.35; g.strokeStyle = '#4fa8ff'; g.lineWidth = 12; g.stroke();
      g.globalAlpha = a * 0.8; g.strokeStyle = '#7fd8ff'; g.lineWidth = 5; g.stroke();
      g.globalAlpha = a; g.strokeStyle = '#f4fbff'; g.lineWidth = 2; g.stroke();
      g.globalAlpha = a * 0.6;
      const last = b.points[b.points.length - 1];
      if (last) this.glow.draw(g, '#9fe2ff', last.x + ox, last.y + oy, 26);
    }
    g.restore();
  }

  /**
   * Босс локации: тело по облику главы (bosses.ts), под ним тень, над ним полоса здоровья.
   * Глаза и зарево светятся в проходе света (drawBossAura).
   */
  private drawBoss(e: Enemy, x: number, y: number, r: number, flash: boolean, t: number, look: BossLook): void {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.fillStyle = 'rgba(2, 3, 6, 0.6)';
    g.beginPath(); g.ellipse(0, r * 0.85, r * 1.1, r * 0.34, 0, 0, Math.PI * 2); g.fill();
    bossPose(g, t);
    look.draw(g, r, flash, t);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.translate(x, y);

    const health = Math.max(0, Math.min(1, e.hp / e.maxHp));
    const barY = -r * 1.38 - 14;
    g.fillStyle = '#07080c'; g.fillRect(-r - 2, barY, r * 2 + 4, 9);
    g.fillStyle = '#3a1216'; g.fillRect(-r, barY + 2, r * 2, 5);
    g.fillStyle = HORROR.bloodBright; g.fillRect(-r, barY + 2, r * 2 * health, 5);
    g.restore();
  }
}

/** Диск кровавой луны с тёмными пятнами и полосой облака. */
function bakeMoon(size: number, dpr: number): Layer {
  const { canvas, g } = makeLayer(size, size, dpr);
  const c = size / 2, r = c - 2;
  const disc = g.createRadialGradient(c - r * 0.3, c - r * 0.3, r * 0.1, c, c, r);
  disc.addColorStop(0, '#c4464a');
  disc.addColorStop(0.7, '#8f1d24');
  disc.addColorStop(1, '#4a0c12');
  g.fillStyle = disc;
  g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = 'rgba(40, 6, 10, 0.45)';
  for (const [dx, dy, s] of [[-0.3, -0.1, 0.22], [0.25, 0.3, 0.16], [0.1, -0.4, 0.12], [-0.1, 0.45, 0.1]] as const) {
    g.beginPath(); g.arc(c + dx * r, c + dy * r, s * r, 0, Math.PI * 2); g.fill();
  }
  // Рваные облака поперёк луны: несколько полупрозрачных мазков.
  g.fillStyle = 'rgba(5, 6, 10, 0.32)';
  for (const [dx, dy, w, h] of [[-0.2, 0.25, 1.3, 0.14], [0.35, 0.18, 0.8, 0.09], [-0.45, 0.4, 0.7, 0.08], [0.1, 0.3, 1.0, 0.06]] as const) {
    g.beginPath(); g.ellipse(c + dx * r, c + dy * r, w * r, h * r, -0.12, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  return canvas;
}

/** Доля рассвета 0…1 за последние DAWN_GLOW секунд забега. */
function dawnProgress(time: number): number {
  return Math.min(1, Math.max(0, (time - (RUN_LENGTH - DAWN_GLOW)) / DAWN_GLOW));
}

/** Кристаллы чуть покачиваются над травой, каждый в своей фазе. */
function bobGem(t: number, seed: number): number {
  return Math.sin(t * 3 + seed * 0.13) * 1.5;
}

/** Разбивает каждый отрезок цепочки на несколько зигзагов со случайным сдвигом поперёк. */
function jagged(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const last = points[points.length - 1];
  if (!last) return out;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const segs = Math.max(2, Math.round(len / 22));
    out.push(a);
    for (let k = 1; k < segs; k++) {
      const t = k / segs;
      const off = (Math.random() - 0.5) * Math.min(18, len * 0.25);
      out.push({ x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off });
    }
  }
  out.push(last);
  return out;
}
