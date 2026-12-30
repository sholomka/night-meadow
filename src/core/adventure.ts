import { ADVENTURE } from './config';
import { baseLevel, type BaseLevelId, type LevelId } from './levels';
import type { GameEvent, GameState, Vec } from './types';

export interface Stop extends Vec {
  name: string;
  kind: 'hold' | 'hunt' | 'visit' | 'boss';
  target: number;
  radius: number;
  instruction: string;
}

export interface Adventure {
  index: number;
  progress: number;
  fighting: boolean;
}

const { radius, seconds, kills } = ADVENTURE;

function hold(name: string, x: number, y: number, target: number, instruction: string): Stop {
  return { name, x, y, kind: 'hold', target, radius: radius.hold, instruction };
}

function entry(name: string, x: number, y: number, instruction: string): Stop {
  return { ...hold(name, x, y, seconds.seal, instruction), radius: radius.entry };
}

function hunt(name: string, x: number, y: number, target: number): Stop {
  return { name, x, y, kind: 'hunt', target, radius: radius.hunt, instruction: 'Defeat enemies inside the circle.' };
}

function visit(name: string, x: number, y: number, instruction: string): Stop {
  return { name, x, y, kind: 'visit', target: 1, radius: radius.visit, instruction };
}

function boss(name: string, x: number, y: number): Stop {
  return { name, x, y, kind: 'boss', target: 1, radius: radius.boss, instruction: 'Enter the arena to summon the boss.' };
}

