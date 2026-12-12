import { describe, expect, it } from 'vitest';
import { addFrame, addPage, alignFrames, duplicateFrames, mapFrame, moveFrames, newPublication, newShapeFrame, newTextFrame, removePage, reorderFrames, resizeFrame, setPageSize } from '../../src/model/ops';
import type { Publication } from '../../src/model/types';

const NOW = '2026-01-01T00:00:00.000Z';
const A4 = { width: 210, height: 297 };

function withFrames(ids: string[]): Publication {
  let pub = newPublication('Test', A4, NOW);
  for (const id of ids) {
    const f = { ...newTextFrame(10, 10), id };
    pub = addFrame(pub, 0, f);
  }
  return pub;
}

const order = (pub: Publication) => pub.pages[0].frames.map((f) => f.id);

describe('publication operations', () => {
  it('never mutates the input publication', () => {
    const pub = withFrames(['a', 'b']);
    const before = JSON.stringify(pub);
    moveFrames(pub, 0, ['a'], 5, 5);
    reorderFrames(pub, 0, ['a'], 'front');
    alignFrames(pub, 0, ['a', 'b'], 'left');
    expect(JSON.stringify(pub)).toBe(before);
  });

  it('moves frames and keeps them on the page', () => {
    const pub = withFrames(['a']);
    const moved = moveFrames(pub, 0, ['a'], 500, -500);
    expect(moved.pages[0].frames[0]).toMatchObject({ x: 210 - 80, y: 0 });
  });

  it('resizes a frame and clamps it inside the page', () => {
    const pub = withFrames(['a']);
    const r = resizeFrame(pub, 0, 'a', 300, 20);
    expect(r.pages[0].frames[0]).toMatchObject({ x: 0, w: 210, h: 20 });
  });

  it('reorders z-order for front, back, forward and backward', () => {
    const pub = withFrames(['a', 'b', 'c', 'd']);
    expect(order(reorderFrames(pub, 0, ['a'], 'front'))).toEqual(['b', 'c', 'd', 'a']);
    expect(order(reorderFrames(pub, 0, ['d'], 'back'))).toEqual(['d', 'a', 'b', 'c']);
    expect(order(reorderFrames(pub, 0, ['a'], 'forward'))).toEqual(['b', 'a', 'c', 'd']);
    expect(order(reorderFrames(pub, 0, ['c'], 'backward'))).toEqual(['a', 'c', 'b', 'd']);
  });

  it('keeps relative order when moving a group forward', () => {
    const pub = withFrames(['a', 'b', 'c']);
    expect(order(reorderFrames(pub, 0, ['a', 'b'], 'front'))).toEqual(['c', 'a', 'b']);
  });

  it('does not move a frame past a selected neighbour when going forward', () => {
    const pub = withFrames(['a', 'b', 'c']);
    expect(order(reorderFrames(pub, 0, ['a', 'b'], 'forward'))).toEqual(['c', 'a', 'b']);
  });

  it('aligns a single frame to the page and a selection to its bounds', () => {
    let pub = withFrames(['a']);
    pub = alignFrames(pub, 0, ['a'], 'hcenter');
    expect(pub.pages[0].frames[0].x).toBeCloseTo((210 - 80) / 2);

    pub = withFrames(['a', 'b']);
    pub = mapFrame(pub, 0, 'b', (f) => ({ ...f, x: 100, y: 120 }));
    pub = alignFrames(pub, 0, ['a', 'b'], 'top');
    expect(pub.pages[0].frames.map((f) => f.y)).toEqual([10, 10]);
  });

  it('duplicates frames with new ids, offset and on top of the stack', () => {
    const pub = withFrames(['a']);
    const { pub: next, newIds } = duplicateFrames(pub, 0, ['a']);
    expect(newIds).toHaveLength(1);
    const copy = next.pages[0].frames[1];
    expect(copy.id).toBe(newIds[0]);
    expect(copy.x).toBe(15);
    expect(next.pages[0].frames).toHaveLength(2);
  });

  it('shrinks the page and pulls frames back inside', () => {
    let pub = withFrames(['a']);
    pub = mapFrame(pub, 0, 'a', (f) => ({ ...f, x: 150, y: 250 }));
    const small = setPageSize(pub, { width: 148, height: 210 });
    const f = small.pages[0].frames[0];
    expect(f.x + f.w).toBeLessThanOrEqual(148);
    expect(f.y + f.h).toBeLessThanOrEqual(210);
    expect(small.pageSize).toEqual({ width: 148, height: 210 });
  });

  it('adds and removes pages but always keeps at least one', () => {
    let pub = newPublication('Test', A4, NOW);
    pub = addPage(pub, 0);
    expect(pub.pages).toHaveLength(2);
    pub = removePage(pub, 1);
    expect(pub.pages).toHaveLength(1);
    expect(() => removePage(pub, 0)).toThrow(/at least one page/);
  });

  it('adds a shape frame with the expected kind', () => {
    const pub = addFrame(newPublication('Test', A4, NOW), 0, newShapeFrame('ellipse', 10, 10));
    expect(pub.pages[0].frames[0]).toMatchObject({ kind: 'shape', shape: 'ellipse' });
  });
});
