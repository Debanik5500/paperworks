// Shared frame styling: the same CSS values drive the on-screen editor (px units)
// and the print/export HTML (mm and pt units), so preview and export match.
import { FONT_FAMILIES, type Frame } from '../model/types';

export type CssMap = Record<string, string>;
export type Units = { mm: (n: number) => string; pt: (n: number) => string };

const TEXT_PADDING_MM = 1;

export function frameCss(f: Frame, u: Units): CssMap {
  const box: CssMap = {
    position: 'absolute',
    left: u.mm(f.x),
    top: u.mm(f.y),
    width: u.mm(f.w),
    height: u.mm(f.h),
    boxSizing: 'border-box',
    overflow: 'hidden',
    margin: '0',
  };
  if (f.kind === 'text') {
    return {
      ...box,
      padding: u.mm(TEXT_PADDING_MM),
      fontFamily: FONT_FAMILIES[f.style.font],
      fontSize: u.pt(f.style.sizePt),
      fontWeight: f.style.bold ? '700' : '400',
      fontStyle: f.style.italic ? 'italic' : 'normal',
      textAlign: f.style.align,
      lineHeight: String(f.style.lineHeight),
      color: f.style.color,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
    };
  }
  if (f.kind === 'shape') {
    return {
      ...box,
      background: f.fill,
      border: `${u.mm(f.strokeWidth)} solid ${f.stroke}`,
      borderRadius: f.shape === 'ellipse' ? '50%' : '0',
    };
  }
  return { ...box, background: '#f3f3f3' };
}

export function cssToInline(css: CssMap): string {
  return Object.entries(css)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${v}`)
    .join('; ');
}