const routes: Record<BaseLevelId, readonly Stop[]> = {
  'meadow-1': [
    entry('Lantern Post', 150, -80, 'Light the lantern'),
    hold('Shepherd’s Fire', 1120, -690, seconds.siege, 'Stay near the fire to keep it lit.'),
    hunt('Clover Hollow', 2410, -220, kills.medium),
    boss('Moonrise Ring', 2860, 960),
  ],
  'meadow-2': [
    hunt('Apple Orchard', -80, -150, kills.small),
    visit('Broken Windmill', -1190, -730, 'Follow the flock to the mill.'),
    hunt('Bell Tower', -1980, -1760, kills.large),
    hold('Rookery', -710, -2180, seconds.standard, 'Guard the nests inside the circle.'),
    boss('The Old Belfry', 410, -1550),
  ],
  'meadow-3': [
    hold('Oak Nursery', -160, 60, seconds.standard, 'Stay among the saplings to shield them.'),
    hunt('Briar Maze', -940, 1160, kills.medium),
    hold('Split Oak', -2270, 970, seconds.long, 'Guard the exposed roots.'),
    boss('Warden’s Grove', -3080, -170),
  ],
  'marsh-1': [
    entry('Ferry Landing', 80, 150, 'Defend the ferry'),
    hunt('Reed Channel', 490, 1380, kills.large),
    visit('Sinking Jetty', -670, 2080, 'Cross to the far jetty.'),
    hold('Fog Bell', -1760, 1400, seconds.siege, 'Stay by the bell to guide the ferry.'),
    boss('Shipwreck Basin', -2460, 2460),
  ],
  'marsh-2': [
    hold('Candle Raft', 160, 60, seconds.brief, 'Keep the candles lit inside the circle.'),
    visit('Sunken Chapel', 1210, 790, 'Reach the chapel steps.'),
    hunt('Flooded Crypt', 2320, 160, kills.horde),
    visit('Wickmaker’s Hut', 3140, 1020, 'Find the last dry wick.'),
    hold('Beacon Isle', 2650, 2320, seconds.standard, 'Stay on the isle to light the beacon.'),
    boss('The Black Mirror', 1360, 2620),
  ],
  'marsh-3': [
    hunt('Spawn Pools', -150, -80, kills.medium),
    hold('Leaking Sluice', -1430, 220, seconds.standard, 'Hold the sluice while it drains.'),
    hunt('Mudflats', -2180, -930, kills.large),
    boss('Brood Pit', -3320, -290),
  ],
  'ruins-1': [
    entry('Gatehouse', -60, 160, 'Raise the gate'),
    hold('Chain Winch', -1230, 660, seconds.standard, 'Stay near the winch to lift the gate.'),
    hunt('Barracks', -1550, 1970, kills.horde),
    hold('East Rampart', -280, 2480, seconds.standard, 'Defend the breach inside the circle.'),
    boss('Siege Court', 840, 1780),
  ],
  'ruins-2': [
    hunt('Marble Stairs', 60, -160, kills.small),
    hold('Blind Sentinel', 1180, -850, seconds.brief, 'Guard the statue as it awakens.'),
    visit('Gallery of Hands', 850, -1850, 'Reach the pointing hand.'),
    hunt('Shattered Choir', -520, -2220, kills.medium),
    hold('Last Sculptor', -1690, -1540, seconds.standard, 'Stay by the sculptor to break the curse.'),
    boss('Hall of Giants', -2580, -2560),
  ],
  'ruins-3': [
    hold('Royal Seal', -150, 80, seconds.standard, 'Stand within the seal to unlock it.'),
    hunt('Guard Court', -1420, -490, kills.large),
    visit('Crown Vault', -2500, 320, 'Reach the stolen crown.'),
    hunt('Processional Way', -3480, -580, kills.horde),
    boss('Basalt Throne', -3100, -1940),
  ],
  'peaks-1': [
    entry('Trail Cairn', 120, -120, 'Light the signal fire'),
    hunt('Goat Track', 1340, -670, kills.small),
    hold('Rope Bridge', 620, -1830, seconds.long, 'Hold the crossing for the climbers.'),
    hunt('Eagle Ledge', 1810, -2680, kills.medium),
    boss('Cloud Saddle', 1280, -3960),
  ],
  'peaks-2': [
    hold('Snow Shelter', -120, -120, seconds.brief, 'Stay inside the shelter during the gale.'),
    visit('Lost Expedition', -1280, -680, 'Reach the abandoned camp.'),
    hold('Signal Flare', -910, -1910, seconds.standard, 'Stay near the flare to guide survivors.'),
    hunt('Avalanche Chute', -2170, -2550, kills.horde),
    visit('Rescue Sled', -3220, -1820, 'Reach the rescue sled.'),
    boss('Eye of the Storm', -4100, -2750),
  ],
  'peaks-3': [
    hunt('Glacier Mouth', 150, 80, kills.medium),
    visit('Blue Crevasse', 1430, 490, 'Descend into the ice.'),
    hold('Frozen Spring', 2000, -770, seconds.standard, 'Stay near the spring to thaw it.'),
    hunt('Crystal Veins', 3290, -1300, kills.large),
    hold('Winter Seal', 2900, -2650, seconds.seal, 'Hold the circle to melt the seal.'),
    boss('Frostheart Caldera', 1550, -3040),
  ],
};

export function route(id: LevelId): readonly Stop[] {
  return routes[baseLevel(id)];
}

export function createAdventure(): Adventure {
  return { index: 0, progress: 0, fighting: false };
}

function inside(stop: Stop, point: Vec): boolean {
  return Math.hypot(point.x - stop.x, point.y - stop.y) <= stop.radius;
}

export function updateAdventure(
  state: GameState, quest: Adventure, dt: number, events: GameEvent[],
): 'advance' | 'summon' | 'win' | null {
  const stop = route(state.levelId)[quest.index]!;
  if (stop.kind === 'boss') {
    if (quest.progress === stop.target) return null;
    if (!quest.fighting) {
      if (!inside(stop, state.player)) return null;
      quest.fighting = true;
      return 'summon';
    }
    if (!events.some(event => event.type === 'enemyKilled' && event.kind === 'boss')) return null;
    quest.fighting = false;
    quest.progress = stop.target;
    return 'win';
  }

  if (stop.kind === 'hunt') {
    for (const event of events) {
      if (event.type === 'enemyKilled' && inside(stop, event)) quest.progress++;
    }
  } else if (inside(stop, state.player)) {
    quest.progress += stop.kind === 'hold' ? dt : 1;
  }
  if (quest.progress < stop.target) return null;
  quest.index++;
  quest.progress = 0;
  return 'advance';
}
