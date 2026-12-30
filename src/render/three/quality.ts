import type { Enemy, Vec } from '../../core/types';

export const profiles = {
  '3d-lite': { pixels:550_000, dpr:1, detail:18, lights:1 },
  '3d':      { pixels:1_200_000, dpr:1.6, detail:48, lights:3 },
  '3d-high': { pixels:2_400_000, dpr:2, detail:112, lights:5 },
  '3d-ultra': { pixels:4_000_000, dpr:2.5, detail:160, lights:6 },
};
export type Quality = keyof typeof profiles;

const mobile = {
  '3d-lite': profiles['3d-lite'],
  '3d': { pixels:850_000, dpr:1.4, detail:32, lights:2 },
  '3d-high': { pixels:1_150_000, dpr:1.65, detail:48, lights:3 },
  '3d-ultra': { pixels:1_600_000, dpr:2, detail:72, lights:4 },
};

// Разрешение уменьшаем от исходного бюджета, чтобы не применять снижение дважды.
export function renderBudget(requested:Quality, coarse:boolean, scale:number) {
  const table=coarse ? mobile : profiles;
  const base=table[requested];
  const quality=scale<.8 ? '3d-lite' :
    scale<1 && requested!=='3d-lite' ? (requested==='3d-ultra' && !coarse ? '3d-high' : '3d') : requested;
  const {detail,lights}=table[quality];
  return { quality, pixels:base.pixels, dpr:base.dpr, detail, lights,
    reflectActors:!coarse && (quality==='3d-high'||quality==='3d-ultra'),
    tails:quality==='3d-lite'?8:coarse?16:quality==='3d-ultra'?48:32 };
}

// Скелет остаётся у ближайших угроз. Небольшой запас для уже выбранных
// моделей не даёт им переключаться туда-сюда при каждом шаге.
export class Crowd {
  private scores=new Map<Enemy,number>();
  private selected=new Set<Enemy>();
  private visible:Enemy[]=[];

  collect(enemies:readonly Enemy[],p:Vec,w:number,h:number,limit:number) {
    this.visible.length=0;
    this.scores.clear();
    for (const e of enemies) {
      const dx=e.x-p.x, dz=e.y-p.y;
      const margin=e.kind==='boss'?125:e.elite?70:48;
      if(e.dead || Math.abs(dx)>w/2+margin || dz< -h/2-margin || dz>h/2+margin*1.6) continue;
      this.visible.push(e);
      if(e.kind==='boss') continue;
      const score=(dx*dx+dz*dz)*(e.elite ? .18 : 1)*(this.selected.has(e) ? .8 : 1);
      this.scores.set(e,score);
    }
    this.selected.clear();
    if(this.scores.size>limit) {
      this.visible.sort((a,b)=>(this.scores.get(a)??-1)-(this.scores.get(b)??-1) || a.id-b.id);
    }
    for(const enemy of this.visible) {
      if(this.selected.size>=limit) break;
      if(enemy.kind!=='boss') this.selected.add(enemy);
    }
    return this.visible;
  }

  detailed(e:Enemy) { return e.kind==='boss'||this.selected.has(e); }
}
