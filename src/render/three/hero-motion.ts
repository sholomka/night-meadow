import type { Motion } from './combat-motion';

// Поворот груди и головы в локальных координатах скелета, падение вокруг стоп.
export class HeroMotion {
  private hit=0;
  private defeat=-1;

  clear() { this.hit=0; this.defeat=-1; }
  hurt() { this.hit=1; }
  fall() { this.defeat=0; }
  advance(dt:number) {
    const moving=this.hit>0 || (this.defeat>=0 && this.defeat<1);
    this.hit=Math.max(0,this.hit-dt/.31);
    if(this.defeat>=0) this.defeat=Math.min(1,this.defeat+dt/.84);
    return moving;
  }

  apply(angles:Float32Array, facing:number):Motion|undefined {
    if(!this.hit && this.defeat<0) return;
    const recoil=Math.sin(Math.PI*this.hit)*this.hit;
    const t=Math.max(0,this.defeat);
    const bend=Math.sin(Math.PI*t);
    angles[3]=angles[3]!-.38*recoil+.43*bend;
    angles[4]=angles[4]!+.23*recoil;
    angles[6]=angles[6]!-.2*recoil+.22*bend;
    if(!t) return;
    const turn=t*t*(3-2*t);
    return {roll:1.47*turn*facing,pitch:-.12*bend,lift:6*turn,dissolve:Math.max(0,t-.76)};
  }
}
