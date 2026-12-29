import type { Input, Vec } from '../core/types';
import { capturePointer, onInputReset, releasePointer } from './touch';

interface Pointer {
  id: number;
  touch: boolean;
  start: number;
  drag: boolean;
  origin: Vec;
  x: number;
  y: number;
}

/** Сохраняет короткий клик до шага симуляции. Палец движения независим от атаки. */
export class AttackControl {
  private pointer?: Pointer;
  private tap?: Pointer;
  private held = false;
  private keyTap = false;

  constructor(private view: HTMLElement, private button: HTMLButtonElement) {
    view.addEventListener('pointerdown', e => {
      if (button.hidden || e.button !== 0 || this.pointer) return;
      const drag = e.target instanceof Element && button.contains(e.target);
      if (!drag && (e.pointerType === 'touch' || !(e.target instanceof HTMLCanvasElement))) return;
      e.preventDefault();
      const owner = drag ? button : view;
      if (e.isTrusted && !owner.hasPointerCapture(e.pointerId) && !capturePointer(owner, e)) return;
      this.pointer = {id:e.pointerId, touch:e.pointerType === 'touch', start:performance.now(), drag, x:e.clientX, y:e.clientY, origin:{x:e.clientX,y:e.clientY}};
      this.tap = this.pointer;
    });
    view.addEventListener('pointermove', e => {
      if (this.pointer?.id !== e.pointerId) return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    });
    const release = (e: PointerEvent) => {
      if (this.pointer?.id !== e.pointerId) return;
      this.pointer = undefined;
      if (e.type !== 'pointerup') this.tap = undefined;
    };
    for (const type of ['pointerup','pointercancel','lostpointercapture'] as const) view.addEventListener(type, release);
    button.addEventListener('click', e => { if (!e.detail && !button.hidden) this.keyTap=true; });
    window.addEventListener('keydown', e => {
      if (button.hidden || e.code!=='KeyF' || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.held = this.keyTap = true;
    });
    window.addEventListener('keyup', e => { if (e.code==='KeyF') this.held=false; });
    onInputReset(() => this.clear(), cancelled => {
      if (this.pointer?.touch) this.clearPointer(!cancelled);
    });
  }

  clear() {
    this.held=this.keyTap=false;
    this.clearPointer();
  }

  private clearPointer(keepTap = false) {
    const pointer = this.pointer;
    this.pointer = undefined;
    if (!keepTap) this.tap = undefined;
    if (pointer) {
      const owner = pointer.drag ? this.button : this.view;
      releasePointer(owner, pointer.id);
    }
    this.button.classList.remove('casting');
  }

  show(active:boolean, charge=1) {
    if (active) this.button.style.setProperty('--ready',Math.round(360*charge)+'deg');
    if (!active && !this.button.hidden) this.clear();
    this.button.hidden=!active;
    this.view.classList.toggle('aiming',active);
  }

  read(project:(x:number,y:number,drag:boolean)=>Vec):Input['attack'] {
    const p = this.pointer ?? this.tap;
    const key = this.held || this.keyTap;
    this.tap=undefined;
    this.keyTap=false;
    this.button.classList.toggle('casting',!!p || key);
    if (!p) return key || undefined;
    const rect = this.view.getBoundingClientRect();
    const x = p.x-(p.drag?p.origin.x:rect.left);
    const y = p.y-(p.drag?p.origin.y:rect.top);
    if (p.drag && Math.hypot(x,y)<10) {
      // Отличаем нажатие от начала жеста: первый снаряд должен лететь по движению пальца.
      if (this.pointer && performance.now()-p.start<130) {
        this.tap=p;
        return undefined;
      }
      return true;
    }
    const dir = project(x,y,p.drag);
    return Math.hypot(dir.x,dir.y)<1 ? true : dir;
  }
}
