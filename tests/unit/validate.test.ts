import { describe, expect, it } from 'vitest';
import { isSafeImageSrc, parseProjectFile, serializeProjectFile, validatePublication } from '../../src/model/validate';
import { buildSamples, buildHarborBooklet } from '../../src/samples/samples';
import { addFrame, newPublication, newTextFrame } from '../../src/model/ops';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

describe('validatePublication', () => {
  it('accepts both sample publications', () => {
    for (const s of buildSamples()) expect(validatePublication(s).ok).toBe(true);
  });

  it('rejects a frame that extends past its page with a located message', () => {
    const pub = clone(buildHarborBooklet());
    pub.pages[1].frames[0].x = 140;
    const r = validatePublication(pub);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/pages\[1\]\.frames\[0\]: frame extends beyond its page/);
  });

  it('rejects an unknown font and a malformed colour', () => {
    const pub = clone(buildHarborBooklet());
    const text = pub.pages[1].frames.find((f: { kind: string }) => f.kind === 'text') as any;
    text.style.font = 'Comic Sans';
    text.style.color = 'red';
    const r = validatePublication(pub);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch(/font[\s\S]*colour/);
  });

  it('rejects a publication with no pages', () => {
    const pub = clone(buildHarborBooklet());
    pub.pages = [];
    expect(validatePublication(pub).ok).toBe(false);
  });

  it('rejects a non-object input', () => {
    expect(validatePublication('nope')).toEqual({ ok: false, errors: ['publication: must be an object'] });
  });
});

describe('isSafeImageSrc', () => {
  it('allows embedded raster images and script-free SVG', () => {
    expect(isSafeImageSrc('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeImageSrc('data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg><rect/></svg>'))).toBe(true);
  });

  it('rejects SVG with script, foreign content or event handlers, and other URLs', () => {
    const bad = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    expect(isSafeImageSrc(bad('<svg><script>alert(1)</script></svg>'))).toBe(false);
    expect(isSafeImageSrc(bad('<svg onload="x()"></svg>'))).toBe(false);
    expect(isSafeImageSrc(bad('<svg><foreignObject></foreignObject></svg>'))).toBe(false);
    expect(isSafeImageSrc('https://example.invalid/pic.png')).toBe(false);
    expect(isSafeImageSrc('data:text/html;base64,PGgxPg==')).toBe(false);
  });
});

describe('project file parsing', () => {
  it('round-trips a publication through the project file format', () => {
    const pub = buildHarborBooklet();
    const r = parseProjectFile(serializeProjectFile(pub));
    expect(r).toEqual({ ok: true, value: pub });
  });

  it('gives clear errors for invalid JSON, wrong format and unsupported versions', () => {
    expect(parseProjectFile('{ not json')).toMatchObject({ ok: false });
    expect(parseProjectFile('{ not json')).toMatchObject({ errors: [expect.stringMatching(/not valid JSON/)] });
    expect(parseProjectFile('{"format":"other"}')).toMatchObject({ errors: [expect.stringMatching(/not a PaperWorks project file/)] });
    expect(parseProjectFile('{"format":"paperworks","formatVersion":9}')).toMatchObject({ errors: [expect.stringMatching(/unsupported formatVersion 9/)] });
  });

  it('keeps validation errors from the publication body', () => {
    const r = parseProjectFile(JSON.stringify({ format: 'paperworks', formatVersion: 1, publication: { id: '' } }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.startsWith('id:'))).toBe(true);
  });

  it('accepts a freshly built publication with a text frame', () => {
    const pub = addFrame(newPublication('Fresh', { width: 210, height: 297 }, '2026-01-01T00:00:00.000Z'), 0, newTextFrame(10, 10, 'Hello'));
    expect(validatePublication(pub).ok).toBe(true);
  });
});
