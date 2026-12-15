import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import type { Area, Zone } from '../src/core/areas';
import { storyLand, type Emit } from '../src/render/three/story-land';
import { drawWeather } from '../src/render/weather';

const pairs: Record<1|2|3, Zone[]> = {
  1: ['village','forest'], 2: ['bridge','crypt'], 3: ['temple','lair'],
};

it('renders all eighteen Story settings deterministically without editing the shared map', () => {
  const s = createGame({story:true,seed:42});
  Object.assign(s.player,{x:500,y:500});
  s.time = 8;
  const scenes = new Set<string>(), fog = new Set<string>();
  for (const chapter of ['marsh','ruins','peaks'] as const) {
    s.chapterId = chapter;
    for (const stage of [1,2,3] as const) for (const zone of pairs[stage]) {
      s.levelId = `${chapter}-${stage}`;
      s.story!.zone = zone;
      const area: Area = {
        zone, width: 1000, height: 1000, start: {x:500,y:500}, name:'Test', packs:[],
        sites:[{kind:'key',x:500,y:540,name:'Key'}],
        path:[{x:250,y:460},{x:750,y:460}],
        blocks: [
          ...(['house','tree','wall','pillar','rock','water'] as const).map((kind,i) =>
            ({kind,x:250+i*100,y:320,w:80,h:112})),
          {kind:'pillar',x:500,y:580,w:50,h:60},
        ],
      };
      const before = JSON.stringify(area);
      const draw = () => {
        const meshes: Parameters<Emit>[] = [];
        storyLand((...args) => meshes.push(args),s,area,[],320,260);
        return meshes;
      };
      const meshes = draw();
      expect(meshes).toEqual(draw());
      expect(JSON.stringify(area)).toEqual(before);
      expect(meshes.length).toBeLessThanOrEqual(1500);
      expect(meshes.every(m=>m.slice(1).every(v=>v===undefined || Number.isFinite(v)))).toBe(true);
      expect(meshes.some(m=>m[4]===580 && m[3]>8)).toBe(false);
      expect(meshes.some(m=>m[4]===580 && m[5]===25 && m[7]===30)).toBe(true);
      scenes.add(JSON.stringify(meshes.filter(m=>m[4]<400)));

      const lines: number[][] = [];
      const g = {
        save(){}, restore(){}, fillRect(){}, beginPath(){}, moveTo(){}, stroke(){},
        lineTo(x:number,y:number){ lines.push([x,y]); },
        createLinearGradient:()=>({addColorStop(offset:number,color:string){if (!offset) fog.add(color);}}),
      } as unknown as CanvasRenderingContext2D;
      drawWeather(g,s,3840,2160,true);
      expect(lines).toHaveLength(0);
      drawWeather(g,s,3840,2160,false);
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.length).toBeLessThanOrEqual(128);
      expect(lines.flat().every(Number.isFinite)).toBe(true);
    }
  }
  expect(scenes.size).toBe(18);
  expect(fog.size).toBe(18);
});
