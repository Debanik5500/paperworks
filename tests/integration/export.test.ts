// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPrintHtml } from '../../src/export/printHtml';
import { buildHarborBooklet, buildNightMarketPoster } from '../../src/samples/samples';
import { parseProjectFile, serializeProjectFile } from '../../src/model/validate';
import { addFrame, mapFrame, newPublication, newTextFrame } from '../../src/model/ops';
import type { Publication } from '../../src/model/types';

// Vitest runs from the project root (npm test / npx vitest), so the examples folder is resolved from there.
const root = process.cwd();
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('print/export HTML', () => {
  it('emits one sized section per page, in order, with every frame', () => {
    const pub = buildHarborBooklet();
    const doc = parse(buildPrintHtml(pub));
    const pages = [...doc.querySelectorAll('section.page')];
    expect(pages).toHaveLength(4);
    expect(pages.map((p) => p.getAttribute('data-page'))).toEqual(['1', '2', '3', '4']);
    expect(pages[0].getAttribute('style')).toContain('width: 148mm; height: 210mm;');
    const frameCount = doc.querySelectorAll('[data-frame-id]').length;
    expect(frameCount).toBe(pub.pages.reduce((n, p) => n + p.frames.length, 0));
  });

  it('places each frame in millimetres exactly where the model says', () => {
    const pub = buildNightMarketPoster();
    const doc = parse(buildPrintHtml(pub));
    for (const frame of pub.pages[0].frames) {
      const el = doc.querySelector(`[data-frame-id="${frame.id}"]`) as HTMLElement;
      expect(el).not.toBeNull();
      const style = el.getAttribute('style') ?? '';
      expect(style).toContain(`left: ${frame.x}mm`);
      expect(style).toContain(`top: ${frame.y}mm`);
      expect(style).toContain(`width: ${frame.w}mm`);
      expect(style).toContain(`height: ${frame.h}mm`);
    }
  });

  it('sets the CSS page size and print margins', () => {
    const html = buildPrintHtml(buildNightMarketPoster());
    expect(html).toMatch(/@page \{ size: 297mm 420mm; margin: 0; \}/);
    expect(html).toContain('<meta name="generator" content="PaperWorks">');
  });

  it('escapes user text so it cannot inject markup', () => {
    let pub: Publication = newPublication('Escape <test>', { width: 210, height: 297 }, '2026-01-01T00:00:00.000Z');
    pub = addFrame(pub, 0, { ...newTextFrame(10, 10, '<img src=x onerror="alert(1)"> & "quoted"'), id: 'evil' });
    const html = buildPrintHtml(pub);
    const doc = parse(html);
    expect(doc.querySelector('img[onerror]')).toBeNull();
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.querySelector('[data-frame-id="evil"]')?.textContent).toBe('<img src=x onerror="alert(1)"> & "quoted"');
    expect(doc.title).toBe('Escape <test>');
  });

  it('embeds images so the file works offline', () => {
    const html = buildPrintHtml(buildHarborBooklet());
    expect(html).not.toMatch(/src="https?:/);
    const imgs = parse(html).querySelectorAll('img');
    expect(imgs.length).toBe(2);
    for (const img of imgs) expect(img.getAttribute('src')?.startsWith('data:image/svg+xml')).toBe(true);
  });

  it('is deterministic: exporting twice yields identical bytes', () => {
    expect(buildPrintHtml(buildHarborBooklet())).toBe(buildPrintHtml(buildHarborBooklet()));
  });
});

describe('example project files on disk', () => {
  it('match the built-in samples byte for byte and validate', () => {
    const cases: Array<[string, Publication]> = [
      ['harbor-notes.paperworks.json', buildHarborBooklet()],
      ['night-market.paperworks.json', buildNightMarketPoster()],
    ];
    for (const [file, pub] of cases) {
      const onDisk = readFileSync(join(root, 'examples', file), 'utf8');
      expect(onDisk).toBe(serializeProjectFile(pub));
      const parsed = parseProjectFile(onDisk);
      expect(parsed.ok).toBe(true);
    }
  });

  it('exports a project file that re-imports with identical content', () => {
    const pub = mapFrame(buildHarborBooklet(), 0, 'harbor-cover-title', (f) => ({ ...f, x: 12 }));
    const back = parseProjectFile(serializeProjectFile(pub));
    expect(back).toEqual({ ok: true, value: pub });
  });
});
