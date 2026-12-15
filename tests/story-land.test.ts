import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { storyLand } from '../src/render/three/story-land';

type Area = Parameters<typeof storyLand>[2];
type Mesh = Parameters<Parameters<typeof storyLand>[0]>;
const area: Area = {
  zone: 'village', name: 'Test', start: { x: 500, y: 500 }, width: 1200, height: 1200,
  blocks: [], sites: [], path: [], packs: [],
};

function draw(changes: Partial<Area>, used: number[] = [], x = 500, time = 0) {
  const state = createGame({ seed: 42 });
  Object.assign(state.player, { x, y: 500 });
  state.time = time;
  const result: Mesh[] = [];
  storyLand((...mesh) => result.push(mesh), state, { ...area, ...changes }, used, 320, 260);
  return result;
}

it('keeps full collision footprints, culls distant blocks and lowers foreground roofs', () => {
  const blocks: Area['blocks'] = [
    { kind: 'house', x: 500, y: 565, w: 148, h: 82 },
    { kind: 'wall', x: 1100, y: 500, w: 100, h: 100 },
  ];
  const close = draw({ blocks });
  expect(close[0]!.slice(2,8)).toEqual([500,2,565,74,2,41]);
  expect(close.every(m => m[2]<1000)).toBe(true);
  expect(close.every(m => m[3]+m[6]<35)).toBe(true);
  const full = draw({ blocks }, [], 680);
  expect(full.some(m => m[3]>80)).toBe(true);
  const panel = (m: Mesh) => m[0]==='box' && m[5]===79 && (m[9] ?? 0)>0;
  const lowered = draw({ blocks }, [], 610).find(panel)!;
  const normal = full.find(panel)!;
  expect(lowered[9]).toBeLessThan(normal[9]!);
  expect((lowered[7]-5)*Math.cos(lowered[9]!)).toBeCloseTo(41/2);
});

it('lowers a pillar when the player stands against its side', () => {
  const blocks: Area['blocks'] = [{kind:'pillar', x:500,y:500,w:60,h:60}];
  const high = (m: Mesh) => m[2]===500 && m[4]===500 && m[3]>45;
  expect(draw({blocks},[],630).some(high)).toBe(true);
  expect(draw({blocks},[],543).some(high)).toBe(false);
});

it('keeps roof courses and both wheel tracks stable as the camera moves', () => {
  const scene: Partial<Area> = {
    blocks: [{ kind: 'house', x: 500, y: 300, w: 400, h: 300 }],
    path: [{ x: 300, y: 660 }, { x: 700, y: 660 }],
  };
  const meshes = draw(scene);
  const shingles = (m: Mesh) => m[0]==='box' && m[6]===1.8 && !!m[9];
  const tracks = (m: Mesh) => m[0]==='rock' && m[6]===.45;
  expect(new Set(meshes.filter(shingles).map(m => m[4])).size).toBeGreaterThanOrEqual(8);
  expect(new Set(meshes.filter(shingles).map(m => m[1])).size).toBeGreaterThan(2);
  for (const sign of [-1,1])
    expect(meshes.filter(tracks).some(m => (m[4]-660)*sign>10)).toBe(true);
  const detail = (m: Mesh) => shingles(m) || tracks(m);
  expect(draw(scene,[],520,1).filter(detail)).toEqual(meshes.filter(detail));
});

it.each(['npc','key','lever','rune','chest','gate','shrine'] as const)('activates only the selected %s', kind => {
  const sites = [{ x: 400, y: 420, kind, name: 'First' }, { x: 600, y: 420, kind, name: 'Second' }];
  const before = draw({ sites }), after = draw({ sites }, [1]);
  expect(after.filter(m => m[2]<500)).toEqual(before.filter(m => m[2]<500));
  expect(after.filter(m => m[2]>500)).not.toEqual(before.filter(m => m[2]>500));
  if (kind === 'gate') {
    const bars = (m: Mesh) => m[0]==='box' && Math.abs(m[2]-600)<30 && m[4]===420 && m[6]>20;
    expect(before.filter(bars)).toHaveLength(7);
    expect(after.filter(bars)).toHaveLength(0);
  }
});

it('renders repeatable distinct landscapes with animated water and finite transforms', () => {
  const zones: Area['zone'][] = ['village','forest','bridge','crypt','temple','lair'];
  const blocks = (['house','tree','rock','wall','pillar','water'] as const).map((kind,i) =>
    ({ kind, x: 250+i*100, y: 370, w: 90, h: 120 }));
  const path = [area.start,area.start,{ x: 710, y: 620 }];
  const scenes = zones.map(zone => {
    const meshes = draw({ blocks,path,zone });
    expect(meshes).toEqual(draw({ blocks,path,zone }));
    expect(meshes.every(m => m.slice(1).every(v => v===undefined || Number.isFinite(v)))).toBe(true);
    const ripples = (m: Mesh) => m[3]===1.8 && m[0]==='rock';
    expect(meshes.filter(ripples)).not.toEqual(draw({ blocks,path,zone },[],500,1).filter(ripples));
    return JSON.stringify(meshes);
  });
  expect(new Set(scenes).size).toBe(6);
});

it('anchors reed beds to outdoor banks while the wind moves their blades', () => {
  const blocks: Area['blocks'] = [{kind:'water', x:500,y:500,w:350,h:340}];
  const reeds = (time: number, x: number, zone: Area['zone'] = 'bridge') =>
    draw({blocks, zone}, [], x, time).filter(m => m[0]==='cone' && m[5]===1.65);
  const still = reeds(0,500);
  expect(still.length).toBeGreaterThan(0);
  expect(reeds(0,540)).toEqual(still);
  expect(reeds(1,500).map(m => m[10])).not.toEqual(still.map(m => m[10]));
  expect(reeds(0,500,'crypt')).toHaveLength(0);
});

it('reserves sites and obstacle bases before exhausting the instance budget', () => {
  const blocks = Array.from({ length: 240 }, (_,i) =>
    ({ kind: 'tree' as const, x: 200+i%20*30, y: 260+Math.floor(i/20)*32, w: 22, h: 22 }));
  const meshes = draw({ blocks, sites: [{ kind: 'gate', x: 500, y: 690, name: 'Exit' }] });
  expect(meshes.length).toBeLessThanOrEqual(1500);
  expect(meshes.some(m => m[2]===500 && m[4]===690)).toBe(true);
  expect(meshes.filter(m => m[0]==='rock' && m[5]===22*.51 && m[7]===22*.48 && m[6]===4)).toHaveLength(blocks.length);
});
