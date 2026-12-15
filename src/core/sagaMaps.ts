import type { Area, Rect, Site, Zone } from './areas';
import type { LevelId } from './levels';

// Координаты в сотнях пикселей. Узлы заданий лежат прямо на дороге,
// тайник отмечаем отдельно, чтобы дорога не выдавала обходной путь.
type Point = [number, number];
type Stop = Point | [number, number, Site['kind'], string, string?];
type Layout = [Rect['kind'], number, number, number, number];
const point = ([x, y]: Point) => ({ x: x * 100, y: y * 100 });

function map(zone: Zone, name: string, brief: string, size: Point, road: Stop[],
  cache: [number, number, string], camps: Point[], layout: Layout[], openPass=false): Area {
  const path = road.map(([x, y]) => point([x, y]));
  const sites: Site[] = [];
  for (const [x, y, kind, title, dialogue] of road) {
    if (kind && title) sites.push({ ...point([x, y]), kind, name: title, dialogue });
  }
  sites.splice(-1, 0, { ...point([cache[0], cache[1]]), kind: 'chest', name: cache[2] });
  const blocks = layout.map(([kind, x, y, w, h]) => ({ kind, ...point([x, y]), w: w * 100, h: h * 100 }));
  // Парные ориентиры у входа оставляют свободным первый отрезок дороги.
  const start = path[0]!, next = path[1]!;
  const angle = Math.atan2(next.y-start.y,next.x-start.x);
  // На открытом перевале оставляем место для уклонения от первой стаи.
  for (const sign of [-1,1]) {
    if (openPass) break;
    const x=start.x+Math.cos(angle)*38-Math.sin(angle)*sign*170;
    const y=start.y+Math.sin(angle)*38+Math.cos(angle)*sign*170;
    if (x<65 || y<65 || x>size[0]*100-65 || y>size[1]*100-65) continue;
    if (blocks.some(b=>Math.abs(x-b.x)<b.w/2+68 && Math.abs(y-b.y)<b.h/2+68)) continue;
    blocks.push({kind:sign<0?'house':'pillar',x,y,w:96,h:86});
  }
  return {
    zone, name, brief, width: size[0] * 100, height: size[1] * 100,
    start, path, sites, packs: camps.map(point), blocks,
  };
}

