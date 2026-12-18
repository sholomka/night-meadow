import type { PreviewMotion } from '../render/three/sovereign-rig';
import { loadAvatar } from '../render/three/sovereign-v6';
import type { GameState } from '../core/types';
import type { HeroPortrait } from '../render/portrait';
import './inspect.css';

export function inspectHero(portrait:HeroPortrait, s:GameState, tier:number, name:string) {
  const box=document.createElement('dialog');
  box.className='inspect-dialog';
  box.setAttribute('aria-label',name+' equipment');
  box.innerHTML=`<header><strong></strong><button type="button" class="snd">Done</button></header>
    <canvas width="576" height="576"></canvas>
    ${s.heroId==='sovereign' ? `
    <section class="inspect-view" role="radiogroup" aria-label="Portrait view">
      <label><input type="radio" name="inspect-view" value="body" checked><span>Full body</span></label>
      <label><input type="radio" name="inspect-view" value="face"><span>Face</span></label>
    </section>
    <section class="inspect-view inspect-motion" role="radiogroup" aria-label="Animation">
      <label><input type="radio" name="motion" value="idle" checked><span>Idle</span></label>
      <label><input type="radio" name="motion" value="walk"><span>Walk</span></label>
      <label><input type="radio" name="motion" value="guard"><span>Guard</span></label>
      <label><input type="radio" name="motion" value="cast"><span>Cast</span></label>
    </section>` : ''}
    <div><button type="button" class="snd" aria-label="Rotate left">↶</button>
    <label>Zoom <input type="range" min="1" max="2.6" step=".05" value="1"></label>
    <button type="button" class="snd" aria-label="Rotate right">↷</button></div>
    <small></small>`;
  box.querySelector('strong')!.textContent=name+' · Rank '+(s.heroRank ?? 1);
  document.body.append(box);
  const canvas=box.querySelector('canvas')!;
  const g=canvas.getContext('2d')!;
  const zoom=box.querySelector<HTMLInputElement>('input[type="range"]')!;
  const face=box.querySelector<HTMLInputElement>('.inspect-view input[value="face"]');
  const [close,left,right]=box.querySelectorAll('button');
  let angle=.21, pan=0, frame=0, last=-100;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rotate=portrait.canRotate;
  let motion:PreviewMotion='idle', started=0;
  const modes=box.querySelector<HTMLElement>('.inspect-motion');
  if(modes) {
    modes.hidden=!rotate;
    modes.onchange=event=>{
      motion=(event.target as HTMLInputElement).value as PreviewMotion;
      started=performance.now();
      refresh();
    };
  }
  box.querySelector('small')!.textContent=rotate?'Drag to turn · Drag up or down when zoomed':'Drag up or down when zoomed';
  left!.hidden=right!.hidden=!rotate;
  function paint(now:number) {
    if (!box.open) return;
    if (now-last>=40) {
      last=now;
      const scale=zoom.valueAsNumber, limit=288*(scale-1);
      pan=Math.max(-limit,Math.min(limit,pan));
      portrait.show(s,tier,angle,reduced ? 1.15 : now/1000,face?.checked ?? false,motion,
        motion==='cast' ? reduced ? .53 : Math.max(0,now-started)/1000 : 0);
      g.drawImage(portrait.canvas,-limit,pan-limit,576*scale,576*scale);
    }
    if (!reduced && (rotate || face)) frame=requestAnimationFrame(paint);
  }
  function refresh() {
    last=-100;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(paint);
  }
  close!.onclick=()=>box.close();
  left!.onclick=()=>{ angle-=Math.PI/6; refresh(); };
  right!.onclick=()=>{ angle+=Math.PI/6; refresh(); };
  zoom.oninput=refresh;
  box.querySelector('.inspect-view')?.addEventListener('change',()=>{
    zoom.value='1';
    pan=0;
    refresh();
  });
  let drag:{id:number;x:number;y:number}|undefined;
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  canvas.onpointermove=e=>{
    if (!drag || drag.id!==e.pointerId) return;
    if(rotate) angle+=(e.clientX-drag.x)*Math.PI*2/canvas.clientWidth;
    pan+=(e.clientY-drag.y)*576/canvas.clientHeight;
    drag.x=e.clientX; drag.y=e.clientY;
    refresh();
  };
  canvas.onlostpointercapture=()=>{drag=undefined;};
  box.onclose=()=>{
    cancelAnimationFrame(frame);
    portrait.show(s,tier);
    box.remove();
  };
  if(face) void loadAvatar().then(()=>{ if(box.open) refresh(); });
  box.showModal();
  refresh();
}
