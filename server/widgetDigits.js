import { PNG } from 'pngjs';
import digits from '../src/timerDigits.json' with { type: 'json' };

const TILE_SIZE = 100;
const TILE_NAMES = ['digitsLeft', 'digitsCenter', 'digitsRight'];
const READOUT_WIDTH = TILE_NAMES.length * TILE_SIZE;
const ROW_HEIGHT = 10;
const COLUMN_WIDTH = 8;
const CHARACTER_GAP = 7;

export function renderWidgetDigits(time) {
  const patterns = Array.from(time, character => digits[character]);
  const width = patterns.reduce((total, pattern) => total + pattern[0].length * COLUMN_WIDTH, 0)
    + (patterns.length - 1) * CHARACTER_GAP;
  const top = Math.floor((TILE_SIZE - patterns[0].length * ROW_HEIGHT) / 2);
  let left = Math.floor((READOUT_WIDTH - width) / 2);
  const tiles = TILE_NAMES.map(() => new PNG({ width: TILE_SIZE, height: TILE_SIZE }));

  for (const pattern of patterns) {
    pattern.forEach((row, y) => {
      row.forEach((lit, x) => {
        if (!lit) return;
        const dotX = left + x * COLUMN_WIDTH;
        for (let dy = 0; dy < ROW_HEIGHT; dy++) {
          for (let dx = 0; dx < COLUMN_WIDTH; dx++) {
            const pixelX = dotX + dx;
            const tile = tiles[Math.floor(pixelX / TILE_SIZE)];
            const offset = ((top + y * ROW_HEIGHT + dy) * TILE_SIZE + pixelX % TILE_SIZE) * 4;
            tile.data.fill(255, offset, offset + 4);
          }
        }
      });
    });
    left += pattern[0].length * COLUMN_WIDTH + CHARACTER_GAP;
  }

  return Object.fromEntries(tiles.map((tile, index) => [TILE_NAMES[index], PNG.sync.write(tile).toString('base64')]));
}
