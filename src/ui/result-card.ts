export interface RunCard {
  level: string;
  hero: string;
  time: string;
  kills: number;
  stars: number;
}

export function resultText(run: RunCard): string {
  const outcome = run.stars ? `cleared ${run.level} (${run.stars}/3 stars)` : `held out in ${run.level}`;
  return `Night Meadow · ${run.hero} ${outcome} · ${run.time} · ${run.kills} kills`;
}

// Рисуем только пейзаж и итоги, без снимка экрана и портретов.
export function resultPng(run: RunCard): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d')!;
  const gold = '#ffdb91';
  const ivory = '#fff6db';
  const sky = ctx.createLinearGradient(0, 0, 0, 950);
  sky.addColorStop(0, '#0a1028');
  sky.addColorStop(.33, '#483867');
  sky.addColorStop(.5, run.stars ? '#f69172' : '#7288bc');
  sky.addColorStop(.65, '#141934');
  sky.addColorStop(1, '#080d1c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, 1080);
  for (let i = 1; i < 220; i++) {
    ctx.fillStyle = i % 4 ? '#ffffff77' : ivory;
    ctx.fillRect(i * 347 % 1080, i * i * 19 % 449, i % 4 + 1, i % 4 + 1);
  }
  ctx.shadowColor = gold;
  ctx.shadowBlur = 85;
  ctx.fillStyle = ivory;
  ctx.beginPath();
  ctx.arc(540, 348, 117, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  for (const [layer, color] of ['#59416b', '#30294e', '#181a36', '#10142b'].entries()) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 700);
    for (let x = 0; x <= 1080; x += 6) {
      const ridge = 448 + layer * 50 - Math.abs(x - 540) * .25;
      ctx.lineTo(x, ridge + 34 * Math.sin(x / 68 + layer * 2) + 8 * Math.cos(x / 12));
    }
    ctx.lineTo(1080, 700);
    ctx.fill();
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const x = 540 + side * (200 + i * 15);
      const h = 50 + i * (8 + 5 * Math.cos(i * 7 + side));
      for (let j = 0; j < 5; j++) {
        const y = 604 - h + j * h / 6;
        const w = h * (.06 + j * .035);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - w, y + h / 3);
        ctx.lineTo(x + w, y + h / 3);
        ctx.fill();
      }
    }
  }
  ctx.textAlign = 'center';
  function label(value: string, y: number, size: number, color = ivory, x = 540, font = 'sans-serif') {
    ctx.font = `bold ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, 930);
  }
  label('Night Meadow', 156, 100, ivory, 540, 'Georgia, serif');
  label(run.stars ? '★ '.repeat(run.stars).trim() : 'NIGHTFALL', 635, run.stars ? 70 : 36, gold);
  label(run.level, 733, 80, ivory, 540, 'Georgia, serif');
  label(run.hero, 793, 36, '#c6c6ee');
  ctx.strokeStyle = '#ffdb9177';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 1016, 1016);
  ctx.fillRect(539, 852, 2, 118);
  label(run.time, 918, 72, ivory, 325);
  label(String(run.kills), 918, 72, ivory, 755);
  label('TIME', 973, 29, gold, 325);
  label('KILLS', 973, 29, gold, 755);
  return canvas.toDataURL('image/png');
}
