import type { Joystick } from '../input/input';

export function drawMovement(g: CanvasRenderingContext2D, j: Joystick, radius: number): void {
  g.save();
  g.translate(j.x0, j.y0);
  g.lineWidth = 2;
  if (j.mode === 'follow') {
    // Метка вокруг пальца, без виртуальной ручки.
    g.strokeStyle = '#ffe5a7c0';
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(0, 0, 26, -0.4, 0.4);
      g.stroke();
      g.rotate(Math.PI / 2);
    }
  } else {
    const adaptive = j.mode === 'adaptive';
    g.strokeStyle = adaptive ? '#fff1cb66' : '#fffae380';
    g.beginPath();
    g.arc(0, 0, radius, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = adaptive ? '#fff1cb55' : '#fffae380';
    g.beginPath();
    g.arc(j.dx, j.dy, adaptive ? 11 : 15, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
