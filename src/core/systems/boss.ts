import { BALANCE, BOSS, BOSS_BY_CHAPTER, PLAYER_START } from '../config';
import type { Enemy, GameEvent, GameState } from '../types';
import { getLevel } from '../levels';
import { spawnEnemy } from './spawning';

/** Создаёт стража поляны за краем экрана и отправляет событие появления. */
function spawnBoss(state: GameState): Enemy {
  const angle = state.rng.range(0, Math.PI * 2);
  const dist = Math.hypot(state.view.w, state.view.h) / 2 + BOSS.spawnOffset;
  const boss = spawnEnemy(state, 'boss', {
    x: state.player.x + Math.cos(angle) * dist,
    y: state.player.y + Math.sin(angle) * dist,
  });
  const hp = BOSS_BY_CHAPTER[state.chapterId].hp;
  boss.hp = hp;
  boss.maxHp = hp;
  boss.shotTimer = BOSS.firstShotDelay;
  return boss;
}

export function updateBossSpawning(state: GameState, events: GameEvent[]): void {
  if (state.objective.type !== 'boss' || state.bossSpawnIndex > 0) return;
  const { goal } = getLevel(state.levelId);
  if (goal.type !== 'boss' || state.time < goal.spawnAt) return;
  const boss = spawnBoss(state);
  state.bossSpawnIndex++;
  events.push({ type: 'bossSpawn', x: boss.x, y: boss.y });
}

/** Страж поляны периодически стреляет медленным снарядом в сторону героя. */
export function updateBossShooting(state: GameState, dt: number, events: GameEvent[]): void {
  const pattern = BOSS_BY_CHAPTER[state.chapterId];
  const p = state.player;
  for (const e of state.enemies) {
    if (e.dead || e.kind !== 'boss') continue;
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
  if (state.bossProjectiles.length === 0) return;
  const p = state.player;
  const hitRadius = BOSS.projectileRadius + PLAYER_START.radius;
  for (const b of state.bossProjectiles) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) continue;
    if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 >= hitRadius * hitRadius) continue;

    b.life = 0;
    if (p.invuln > 0) continue;
    p.hp -= BOSS.projectileDamage;
    p.invuln = BALANCE.contactInvuln;
    events.push({ type: 'playerHit', amount: BOSS.projectileDamage });
    if (p.hp <= 0) {
      p.hp = 0;
      state.phase = 'dead';
      events.push({ type: 'gameOver' });
      break;
    }
  }
  state.bossProjectiles = state.bossProjectiles.filter((b) => b.life > 0);
}
