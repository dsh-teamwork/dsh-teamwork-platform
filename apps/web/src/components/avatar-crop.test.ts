import { describe, expect, it } from 'vitest';

import { clampOffset, scaleOf, sourceSquare } from './avatar-crop';

describe('cropping an avatar', () => {
  const landscape = { w: 800, h: 400 };

  it('fits the short side to the view at zoom 1', () => {
    expect(scaleOf(landscape, 200, 1)).toBe(0.5);
    expect(scaleOf(landscape, 200, 2)).toBe(1);
  });

  it('keeps the picture covering the whole view', () => {
    // At zoom 1 the picture is 400 by 200 in a 200 view: it moves only sideways.
    expect(clampOffset({ x: 50, y: 30 }, landscape, 200, 1)).toEqual({ x: 0, y: 0 });
    expect(clampOffset({ x: -500, y: -30 }, landscape, 200, 1)).toEqual({ x: -200, y: 0 });
    expect(clampOffset({ x: -100, y: 0 }, landscape, 200, 1)).toEqual({ x: -100, y: 0 });
  });

  it('crops the square of the picture the view shows', () => {
    // The middle of the picture at zoom 1: its central 400 by 400.
    expect(sourceSquare({ x: -100, y: 0 }, landscape, 200, 1)).toEqual({ x: 200, y: 0, side: 400 });
    // Zoomed in twice, a quarter of that, from where the view's corner lands.
    expect(sourceSquare({ x: -300, y: -100 }, landscape, 200, 2)).toEqual({ x: 300, y: 100, side: 200 });
  });
});
