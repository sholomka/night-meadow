import { route } from '../core/adventure';
import { sentinel } from '../core/systems/encounters';
import type { GameState, Vec } from '../core/types';

type Project = (v: Vec) => number;

export function drawGuide(g: CanvasRenderingContext2D, s: GameState, x: Project, y: Project,
  scale: number, tilt: number, w: number, h: number): void {
  const q = s.adventure;
  if (!q || s.phase === 'won') return;
  const stops = route(s.levelId);
  const site = stops[q.index]!;
  const boss = q.fighting && s.enemies.find(e => e.kind === 'boss' && !e.dead);
  const dest = boss || site;
  const dx = x(dest) - x(s.player), dy = y(dest) - y(s.player);
  const distance = Math.hypot(dest.x - s.player.x, dest.y - s.player.y);
  const inside = distance <= site.radius;
  const accent = boss ? '#ff977c' : inside ? '#89ffda' : '#ffe399';
  const fraction = boss ? boss.hp / boss.maxHp : q.progress / Math.max(1, site.target);
  g.save();
  if (!boss) {
    const r = site.radius * scale;
    g.strokeStyle = accent;
    g.globalAlpha = .68;
    g.lineWidth = 2;
    g.setLineDash([9, 6]);
    g.beginPath();
    g.ellipse(x(site), y(site), r, r * tilt, 0, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }
  if (boss ? Math.abs(dx) > w / 2 - 30 || Math.abs(dy) > h / 2 - 55 : !inside) {
    g.save();
    g.translate(x(s.player), y(s.player));
    g.rotate(Math.atan2(dy, dx));
    const length = Math.min(115, h * .22, w * .23, Math.hypot(dx, dy));
    g.fillStyle = accent;
    g.strokeStyle = '#231728';
    g.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const a = length - i * 11;
      g.beginPath();
      g.moveTo(a, 0); g.lineTo(a - 12, 9); g.lineTo(a - 8, 0); g.lineTo(a - 12, -9);
      g.closePath(); g.stroke(); g.fill();
    }
    g.restore();
  }

  const title = boss ? sentinel(s.levelId).name : site.name;
  const task = boss ? 'Defeat · ' + Math.ceil(100 * fraction) + '% HP'
    : !inside ? 'Reach the seal · ' + Math.ceil(distance / 10) + ' m'
    : (site.kind === 'hunt' ? 'Slay inside the seal' : site.instruction.replace(/\.$/, '')) + ' · ' + Math.floor(q.progress) + '/' + site.target + (site.kind === 'hold' ? ' s' : '');
  const width = Math.min(270, w - (w < 520 ? 110 : 200));
  g.translate(w / 2, h - 36);
  const shade = g.createLinearGradient(-width / 2, 0, width / 2, 0);
  shade.addColorStop(0, 'rgba(7,12,23,0)');
  shade.addColorStop(.15, 'rgba(7,12,23,.93)');
  shade.addColorStop(.85, 'rgba(7,12,23,.93)');
  shade.addColorStop(1, 'rgba(7,12,23,0)');
  g.fillStyle = shade; g.fillRect(-width / 2, -24, width, 54);
  g.textAlign = 'center';
  g.font = 'bold 16px Georgia, serif';
  g.fillStyle = accent;
  g.fillText(title, 0, -5, width - 36);
  g.font = 'bold 12px system-ui, sans-serif';
  g.fillStyle = '#fff';
  g.fillText(task, 0, 13, width - 28);
  const track = width * .73;
  g.fillStyle = '#55616b'; g.fillRect(-track / 2, 20, track, 3);
  g.fillStyle = accent; g.fillRect(-track / 2, 20, track * Math.min(1, Math.max(0, fraction)), 3);
  g.restore();
}
