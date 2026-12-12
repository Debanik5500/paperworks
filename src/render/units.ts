import { PT_TO_MM, PX_PER_MM_AT_100 } from '../model/geometry';
import type { Units } from './frameStyle';

/** Screen units for a given zoom: `ppm` is device pixels per millimetre. */
export function screenUnits(ppm: number): Units {
  return {
    mm: (n) => `${n * ppm}px`,
    pt: (n) => `${n * PT_TO_MM * ppm}px`,
  };
}

export function ppmForZoom(zoom: number): number {
  return PX_PER_MM_AT_100 * zoom;
}
