import { createGame, step } from '../../src/core/game';
import { spawnEnemy } from '../../src/core/systems/spawning';
import { InputController } from '../../src/input/input';
import { AttackControl } from '../../src/input/attack';
import { Scene } from '../../src/render/three/scene';

const view = document.querySelector('main')!;
const world = document.querySelector<HTMLCanvasElement>('#world')!;
const aim = document.querySelector<HTMLButtonElement>('#aim')!;
const dodge = document.querySelector<HTMLButtonElement>('#dodge')!;
const run = document.querySelector<HTMLButtonElement>('#run')!;
const result = document.querySelector('#result')!;
const move = new InputController(view, () => true);
const attack = new AttackControl(view, aim);
let dash = false;
dodge.onclick = () => { dash = true; };
const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
const warmup = 24;
const samples = 120;
const dt = 1 / 60;

function pointer(target: Element, type: string, id: number, x: number, y: number) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
    pointerType: 'touch', pointerId: id, clientX: x, clientY: y, button: 0 }));
}

function summarize(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1]!.toFixed(1);
  return 'median ' + percentile(.5) + ' ms, p95 ' + percentile(.95) + ' ms, max ' + percentile(1) +
    ' ms, >33.3 ms ' + values.filter(v => v > 1000 / 30).length + '/' + values.length;
}

async function compare() {
  const scene = new Scene(world, document.querySelector<HTMLCanvasElement>('#hud')!);
  const width = view.clientWidth, height = view.clientHeight;
  const lines: string[] = [];
  let baseline = '';
  let interrupted = false;
  const interrupt = () => { interrupted = true; };
  document.addEventListener('visibilitychange', interrupt);
  world.addEventListener('webglcontextlost', interrupt);
  try {
    for (const [label, quality] of [['Balanced', '3d'], ['Performance', '3d-lite']] as const) {
      result.textContent = [...lines, 'Running ' + label + '…'].join('\n');
      move.clear();
      attack.clear();
      dash = false;
      const s = createGame({seed: 73, story: true, levelId: 'meadow-1', checkpoint: {skills: [], xp: 0, level: 1}});
      for (let i = 0; i < 36; i++) {
        const angle = i * 2.4, radius = 65 + i * 3;
        spawnEnemy(s, i % 2 ? 'slime' : 'bat', {x: s.player.x + radius * Math.cos(angle), y: s.player.y + radius * Math.sin(angle)});
      }
      scene.quality = quality;
      s.view = scene.resize(width, height);
      scene.reset(s);
      const intervals: number[] = [];
      let hits = 0;
      let previous = await frame();
      for (let i = 0; i < warmup + samples; i++) {
        if (interrupted || view.clientWidth !== width || view.clientHeight !== height)
          throw Error('View changed during comparison. Reload and retry.');
        const y = height - 90;
        if (i === 0) {
          pointer(world, 'pointerdown', 11, 80, y);
          pointer(world, 'pointermove', 11, 120, y);
          const rect = aim.getBoundingClientRect();
          pointer(aim, 'pointerdown', 12, rect.x + 10, rect.y + 10);
          pointer(aim, 'pointermove', 12, rect.x + 50, rect.y + 10);
        }
        if (i === 48) pointer(world, 'pointermove', 11, 40, y);
        if (i === 60) {
          const rect = dodge.getBoundingClientRect();
          pointer(dodge, 'pointerdown', 13, rect.x + 5, rect.y + 5);
          pointer(dodge, 'pointerup', 13, rect.x + 5, rect.y + 5);
        }
        const movement = move.read();
        const fire = attack.read((x, y, drag) => scene.aim(s, x, y, drag));
        const oldX = s.player.x;
        const events = step(s, {...movement, attack: fire, dash}, dt);
        dash = false;
        if (Math.sign(movement.moveX) !== (i < 48 ? 1 : -1) || !s.story?.aim || s.story.aim.x <= 0 ||
            s.phase !== 'playing') throw Error('Movement, aim or combat interrupted at tick ' + i);
        if ((i === 0 && s.player.x <= oldX) || (i === 48 && s.player.x >= oldX))
          throw Error('Player did not follow joystick at tick ' + i);
        if (i === 60 && !(s.story.dash > 0 && oldX - s.player.x > s.player.speed * dt))
          throw Error('Dash did not accelerate left while aiming right');
        hits += events.filter(e => e.type === 'enemyHit').length;
        scene.handleEvents(events);
        scene.updateEffects(dt);
        scene.draw(s, move.joystick, move.joyRadius);
        const now = await frame();
        if (i >= warmup) intervals.push(now - previous);
        previous = now;
      }
      if (!hits) throw Error('No enemy hits');
      const snapshot = JSON.stringify([hits, s], (_, v) => v instanceof Map || v instanceof Set ? [...v] : v);
      if (baseline && baseline !== snapshot) throw Error('Combat diverged between profiles');
      baseline = snapshot;
      lines.push(label + ' (' + world.width + '×' + world.height + '): ' + summarize(intervals));
      lines.push('Hits ' + hits + ', kills ' + s.kills + ', HP ' + s.player.hp + '.');
    }
    result.textContent = ['PASS — identical final simulation and hit count.', ...lines].join('\n');
  } finally {
    document.removeEventListener('visibilitychange', interrupt);
    world.removeEventListener('webglcontextlost', interrupt);
    move.clear();
    attack.clear();
  }
}

run.onclick = async () => {
  if (run.textContent === 'Reload benchmark') { location.reload(); return; }
  run.disabled = true;
  try { await compare(); }
  catch (error) { result.textContent = 'FAIL — ' + String(error); }
  finally { run.textContent = 'Reload benchmark'; run.disabled = false; }
};
