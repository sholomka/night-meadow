import type { Rect, Zone } from '../../core/areas';
import type { GameState } from '../../core/types';
import type { Emit } from './story-land';

// Второй план каждой пары получает другой акцент, силуэты и погоду.
function setting<K extends string>(kind: K, stone: number, trim: number, road: number, leaf: number,
  light: number, innerLight: number, fog: string, innerFog: string) {
  return { kind, stone, trim, road, leaf, light, innerLight, fog, innerFog };
}

const settings = {
  'marsh-1': setting('town', 0x375458,0x928568,0x694e40,0x648853,0xffbc62,0x89ffb7,'114,193,179','97,178,142'),
  'marsh-2': setting('tombs',0x33404e,0x809383,0x48515a,0x437168,0xa0ffdb,0x80eaff,'97,157,164','100,142,201'),
  'marsh-3': setting('den',0x492f50,0x9b6996,0x673f59,0x7f9850,0xd4ff71,0xff83df,'155,187,115','212,119,204'),
  'ruins-1': setting('keep',0x555164,0xc79965,0x77605a,0x9d3542,0xffbb69,0xff7443,'206,162,129','229,125,93'),
  'ruins-2': setting('mine',0x3e3542,0x976247,0x634737,0xb27645,0xff943d,0xffdc73,'172,126,87','250,158,78'),
  'ruins-3': setting('throne',0x3e3044,0xe7a446,0x85283c,0xa83044,0xffdd84,0xff603d,'240,181,99','219,83,67'),
  'peaks-1': setting('ridge',0x536e8b,0xd8efff,0x9bb7cb,0x316576,0x93f5ff,0xffdb99,'191,226,255','226,242,255'),
  'peaks-2': setting('ice',0x324a79,0x7cbbdc,0x486da2,0x59acce,0x78ffff,0xc69cff,'88,193,246','154,136,255'),
  'peaks-3': setting('citadel',0x435182,0xb9dbff,0x525795,0x44469e,0x78dfff,0xf5c5ff,'120,166,244','191,174,255'),
};

export function storySetting(s: GameState, zone: Zone) {
  const id = s.levelId;
  if (s.chapterId === 'meadow' || !(id in settings)) return;
  const p = settings[id as keyof typeof settings];
  const inner = zone === 'forest' || zone === 'crypt' || zone === 'lair';
  return { ...p, inner, light: inner ? p.innerLight : p.light, fog: inner ? p.innerFog : p.fog };
}

type Setting = NonNullable<ReturnType<typeof storySetting>>;
const wood = 0x593638, iron = 0x252135, snow = 0xe2f5ff;
const sides = [-1,1];