export const sagaMaps: Partial<Record<LevelId, readonly [Area, Area]>> = {
  'marsh-1': [
    map('village', 'Drowned Market', 'A ferry bell rings above the flooded stalls. Find the last boat out.', [42, 24],
      [[2,18],[7,18],[7,10,'npc','Ferryman Kit','“My boat is tied to the steeple. Fetch the hook and lower the chain!”'],
        [12,10],[12,5],[19,5,'key','Boat Hook'],[24,5],[24,17],[31,17,'lever','Quay Chain'],[36,17],[40,12,'gate','Bell Canal']],
      [17,20,'Spice Chest'], [[6,13],[11,7],[16,5],[23,10],[24,15],[29,19],[36,14]],
      [['house',3,6,5,4],['water',10,18,2,12],['house',16,12,6,6],['water',21,16,3,16],
        ['house',27,8,3,8],['water',32,7,5,14],['house',29,22,5,3],['tree',38,6,3,3],['water',39,21,6,4]]),
    map('forest', 'Belfry Isles', 'The Mire Colossus follows the bell. Silence it before the ferry crosses.', [46, 26],
      [[2,6],[9,6],[13,10],[13,17,'lever','Bell Brake'],[13,21],[22,21],[22,12],[27,7,'shrine','Bell Shrine'],
        [32,7],[36,13],[42,13,'gate','Undertaker’s Dock']],
      [5,21,'Sunken Skiff'], [[7,6],[14,12],[10,19],[18,21],[23,14],[25,8],[32,9],[37,16]],
      [['water',6,13,12,6],['tree',9,23,2,5],['water',18,9,4,18],['house',25,3,5,4],
        ['water',29,17,8,7],['pillar',30,10,2,2],['water',36,24,12,4],['tree',39,4,5,4],['house',43,22,4,4]]),
  ],
  'marsh-2': [
    map('bridge', 'Procession Causeway', 'A funeral barge blocks the catacombs. Free its mooring and face the drowned watch.', [44, 26],
      [[2,13],[8,13,'key','Bone Knife'],[8,21],[18,21],[18,13,'shrine','Mourner’s Shrine'],[18,5],[28,5],
        [32,9,'lever','Mooring Pin'],[32,15],[41,15,'gate','Ossuary Mouth']],
      [24,22,'Burial Urn'], [[6,11],[8,18],[14,21],[18,9],[22,5],[29,7],[33,13],[37,17]],
      [['water',12,9,5,18],['water',14,25,8,2],['pillar',5,5,3,3],['water',24,14,7,12],
        ['wall',30,21,2,10],['pillar',32,4,2,2],['water',39,6,5,9],['water',38,23,9,6]]),
    map('crypt', 'Catacombs of Wax', 'The Lantern Witch lights the burial lamps with stolen breath. Shut off the gas.', [42, 28],
      [[3,23],[11,23],[11,15,'shrine','Breath Shrine'],[6,15],[6,6],[18,6],[18,13,'lever','Gas Valve'],
        [18,21],[27,21,'key','Wick of Souls'],[31,17],[31,10],[38,10,'gate','Lantern Well']],
      [25,4,'Wax Seal'], [[7,22],[10,17],[6,10],[13,6],[18,10],[19,18],[24,22],[30,14]],
      [['wall',5,19,10,2],['wall',11,10,7,2],['wall',14,18,2,14],['pillar',3,4,2,2],
        ['wall',22,7,2,14],['water',25,16,8,4],['pillar',27,9,3,3],['wall',31,3,2,6],
        ['wall',35,23,12,2],['pillar',37,18,3,3]]),
  ],
  'marsh-3': [
    map('temple', 'The Reed Circle', 'Trace the life of a frog across the three stones to reveal the witch’s den.', [44, 30],
      [[2,14],[8,14],[8,6,'rune','Egg'],[17,6],[22,11],[22,22,'rune','Tadpole'],[30,22],
        [35,17],[35,7,'rune','Frog'],[41,7],[41,14,'gate','Hollow Willow']],
      [12,25,'Reed Basket'], [[6,10],[12,6],[19,9],[21,16],[25,23],[32,20],[35,11],[40,9]],
      [['tree',4,5,3,6],['water',14,15,9,10],['tree',6,23,6,5],['water',20,27,7,5],
        ['water',28,10,8,16],['tree',30,26,6,3],['pillar',37,4,2,3],['water',40,24,7,8]]),
    map('lair', 'Mother’s Stillhouse', 'Mother of the Bog keeps the town in a bottle. Break her still and set the river free.', [45, 24],
      [[2,5],[10,5,'npc','The Bottled Mayor','“I can see the whole town through this glass. Drain the still before she drinks us!”'],
        [16,5],[16,18,'lever','Still Tap'],[23,18],[28,12,'shrine','Bottle Shrine'],[41,12,'gate','River Source']],
      [7,20,'Cork Cellar'], [[7,7],[14,6],[16,13],[19,18],[24,16],[28,9],[34,14]],
      [['house',6,12,8,5],['water',12,17,3,14],['water',21,7,6,14],['pillar',25,22,3,4],
        ['house',29,5,6,4],['rock',31,19,6,5],['water',39,3,10,5],['tree',40,21,5,4]]),
  ],
  'ruins-1': [
    map('village', 'Castle Forecourt', 'The castle has raised its own drawbridge. Find the mason who built it.', [44, 26],
      [[2,12],[9,12,'npc','Mason Vale','“The king bricked up the door behind us. Turn the crane and climb through the breach.”'],
        [15,12],[15,20],[26,20,'lever','Stone Crane'],[26,8],[33,8],[41,8,'gate','Curtain Breach']],
      [19,4,'Mason’s Tools'], [[6,13],[13,15],[17,20],[22,21],[26,14],[30,8],[37,10]],
      [['house',6,5,7,5],['house',6,20,6,6],['wall',12,5,2,10],['wall',20,13,8,2],
        ['pillar',21,9,3,3],['wall',30,17,2,14],['wall',35,4,10,2],['house',37,18,8,7]]),
    map('forest', 'The Broken Keep', 'The Gate Sentinel still takes orders. Find the seal and strike its name from the muster.', [45, 28],
      [[2,22],[8,22],[8,7],[15,7,'key','Royal Seal'],[21,7],[21,15],[16,15,'shrine','Muster Tablet'],
        [16,22],[29,22],[29,14],[41,14,'gate','Dungeon Stair']],
      [33,4,'Archers’ Pay'], [[8,18],[8,11],[11,7],[19,6],[19,15],[20,22],[29,19],[34,13]],
      [['wall',4,13,5,2],['wall',13,15,2,12],['wall',17,11,7,2],['pillar',18,3,3,3],
        ['wall',24,9,2,18],['pillar',21,19,3,2],['wall',31,8,12,2],['pillar',33,21,3,3],
        ['wall',41,23,2,9],['pillar',40,5,3,3]]),
  ],
  'ruins-2': [
    map('bridge', 'The Chain Mine', 'The miners cut the lift loose. Recover its crank and challenge the pit guard.', [48, 24],
      [[2,5],[11,5,'lever','Ore Chute'],[11,15],[18,15],[18,20,'key','Lift Crank'],[26,20],[26,5],
        [34,5,'lever','Cage Hoist'],[39,10],[45,10,'gate','Chain Lift']],
      [6,20,'Tin Lunchbox'], [[6,5],[10,10],[14,15],[21,20],[26,15],[27,8],[32,5],[40,12]],
      [['rock',5,13,7,8],['rock',16,6,5,12],['wall',14,21,2,6],['water',22,12,4,11],
        ['rock',32,15,8,12],['pillar',30,2,2,2],['rock',42,19,10,6],['rock',43,3,7,3]]),
    map('crypt', 'Hall of Statues', 'Stop the pressure plates. The Sphinx guards the only witness to the king’s oath.', [46, 26],
      [[2,13],[10,13,'npc','The Last Miner','“That statue spoke my name. Stop the press and bring me its tongue.”'],
        [10,5],[22,5,'lever','Stone Press'],[22,20],[31,20,'key','Marble Tongue'],[35,14],[42,14,'gate','Witness Stand']],
      [14,22,'Carver’s Case'], [[7,12],[12,5],[17,6],[22,10],[23,17],[28,20],[34,13]],
      [['pillar',5,6,4,4],['pillar',5,20,4,4],['wall',15,14,9,2],['pillar',16,10,3,3],
        ['pillar',18,19,3,3],['wall',26,8,2,16],['pillar',31,6,4,4],['pillar',31,13,3,3],
        ['wall',39,4,9,2],['wall',40,23,10,2]]),
  ],
  'ruins-3': [
    map('temple', 'Gallery of Oaths', 'Read the king’s oath in stone. He served as page, then knight, then king.', [43, 28],
      [[2,5],[8,5],[8,20,'rune','Page'],[19,20],[19,6,'rune','Knight'],[30,6],[30,21,'rune','King'],
        [37,21],[40,16,'gate','Ivory Doors']],
      [14,4,'Page’s Satchel'], [[7,9],[8,16],[13,20],[19,15],[19,9],[25,6],[30,12],[32,20]],
      [['wall',4,15,2,14],['pillar',13,10,4,4],['pillar',13,16,4,4],['wall',15,25,14,2],
        ['wall',24,17,3,16],['pillar',28,25,3,3],['pillar',35,6,4,4],['wall',38,10,10,2]]),
    map('lair', 'Throne of Basalt', 'The Stone King swore to kneel before his people. Bring their petition to the throne.', [48, 30],
      [[3,15],[11,15,'key','People’s Petition'],[11,6],[22,6,'shrine','Oath Altar'],[22,24],
        [31,24,'lever','Throne Chain'],[36,15],[44,15,'gate','Vacant Throne']],
      [6,25,'Royal Purse'], [[8,14],[11,10],[16,6],[22,11],[22,19],[26,24],[34,18],[39,13]],
      [['wall',6,6,2,12],['wall',11,23,2,14],['pillar',16,11,4,4],['pillar',16,19,4,4],
        ['pillar',28,11,4,4],['pillar',28,19,4,4],['wall',33,6,2,12],['pillar',38,6,4,4],
        ['pillar',38,24,4,4],['wall',46,6,4,2],['wall',46,24,4,2]]),
  ],
  'peaks-1': [
    map('village', 'Snowline Camp', 'The last climbing party vanished above the snowline. Pick up their trail at camp.', [40, 30],
      [[2,25],[8,25,'npc','Guide Nell','“They cut their rope to save me. Take my axe and follow the red flags.”'],
        [8,15],[16,15,'key','Ice Axe'],[16,6],[27,6],[27,15,'shrine','Trail Cairn'],[37,15,'gate','Snow Saddle']],
      [22,25,'Climber’s Pack'], [[8,21],[11,15],[16,11],[21,6],[27,10],[30,15],[35,13]],
      [['house',3,17,5,7],['house',13,22,6,6],['rock',9,7,9,7],['rock',21,15,6,12],
        ['rock',29,24,7,10],['pillar',32,9,3,3],['rock',36,4,8,6],['rock',37,22,5,5]]),
    map('forest', 'Wolfspine Ridge', 'The Glacier Wolf circles the stranded party. Ring the rescue bell to draw it out.', [50, 24],
      [[2,11],[9,11],[15,5,'shrine','Wind Cairn'],[20,5],[25,10],[25,18],[34,18,'lever','Rescue Bell'],
        [39,12],[46,12,'gate','Rope Descent']],
      [14,20,'Lost Rations'], [[7,12],[12,8],[18,5],[24,9],[26,15],[30,18],[37,15],[41,11]],
      [['rock',6,5,9,6],['rock',7,20,10,8],['rock',17,13,9,7],['rock',21,21,5,5],
        ['rock',30,6,6,12],['rock',36,8,5,6],['rock',32,23,11,2],['rock',44,20,10,5],['rock',45,4,8,5]],true),
  ],
  'peaks-2': [
    map('bridge', 'Blue Ice Chasm', 'A frost giant stands between the rope teams. Anchor the line and cross the chasm.', [44, 28],
      [[2,20],[10,20,'key','Steel Piton'],[10,7],[20,7,'lever','Rope Tensioner'],[26,7],
        [26,19],[32,19],[37,13],[41,13,'gate','Glacial Tunnel']],
      [19,23,'Frozen Sled'], [[6,20],[10,15],[11,8],[17,7],[26,10],[26,16],[31,19],[36,14]],
      [['rock',5,9,6,11],['water',15,17,5,14],['rock',21,16,5,9],['water',21,3,14,4],
        ['water',31,8,5,16],['rock',28,25,11,5],['rock',39,6,7,6],['water',40,23,8,9]]),
    map('crypt', 'Echo Ice Caves', 'The Storm Raven hunts by sound. Stop the singing vents and steal its feather.', [48, 28],
      [[2,8],[12,8,'key','Crystal Wedge'],[12,21],[21,21],[21,12,'lever','Vent Shutter'],[28,12],
        [28,5],[35,5,'key','Thunder Feather'],[35,14],[44,14,'gate','Storm Eye']],
      [5,24,'Crystal Pocket'], [[6,8],[12,12],[12,18],[17,21],[21,15],[26,12],[31,5],[35,11],[39,16]],
      [['rock',6,15,9,8],['water',8,24,3,8],['rock',17,9,5,18],['rock',24,6,6,7],
        ['water',26,20,5,12],['pillar',32,11,3,4],['rock',34,23,8,7],['rock',42,5,8,7],['rock',45,23,6,7]]),
  ],
  'peaks-3': [
    map('temple', 'Citadel of Winds', 'Open the weather lock. A whisper grows into a gust, then a gale.', [46, 30],
      [[2,15],[10,15,'rune','Whisper'],[10,6],[22,6,'rune','Gust'],[30,6],[30,24,'rune','Gale'],
        [38,24],[42,16,'gate','Polar Arch']],
      [18,25,'Weather Chest'], [[6,14],[10,10],[15,6],[26,6],[30,11],[30,18],[34,24],[41,20]],
      [['pillar',5,8,4,4],['pillar',5,22,4,4],['wall',13,22,2,14],['water',20,15,10,10],
        ['wall',26,24,2,10],['wall',34,10,2,20],['pillar',40,6,4,4],['pillar',43,26,4,4]]),
    map('lair', 'Winter’s Crown', 'The Heart of Winter beats beneath the citadel. Wake the sun before the final thaw.', [50, 30],
      [[2,15],[9,15,'npc','Keeper Sol','“We hid the sun here to keep it safe. Turn the lens and give it back to the world.”'],
        [15,15],[15,23,'lever','Sun Lens'],[25,23],[25,7,'shrine','Dawn Mirror'],[35,7],
        [35,15,'shrine','Noon Mirror'],[45,15,'gate','Sun Cradle']],
      [16,5,'Sun Dial'], [[6,15],[13,16],[18,23],[25,19],[25,12],[29,7],[35,11],[39,15]],
      [['rock',6,6,9,7],['rock',6,24,9,7],['wall',16,10,11,2],['pillar',20,17,4,5],
        ['water',21,4,4,7],['pillar',30,14,4,6],['wall',34,21,11,2],['water',30,26,6,6],
        ['pillar',40,6,4,4],['pillar',40,25,4,4],['rock',47,4,6,6],['rock',47,26,6,6]]),
  ],
};
