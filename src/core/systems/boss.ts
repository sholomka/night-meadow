import { terrain } from '../areas';
import { clearPath } from '../navigation';
import { sentinel } from './encounters';
import { ARENA_DISTANCE, BALANCE, BOSS, BOSS_BY_CHAPTER, BOSS_HAZARDS, PLAYER_START } from '../config';
import type { Enemy, GameEvent, GameState } from '../types';
import { getLevel } from '../levels';
import { spawnEnemy } from './spawning';

/** Создаёт стража поляны за краем экрана и отправляет событие появления. */
function spawnBoss(state: GameState, arena?: { x: number; y: number }): Enemy {
  const angle = arena ? Math.atan2(arena.y - state.player.y, arena.x - state.player.x)
    : state.rng.range(0, Math.PI * 2);
  const dist = arena ? ARENA_DISTANCE : Math.hypot(state.view.w, state.view.h) / 2 + BOSS.spawnOffset;
  const boss = spawnEnemy(state, 'boss', state.story && arena ? {x:arena.x,y:arena.y} : {
    x: state.player.x + Math.cos(angle) * dist,
    y: state.player.y + Math.sin(angle) * dist,
  });
  const hp = state.adventure || state.story ? sentinel(state.levelId).hp : BOSS_BY_CHAPTER[state.chapterId].hp;
  boss.hp = hp;
  boss.maxHp = hp;
  boss.shotTimer = BOSS.firstShotDelay;
  boss.bossPhase = 1;
  boss.hazards = [];
  return boss;
}

export function updateBossSpawning(state: GameState, events: GameEvent[]): void {
  if (state.adventure) return;
  if (state.objective.type !== 'boss' || state.bossSpawnIndex > 0) return;
  const { goal } = getLevel(state.levelId);
  if (goal.type !== 'boss' || state.time < goal.spawnAt) return;
  summonBoss(state, events);
}

export function summonBoss(state: GameState, events: GameEvent[], arena?: { x: number; y: number }): void {
  const boss = spawnBoss(state, arena);
  state.bossSpawnIndex++;
  events.push({ type: 'bossSpawn', x: boss.x, y: boss.y });
}

function hitPlayer(state: GameState, amount: number, events: GameEvent[]): void {
  const p = state.player;
  if (p.invuln > 0) return;
  p.hp = Math.max(0, p.hp - amount);
  p.invuln = BALANCE.contactInvuln;
  events.push({ type: 'playerHit', amount });
  if (p.hp === 0) {
    state.phase = 'dead';
    events.push({ type: 'gameOver' });
  }
}

function warnHazards(state: GameState, boss: Enemy, phase: 2 | 3): void {
  const { x, y } = state.player;
  const aim = Math.atan2(y - boss.y, x - boss.x);
  const cos = Math.cos(aim);
  const sin = Math.sin(aim);
  const { radius, extra, final } = BOSS_HAZARDS.patterns[state.chapterId];
  const duration = BOSS_HAZARDS.duration[phase];
  const offsets = [[0, 0], ...extra, ...(phase === 3 ? final : [])] as const;
  boss.hazards = offsets.map(([forward, side]) => ({
    x: x + forward * cos - side * sin,
    y: y + forward * sin + side * cos,
    radius, remaining: duration, duration,
  }));
  boss.hazardTimer = BOSS_HAZARDS.cooldown[phase];
}

function updateBossPhase(state: GameState, boss: Enemy, dt: number, events: GameEvent[]): void {
  const hp = boss.hp / boss.maxHp;
  const phase = hp <= BOSS_HAZARDS.thirdPhaseHp ? 3 : hp <= BOSS_HAZARDS.secondPhaseHp ? 2 : 1;
  if (phase === 1) return;
  if (phase !== boss.bossPhase) {
    boss.bossPhase = phase;
    events.push({ type: 'bossPhase', phase });
    boss.hazardTimer = 0;
  }

  // Все круги волны срабатывают одновременно, даже при смене фазы во время замаха.
  boss.hazardTimer = (boss.hazardTimer ?? 0) - dt;
  if (boss.hazards?.length) {
    let hit = false;
    for (const circle of boss.hazards) {
      circle.remaining -= dt;
      if (circle.remaining > 0) continue;
      const { x, y, radius } = circle;
      events.push({ type: 'bossImpact', x, y, radius });
      if (Math.hypot(state.player.x - x, state.player.y - y) < radius + PLAYER_START.radius) hit = true;
    }
    if (boss.hazards[0]!.remaining <= 0) boss.hazards = [];
    if (hit) hitPlayer(state, BOSS_HAZARDS.damage, events);
  }
  if (state.phase === 'playing' && !boss.hazards?.length && boss.hazardTimer <= 0) {
    warnHazards(state, boss, phase);
  }
}

export function updateBossShooting(state: GameState, dt: number, events: GameEvent[]): void {
  const pattern = state.adventure || state.story ? sentinel(state.levelId) : BOSS_BY_CHAPTER[state.chapterId];
  const p = state.player;
  for (const e of state.enemies) {
    if (e.dead || e.kind !== 'boss') continue;
    updateBossPhase(state, e, dt, events);
    if (state.phase === 'dead') return;
    e.shotTimer = (e.shotTimer ?? pattern.cooldown) - dt;
    if (e.shotTimer > 0) continue;
    const enraged = e.hp <= e.maxHp * BOSS.enrageHpFraction;
    e.shotTimer += pattern.cooldown * (enraged ? BOSS.enrageCooldownMultiplier : 1);

    const aim = Math.atan2(p.y - e.y, p.x - e.x);
    for (const offset of pattern.angles) {
      state.bossProjectiles.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(aim + offset) * pattern.speed,
        vy: Math.sin(aim + offset) * pattern.speed,
        life: BOSS.projectileLife,
      });
    }
    events.push({ type: 'bossShot', x: e.x, y: e.y });
  }
}

/** Движение вражеских снарядов и попадание по герою с учётом его неуязвимости. */
export function updateBossProjectiles(state: GameState, dt: number, events: GameEvent[]): void {
  if (state.phase === 'dead' || state.bossProjectiles.length === 0) return;
  const p = state.player;
  const hitRadius = BOSS.projectileRadius + PLAYER_START.radius;
  for (const b of state.bossProjectiles) {
    if (state.story && !clearPath(terrain(state.story),b,{x:b.x+b.vx*dt,y:b.y+b.vy*dt})) {
      b.life = 0;
      continue;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) continue;
    if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 >= hitRadius * hitRadius) continue;

    b.life = 0;
    hitPlayer(state, BOSS.projectileDamage, events);
    if (p.hp === 0) break;
  }
  state.bossProjectiles = state.bossProjectiles.filter((b) => b.life > 0);
}