// Длинные препятствия делим на секции вдоль длинной оси. Высоту
// всей секции регулирует общий расчёт видимости в storyLand.
export function sagaObstacle(e: Emit, b: Rect, p: Setting, t: number, n: number) {
  const w = b.w/2, d = b.h/2, horizontal = w >= d;
  const count = Math.min(10, Math.ceil(Math.max(w,d)/(b.kind === 'wall' ? 45 : 105)));
  const rx = horizontal ? w/count : w, rz = horizontal ? d : d/count;
  const { stone, trim, light, inner, kind } = p;
  if (b.kind === 'wall') {
    e('box',stone,b.x,17,b.y,w,13,d);
    e('box',trim,b.x,30,b.y,w,2,d);
  }
  for (let i=0; i<count; i++) {
    const f = (2*i+1)/count-1;
    const x = horizontal ? b.x+w*f : b.x, z = horizontal ? b.y : b.y+d*f;
    const y = b.kind === 'wall' ? 32 : 4;
    const r = Math.min(24,rx*.83,rz*.83);
    const variation = (n+i*.618)%1;
    const pulse = .38+.1*Math.sin(t*2+x+z);
    const accent = b.kind === 'pillar' || b.kind === 'house' || (b.kind === 'wall' && i%3===0);
    if (b.kind === 'rock' || (!accent && (kind==='ice' || kind==='ridge'))) {
      e('rock',stone,x,y+7,z,rx,16+variation*11,rz);
      e('rock',trim,x-rx*.48,y+7,z+rz*.32,rx*.48,11,rz*.56);
      if (kind==='ridge' && b.kind==='tree') {
        e('timber',wood,x,y+25,z,r*.26,25,r*.26);
        for (let k=0;k<3;k++) {
          const size = r*(1.55-k*.32);
          e('cone',p.leaf,x,y+42+k*19,z,size,24,size);
          e('cone',snow,x,y+49+k*19,z,size*.88,20,size*.88);
        }
      } else if (kind==='ice' || kind==='mine' || kind==='den') {
        for (let k=-1;k<=1;k++) {
          const h = (kind==='ice' ? 43 : 17)*(1+variation*.45-Math.abs(k)*.35);
          e('gem',k ? trim : light,x+k*r*.51,y+12+h*.64,z+k*r*.19,
            r*.33,h,r*.34,n,0,-k*.22,k ? 0 : pulse);
        }
      } else if (kind==='ridge' || kind==='citadel') {
        e('rock',snow,x,y+20+variation*10,z,rx*.92,9,rz*.9);
      }
      continue;
    }
    if (!accent && b.kind==='wall') {
      e('box',stone,x,y+5,z,rx*.94,5,rz*.94);
      if (kind==='town' || kind==='mine') {
        for (const sign of sides)
          e('box',wood,x+sign*rx*.65,y+10,z,rx*.21,11+variation*6,rz*.75);
      } else if (kind==='den' || kind==='citadel') {
        e('cone',trim,x,y+19,z,r*.7,15,r*.7);
      } else if (kind==='keep' || kind==='throne') {
        e('box',trim,x,y+16,z,rx*.55,6,rz*.65);
      }
      continue;
    }

    if (kind==='town') {
      // Сваи, настил, свет за переплётом и потемневшая от воды крыша.
      for (const sign of sides) {
        e('timber',wood,x+sign*rx*.71,y+11,z+rz*.61,r*.22,12,r*.22);
        e('box',trim,x+sign*rx*.71,y+8,z+rz*.61,r*.28,2,r*.28);
      }
      e('box',wood,x,y+19,z,rx,3,rz);
      if (inner && b.kind!=='house') {
        e('timber',wood,x,y+40,z,4,22,4);
        e('box',wood,x,y+60,z,r,2,3);
        for (const sign of sides) {
          e('box',iron,x+sign*r*.74,y+51,z,4,9,4);
          e('box',light,x+sign*r*.74,y+50,z,4.2,5,4.2,0,0,0,pulse);
        }
      } else {
        e('box',stone,x,y+37,z,rx*.86,16,rz*.84);
        e('box',light,x,y+38,z+rz*.84,rx*.36,8,1,0,0,0,.52);
        e('box',wood,x,y+38,z+rz*.84+1,2,9,1);
        for (let k=0;k<4;k++)
          e('box',k%2 ? p.leaf : trim,x,y+54+k*5,z,rx*(1-k*.19),3,rz*(1-k*.19));
        e('box',wood,x,y+73,z,rx*.43,2,rz*.1);
      }
    } else if (kind==='tombs') {
      // Саркофаг с утопленной плитой и маской.
      e('box',stone,x,y+14,z,rx*.95,14,rz*.95);
      e('box',trim,x,y+29,z,rx,3,rz);
      e('box',iron,x,y+32,z,rx*.79,1,rz*.78);
      e('orb',inner ? 0xc3bb99 : trim,x,y+34,z-rz*.29,r*.48,6,r*.47);
      e('box',trim,x,y+35,z+rz*.32,r*.12,2,rz*.33);
      for (const sign of sides) {
        e('orb',light,x+sign*r*.2,y+39,z-rz*.29+2,r*.1,1.5,r*.13,0,0,0,pulse);
        e('box',trim,x+sign*r*.54,y+37,z+rz*.18,2,5,2);
      }
    } else if (kind==='den') {
      e('rock',stone,x,y+5,z,rx,9,rz);
      for (const sign of sides) {
        e('timber',wood,x+sign*r*.82,y+21,z,3,20,3,0,0,-sign*.17);
        e('cone',trim,x+sign*r,y+43,z,4,9,4);
      }
      e('orb',iron,x,y+18,z,r*.81,13,r*.81);
      e('drum',trim,x,y+27,z,r*.86,2,r*.86);
      e('drum',light,x,y+29,z,r*.73,1,r*.73,0,0,0,pulse);
      for (let k=0;k<3;k++) {
        const a = (t*.55+k/3+n)%1;
        e('orb',light,x+Math.sin(k*4+a)*r*.4,y+30+a*23,z,3-a*2,3-a*2,3-a*2,0,0,0,pulse);
      }
    } else if (kind==='mine') {
      // Крепь штольни с металлическими обоймами и подвесной лампой.
      e('box',iron,x,y+19,z,rx*.96,19,rz*.84);
      for (const sign of sides) {
        const u = x+sign*rx*.74;
        e('timber',wood,u,y+24,z+rz*.72,rx*.16,24,rz*.19);
        for (const h of [8,38]) e('box',trim,u,y+h,z+rz*.72,rx*.19,2,rz*.22);
      }
      e('box',wood,x,y+48,z,rx,5,rz);
      e('box',iron,x,y+39,z+rz*.89,1,6,1);
      e('drum',light,x,y+28,z+rz*.89,r*.27,6,r*.27,0,0,0,.65);
    } else if (kind==='ridge' || kind==='ice') {
      e('cone',stone,x,y+27,z,rx,32,rz);
      for (let k=-2;k<=2;k++) {
        const h = (inner ? 51 : 38)-Math.abs(k)*10;
        e('gem',k ? trim : light,x+k*rx*.31,y+h*.78,z+Math.cos(k*3)*rz*.29,
          rx*.23,h,rz*.37,0,0,-k*.09,k ? 0 : .29);
      }
    } else {
      const royal = kind==='throne', frost = kind==='citadel';
      const h = inner ? 64 : 48;
      e('box',stone,x,y+h/2,z,rx*.9,h/2,rz*.9);
      for (const top of [5,h]) e('box',trim,x,y+top,z,rx,4,rz);
      e('box',p.leaf,x,y+h*.56,z+rz*.9,rx*.46,h*.36,1);
      e('gem',light,x,y+h*.59,z+rz*.9+2,r*.32,10,2,0,0,0,pulse);
      for (let k=-1;k<=1;k++) {
        const u = x+k*rx*.66;
        if (frost || royal) {
          const height = (frost ? 24 : 14)-Math.abs(k)*6;
          e('cone',k ? trim : light,u,y+h+height,z,rx*.31,height,rz*.65);
        } else {
          e('box',stone,u,y+h+10,z,rx*.21,7,rz*.78);
        }
      }
      if (royal) {
        e('box',p.leaf,x,y+15,z+rz*.51,rx*.69,5,rz*.48);
        for (const sign of sides)
          e('box',trim,x+sign*rx*.74,y+19,z+rz*.51,rx*.12,10,rz*.46);
      }
    }
  }
}

export function sagaScatter(e: Emit, p: Setting, x: number, z: number, n: number, t: number) {
  if (p.kind==='town' || p.kind==='den' || p.kind==='tombs') {
    e('foliage',p.leaf,x,1,z,8,3,6,n*6);
    if (n>.62) {
      e('timber',0xb6b799,x,5,z,1.5,4,1.5);
      e('orb',p.light,x,9,z,5,2,5,0,0,0,.22+.08*Math.sin(t+x));
    }
  } else if (p.kind==='ridge' || p.kind==='ice' || p.kind==='citadel') {
    e('rock',p.trim,x,.4,z,10+n*4,2,7,n*6);
    if (n>.68) e('gem',p.light,x,5,z,3,7,3,n,0,.35,.2);
  } else {
    e('box',p.stone,x,1,z,7,2,4,n*6);
    e('rock',p.trim,x+7,1,z+4,3,2,3);
    if (n>.84) e('rock',p.light,x-4,3,z,3,1,2,n,0,0,.38);
  }
}
