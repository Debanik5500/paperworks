// Structural validation for publications read from IndexedDB or imported JSON files.
// Returns readable, path-qualified error messages instead of throwing.
import { FONT_FAMILIES, type Frame, type Publication, type TextStyle } from './types';
import { MIN_FRAME_MM, MAX_PAGE_MM, MIN_PAGE_MM } from './geometry';
import { MAX_FRAMES_PER_PAGE, MAX_PAGES } from './ops';

export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
const MAX_ERRORS = 20;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const RASTER_SRC = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,';
const UNSAFE_SVG = /<script|<foreignObject|javascript:|\son[a-z]+\s*=/i;

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Accepts embedded raster images and SVG images that carry no script or foreign content. */
export function isSafeImageSrc(src: string): boolean {
  if (RASTER_SRC.test(src)) return true;
  if (!src.startsWith(SVG_PREFIX)) return false;
  try {
    return !UNSAFE_SVG.test(decodeURIComponent(src.slice(SVG_PREFIX.length)));
  } catch {
    return false;
  }
}

class Checker {
  errors: string[] = [];
  check(cond: boolean, path: string, message: string): boolean {
    if (!cond && this.errors.length < MAX_ERRORS) this.errors.push(`${path}: ${message}`);
    return cond;
  }
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;

function validateStyle(v: unknown, c: Checker, p: string): TextStyle | null {
  if (!isObj(v)) {
    c.check(false, p, 'style must be an object');
    return null;
  }
  const ok = [
    c.check(typeof v.font === 'string' && v.font in FONT_FAMILIES, `${p}.font`, 'unknown font'),
    c.check(num(v.sizePt) && (v.sizePt as number) >= 4 && (v.sizePt as number) <= 200, `${p}.sizePt`, 'must be between 4 and 200 pt'),
    c.check(typeof v.bold === 'boolean', `${p}.bold`, 'must be true or false'),
    c.check(typeof v.italic === 'boolean', `${p}.italic`, 'must be true or false'),
    c.check(['left', 'center', 'right', 'justify'].includes(v.align as string), `${p}.align`, 'unknown alignment'),
    c.check(num(v.lineHeight) && (v.lineHeight as number) >= 0.8 && (v.lineHeight as number) <= 3, `${p}.lineHeight`, 'must be between 0.8 and 3'),
    c.check(typeof v.color === 'string' && COLOR.test(v.color), `${p}.color`, 'must be a #rrggbb colour'),
  ];
  if (!ok.every(Boolean)) return null;
  return v as unknown as TextStyle;
}

function validateFrame(v: unknown, c: Checker, p: string, page: { w: number; h: number }): Frame | null {
  if (!isObj(v)) {
    c.check(false, p, 'frame must be an object');
    return null;
  }
  const geometryOk = [
    c.check(str(v.id, 100) && v.id !== '', `${p}.id`, 'frame id is required'),
    c.check(str(v.name, 200), `${p}.name`, 'name must be text up to 200 characters'),
    c.check(num(v.x) && num(v.y) && (v.x as number) >= 0 && (v.y as number) >= 0, `${p}`, 'x and y must be finite numbers, not negative'),
    c.check(num(v.w) && num(v.h) && (v.w as number) >= MIN_FRAME_MM && (v.h as number) >= MIN_FRAME_MM, `${p}`, `width and height must be at least ${MIN_FRAME_MM} mm`),
  ].every(Boolean);
  if (!geometryOk) return null;
  const x = v.x as number, y = v.y as number, w = v.w as number, h = v.h as number;
  if (!c.check(x + w <= page.w + 0.01 && y + h <= page.h + 0.01, p, 'frame extends beyond its page')) return null;

  const base = { id: v.id as string, name: v.name as string, x, y, w, h };
  if (v.kind === 'text') {
    if (!c.check(str(v.content, 20000) && typeof v.content === 'string', `${p}.content`, 'text content must be a string up to 20000 characters')) return null;
    const style = validateStyle(v.style, c, `${p}.style`);
    return style ? { ...base, kind: 'text', content: v.content as string, style } : null;
  }
  if (v.kind === 'image') {
    const srcOk = c.check(typeof v.src === 'string' && isSafeImageSrc(v.src), `${p}.src`, 'image must be an embedded PNG, JPEG, GIF, WebP or a script-free SVG');
    const fitOk = c.check(v.fit === 'cover' || v.fit === 'contain', `${p}.fit`, 'fit must be cover or contain');
    const altOk = c.check(str(v.alt, 300), `${p}.alt`, 'alt text must be up to 300 characters');
    return srcOk && fitOk && altOk ? { ...base, kind: 'image', src: v.src as string, alt: v.alt as string, fit: v.fit as 'cover' | 'contain' } : null;
  }
  if (v.kind === 'shape') {
    const ok = [
      c.check(v.shape === 'rect' || v.shape === 'ellipse', `${p}.shape`, 'shape must be rect or ellipse'),
      c.check(typeof v.fill === 'string' && COLOR.test(v.fill), `${p}.fill`, 'fill must be a #rrggbb colour'),
      c.check(typeof v.stroke === 'string' && COLOR.test(v.stroke), `${p}.stroke`, 'stroke must be a #rrggbb colour'),
      c.check(num(v.strokeWidth) && (v.strokeWidth as number) >= 0 && (v.strokeWidth as number) <= 10, `${p}.strokeWidth`, 'must be between 0 and 10 mm'),
    ].every(Boolean);
    return ok
      ? { ...base, kind: 'shape', shape: v.shape as 'rect' | 'ellipse', fill: v.fill as string, stroke: v.stroke as string, strokeWidth: v.strokeWidth as number }
      : null;
  }
  c.check(false, `${p}.kind`, 'kind must be text, image or shape');
  return null;
}

/** Validates an in-memory publication object (e.g. one read back from IndexedDB). */
export function validatePublication(input: unknown): Validation<Publication> {
  const c = new Checker();
  if (!isObj(input)) return { ok: false, errors: ['publication: must be an object'] };
  c.check(typeof input.id === 'string' && input.id.length > 0 && input.id.length <= 100, 'id', 'id is required (up to 100 characters)');
  c.check(typeof input.title === 'string' && input.title.trim().length > 0 && input.title.length <= 200, 'title', 'title is required (up to 200 characters)');
  c.check(isObj(input.pageSize) && num(input.pageSize.width) && num(input.pageSize.height), 'pageSize', 'width and height must be numbers');
  const size = isObj(input.pageSize) ? input.pageSize : {};
  const inRange = (n: unknown) => num(n) && (n as number) >= MIN_PAGE_MM && (n as number) <= MAX_PAGE_MM;
  c.check(inRange(size.width) && inRange(size.height), 'pageSize', `page sides must be between ${MIN_PAGE_MM} and ${MAX_PAGE_MM} mm`);
  c.check(Array.isArray(input.pages) && input.pages.length >= 1 && input.pages.length <= MAX_PAGES, 'pages', `must contain 1 to ${MAX_PAGES} pages`);
  c.check(typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt)), 'createdAt', 'must be an ISO date');
  c.check(typeof input.updatedAt === 'string' && !Number.isNaN(Date.parse(input.updatedAt)), 'updatedAt', 'must be an ISO date');
  if (c.errors.length > 0 || !Array.isArray(input.pages)) return { ok: false, errors: c.errors };

  const pages = input.pages.map((rawPage, i) => {
    const p = `pages[${i}]`;
    if (!isObj(rawPage) || typeof rawPage.id !== 'string' || rawPage.id.length === 0) {
      c.check(false, p, 'page must be an object with an id');
      return null;
    }
    if (!c.check(Array.isArray(rawPage.frames) && rawPage.frames.length <= MAX_FRAMES_PER_PAGE, `${p}.frames`, `must be an array of at most ${MAX_FRAMES_PER_PAGE} frames`)) return null;
    const frames = (rawPage.frames as unknown[]).map((f, j) => validateFrame(f, c, `${p}.frames[${j}]`, { w: size.width as number, h: size.height as number }));
    if (frames.some((f) => f === null)) return null;
    return { id: rawPage.id, frames: frames as Frame[] };
  });
  if (c.errors.length > 0 || pages.some((p) => p === null)) return { ok: false, errors: c.errors.length ? c.errors : ['pages: invalid page data'] };

  return {
    ok: true,
    value: {
      id: input.id as string,
      title: (input.title as string).trim(),
      pageSize: { width: size.width as number, height: size.height as number },
      pages: pages as Publication['pages'],
      createdAt: input.createdAt as string,
      updatedAt: input.updatedAt as string,
    },
  };
}

/** Parses the text of a PaperWorks project file (.paperworks.json). */
export function parseProjectFile(text: string): Validation<Publication> {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, errors: ['file is larger than 25 MB'] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`file is not valid JSON (${(err as Error).message})`] };
  }
  if (!isObj(data) || data.format !== 'paperworks') return { ok: false, errors: ['not a PaperWorks project file (missing "format": "paperworks")'] };
  if (data.formatVersion !== 1) return { ok: false, errors: [`unsupported formatVersion ${String(data.formatVersion)}; this app reads version 1`] };
  return validatePublication(data.publication);
}

export function serializeProjectFile(pub: Publication): string {
  return JSON.stringify({ format: 'paperworks', formatVersion: 1, publication: pub }, null, 2) + '\n';
}
