// Builds a standalone, offline HTML document with one <section> per page sized to the
// publication's page size. Printing it (or "Save as PDF" from the browser) yields one sheet per page.
import { cssToInline, frameCss } from '../render/frameStyle';
import type { Frame, Publication } from '../model/types';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const num = (n: number) => String(Number(n.toFixed(3)));
const units = { mm: (n: number) => `${num(n)}mm`, pt: (n: number) => `${num(n)}pt` };

function frameHtml(f: Frame): string {
  const style = escapeHtml(cssToInline(frameCss(f, units)));
  const attrs = `data-frame-id="${escapeHtml(f.id)}" data-kind="${f.kind}" style="${style}"`;
  if (f.kind === 'text') return `<div class="frame" ${attrs}>${escapeHtml(f.content)}</div>`;
  if (f.kind === 'image') {
    const img = `<img src="${escapeHtml(f.src)}" alt="${escapeHtml(f.alt)}" style="display: block; width: 100%; height: 100%; object-fit: ${f.fit}">`;
    return `<div class="frame" ${attrs}>${img}</div>`;
  }
  return `<div class="frame" ${attrs}></div>`;
}

const styles = (W: string, H: string) => `
  @page { size: ${W} ${H}; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .page { position: relative; overflow: hidden; background: #fff; break-after: page; page-break-after: always; }
  .page:last-of-type { break-after: auto; page-break-after: auto; }
  @media screen {
    body { background: #5b5b5b; padding: 16px 0; }
    .page { margin: 0 auto 16px; box-shadow: 0 2px 10px rgba(0,0,0,0.35); }
  }`;

export function buildPrintHtml(pub: Publication): string {
  const W = num(pub.pageSize.width);
  const H = num(pub.pageSize.height);
  const pages = pub.pages
    .map((page, i) => {
      const frames = page.frames.map(frameHtml).join('\n    ');
      return `  <section class="page" data-page="${i + 1}" data-page-id="${escapeHtml(page.id)}" style="width: ${W}mm; height: ${H}mm;">\n    ${frames}\n  </section>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="PaperWorks">
<title>${escapeHtml(pub.title)}</title>
<style>${styles(`${W}mm`, `${H}mm`)}
</style>
</head>
<body>
${pages}
</body>
</html>
`;
}
