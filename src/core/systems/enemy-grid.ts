import type { Enemy } from '../types';

const CELL_SIZE = 64;
interface Entry {
  enemy: Enemy;
  index: number;
}

/** Индекс положений на один шаг. Порядок выдачи совпадает с исходным списком врагов. */
export function createEnemyGrid(enemies: readonly Enemy[]) {
  const columns = new Map<number, Map<number, Entry[]>>();
  enemies.forEach((enemy, index) => {
    const x = Math.floor(enemy.x / CELL_SIZE);
    const y = Math.floor(enemy.y / CELL_SIZE);
    let column = columns.get(x);
    if (!column) {
      column = new Map();
      columns.set(x, column);
    }
    const cell = column.get(y);
    const entry = { enemy, index };
    if (cell) cell.push(entry);
    else column.set(y, [entry]);
  });

  return {
    nearby(x: number, y: number, reach: number): readonly Enemy[] {
      const minX = Math.floor((x - reach) / CELL_SIZE);
      const maxX = Math.floor((x + reach) / CELL_SIZE);
      const minY = Math.floor((y - reach) / CELL_SIZE);
      const maxY = Math.floor((y + reach) / CELL_SIZE);
      const candidates: Entry[] = [];
      let cellsFound = 0;
      for (let cellX = minX; cellX <= maxX; cellX++) {
        const column = columns.get(cellX);
        if (!column) continue;
        for (let cellY = minY; cellY <= maxY; cellY++) {
          const cell = column.get(cellY);
          if (!cell) continue;
          cellsFound += 1;
          for (const entry of cell) candidates.push(entry);
        }
      }
      if (candidates.length * 2 > enemies.length) return enemies;
      if (cellsFound > 1) candidates.sort((a, b) => a.index - b.index);
      return candidates.map((entry) => entry.enemy);
    },
  };
}
