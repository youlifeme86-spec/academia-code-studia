import { describe, it, expect } from 'vitest';
import { metaFromGen, frameRect } from '../../src/play/js/game/sprites.js';

const MAN = {
  cell: { safe_margin_y: 12 },
  animation: { cellWidth: 128, cellHeight: 128, columns: 6, rows: {
    idle: { row: 0, frames: 4, fps: 4, loop: true }, walk: { row: 1, frames: 6, fps: 8, loop: true }, attack: { row: 2, frames: 4, fps: 8, loop: false } } },
};

describe('sprite-gen sheets', () => {
  it('reads cells, rows and the bottom margin from the manifest', () => {
    const m = metaFromGen(MAN, { frameWorld: 2 });
    expect([m.frameW, m.frameWorld, m.facesLeft]).toEqual([128, 2, false]);
    expect(m.pivotY).toBeCloseTo(12 / 128);
    expect(m.anims.run).toEqual(m.anims.walk);
  });
  it('uses each clip fps and holds the last frame of a one-shot clip', () => {
    const sheet = { meta: metaFromGen(MAN) };
    expect(frameRect(sheet, 'walk', 0.25)).toEqual([256, 128, 128, 128]);
    expect(frameRect(sheet, 'attack', 5)).toEqual([384, 256, 128, 128]);
  });
});
