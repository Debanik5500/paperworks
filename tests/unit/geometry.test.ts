import { describe, expect, it } from 'vitest';
import { alignRects, clampRectToPage, computeSnap, boundsOf } from '../../src/model/geometry';

const A4 = { width: 210, height: 297 };

describe('computeSnap', () => {
  it('snaps a frame that is close to the page centre and reports a vertical guide', () => {
    // Centre of this 40 mm frame is at x=103 (page centre 105): within 3 mm, so it snaps by +2.
    const r = computeSnap({ x: 83, y: 50, w: 40, h: 20 }, [], A4, 4);
    expect(r.dx).toBeCloseTo(2);
    expect(r.dy).toBe(0);
    expect(r.guides).toHaveLength(1);
    expect(r.guides[0]).toMatchObject({ axis: 'x', pos: 105 });
  });

  it('snaps to the edge of another frame', () => {
    const other = { x: 20, y: 20, w: 50, h: 50 };
    const r = computeSnap({ x: 71.5, y: 100, w: 30, h: 30 }, [other], A4, 2);
    expect(r.dx).toBeCloseTo(-1.5);
    expect(r.guides.find((g) => g.axis === 'x')?.pos).toBe(70);
  });

  it('does nothing when nothing is within the threshold', () => {
    const r = computeSnap({ x: 30, y: 30, w: 20, h: 20 }, [], A4, 1);
    expect(r).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});

describe('clampRectToPage', () => {
  it('pulls a rectangle back inside the page', () => {
    expect(clampRectToPage({ x: 200, y: -5, w: 30, h: 10 }, A4)).toEqual({ x: 180, y: 0, w: 30, h: 10 });
  });

  it('shrinks a rectangle that is larger than the page', () => {
    expect(clampRectToPage({ x: 0, y: 0, w: 300, h: 10 }, A4)).toEqual({ x: 0, y: 0, w: 210, h: 10 });
  });
});

describe('alignRects', () => {
  const rects = [
    { x: 10, y: 10, w: 20, h: 10 },
    { x: 50, y: 40, w: 10, h: 30 },
  ];

  it('aligns to the selection bounds', () => {
    const bounds = boundsOf(rects)!;
    expect(alignRects(rects, 'left', bounds).map((p) => p.x)).toEqual([10, 10]);
    expect(alignRects(rects, 'right', bounds).map((p) => p.x)).toEqual([40, 50]);
    expect(alignRects(rects, 'bottom', bounds).map((p) => p.y)).toEqual([60, 40]);
  });

  it('centres horizontally within the bounds', () => {
    const bounds = { x: 0, y: 0, w: 100, h: 100 };
    expect(alignRects(rects, 'hcenter', bounds).map((p) => p.x)).toEqual([40, 45]);
  });
});
