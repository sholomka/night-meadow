import { BALANCE, BOSS, ENEMIES, PLAYER_START } from '../config';
import type { Enemy, GameEvent, GameState } from '../types';

/** Создаёт стража поляны за краем экрана и отправляет событие появления. */
function spawnBoss(state: GameState, index: number): Enemy {
  const angle = state.rng.range(0, Math.PI * 2);
  const dist = Math.hypot(state.view.w, state.view.h) / 2 + 80;
  const def = ENEMIES.boss;
  const hp = def.hp * (BOSS.hpMultiplier[index] ?? BOSS.hpMultiplier[BOSS.hpMultiplier.length - 1]!);
  const boss: Enemy = {
    id: state.nextId++,
    kind: 'boss',
    x: state.player.x + Math.cos(angle) * dist,
    y: state.player.y + Math.sin(angle) * dist,
    hp,
    maxHp: hp,
    flash: 0,
    bladeCooldown: 0,
    phase: 0,
    dead: false,
    shotTimer: BOSS.firstShotDelay,
  };
  state.enemies.push(boss);
  return boss;
}

/** На 3-й, 6-й и 9-й минуте забега появляется страж поляны — один раз на отметку. */
export function updateBossSpawning(state: GameState, events: GameEvent[]): void {
  while (
    state.bossSpawnIndex < BOSS.spawnTimes.length
    && state.time >= BOSS.spawnTimes[state.bossSpawnIndex]!
  ) {
    const boss = spawnBoss(state, state.bossSpawnIndex);
    state.bossSpawnIndex += 1;
    events.push({ type: 'bossSpawn', x: boss.x, y: boss.y });
  }
}

/** Страж поляны периодически стреляет медленным снарядом в сторону героя. */
export function updateBossShooting(state: GameState, dt: number, events: GameEvent[]): void {
  const p = state.player;
  for (const e of state.enemies) {
    if (e.dead || e.kind !== 'boss') continue;
    e.shotTimer = (e.shotTimer ?? BOSS.shotCooldown) - dt;
    if (e.shotTimer > 0) continue;
    e.shotTimer += BOSS.shotCooldown;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    state.bossProjectiles.push({
      x: e.x,
      y: e.y,
      vx: (dx / d) * BOSS.projectileSpeed,
      vy: (dy / d) * BOSS.projectileSpeed,
      life: BOSS.projectileLife,
    });
    events.push({ type: 'bossShot', x: e.x, y: e.y });
  }
}

/** Движение вражеских снарядов и попадание по герою с учётом его неуязвимости. */
export function updateBossProjectiles(state: GameState, dt: number, events: GameEvent[]): void {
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
      return;
    }
  }
  state.bossProjectiles = state.bossProjectiles.filter((b) => b.life > 0);
}
