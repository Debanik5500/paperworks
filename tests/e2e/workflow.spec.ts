import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => fileURLToPath(new URL(`../../docs/screenshots/${name}`, import.meta.url));

function makePng(width: number, height: number): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (width * y + x) << 2;
      png.data[i] = (x * 255) / width;
      png.data[i + 1] = 90;
      png.data[i + 2] = (y * 255) / height;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-status')).toHaveText(/^Saved/, { timeout: 10_000 });
}

async function openLibraryDoc(page: Page, id: string) {
  await page.locator(`[data-testid="library-open"][data-doc-id="${id}"]`).click();
  await expect(page.getByTestId('page-caption')).toContainText('Page 1 of');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toContainText('Harbor Notes');
  await waitSaved(page);
});

test('design a booklet: edit text and images, reopen after reload, preview and verify placement', async ({ page }) => {
  // Open the four-page sample booklet and go to page 2.
  await openLibraryDoc(page, 'sample-harbor-notes');
  await expect(page.getByTestId('page-caption')).toContainText('of 4');
  await page.getByTestId('thumbnail').nth(1).click();
  await expect(page.getByTestId('page-caption')).toContainText('Page 2 of 4');

  // Add a text frame, type into it and place it precisely.
  await page.getByTestId('add-text').click();
  const editorPage = page.getByTestId('editor-page');
  await expect(editorPage.getByTestId('frame').filter({ hasText: 'Type here' })).toHaveCount(1);
  await page.getByTestId('text-content').fill('Edited in the browser test');
  await page.getByTestId('frame-x').fill('20');
  await page.getByTestId('frame-y').fill('150');
  await expect(editorPage.getByTestId('frame').filter({ hasText: 'Edited in the browser test' })).toHaveCount(1);

  // Add an image, sized from its natural aspect ratio.
  const framesBefore = await editorPage.getByTestId('frame').count();
  await page.getByTestId('add-image-input').setInputFiles({ name: 'swatch.png', mimeType: 'image/png', buffer: makePng(40, 30) });
  await expect(editorPage.getByTestId('frame')).toHaveCount(framesBefore + 1);
  await expect(page.getByTestId('frame-properties')).toBeVisible();

  // Undo and redo are real history steps.
  await page.getByTestId('undo').click();
  await expect(editorPage.getByTestId('frame')).toHaveCount(framesBefore);
  await page.getByTestId('redo').click();
  await expect(editorPage.getByTestId('frame')).toHaveCount(framesBefore + 1);

  await waitSaved(page);
  await page.screenshot({ path: shot('editor-booklet.png') });

  // Reload: the edited document comes back from IndexedDB.
  await page.reload();
  await expect(page.getByTestId('library')).toContainText('Harbor Notes');
  await waitSaved(page);
  await openLibraryDoc(page, 'sample-harbor-notes');
  await page.getByTestId('thumbnail').nth(1).click();
  const reopened = page.getByTestId('editor-page');
  await expect(reopened.getByTestId('frame').filter({ hasText: 'Edited in the browser test' })).toHaveCount(1);
  await expect(reopened.locator('img[alt="swatch"]')).toHaveCount(1);

  // Print preview shows the four sheets at their real placement.
  await page.getByTestId('print-preview-open').click();
  const preview = page.frameLocator('[data-testid="preview-frame"]');
  await expect(preview.locator('section.page')).toHaveCount(4);
  const placed = preview.locator('[data-frame-id]').filter({ hasText: 'Edited in the browser test' });
  await expect(placed).toHaveCount(1);
  await expect(placed).toHaveAttribute('style', /left: 20mm/);
  await expect(placed).toHaveAttribute('style', /top: 150mm/);
  await page.screenshot({ path: shot('print-preview.png') });
  await page.getByTestId('preview-close').click();

  // Exported print HTML is written to disk with the same four pages.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-html').click()]);
  const html = readFileSync((await download.path())!, 'utf8');
  expect(download.suggestedFilename()).toBe('harbor-notes.print.html');
  expect(html.match(/<section class="page"/g)).toHaveLength(4);
  expect(html).toContain('Edited in the browser test');
  expect(html).toContain('@page { size: 148mm 210mm; margin: 0; }');

  // Real print render: Chromium paginates the exported HTML with its @page rules into a PDF.
  const printPage = await page.context().newPage();
  await printPage.setContent(html, { waitUntil: 'load' });
  const pdf = (await printPage.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  await printPage.close();
  expect(pdf.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(4);
  // A5 portrait is 148 x 210 mm = 419.53 x 595.28 pt; Chromium rounds the box (e.g. 420 x 594.96).
  const box = pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  expect(box).not.toBeNull();
  expect(Math.abs(Number(box![1]) - 419.53)).toBeLessThan(2);
  expect(Math.abs(Number(box![2]) - 595.28)).toBeLessThan(2);
});

test('dragging a frame towards the page centre snaps it and shows an alignment guide', async ({ page }) => {
  await openLibraryDoc(page, 'sample-harbor-notes');
  await page.getByTestId('add-text').click();
  const frame = page.getByTestId('editor-page').getByTestId('frame').filter({ hasText: 'Type here' });
  await expect(frame).toHaveCount(1);
  const pageBox = (await page.getByTestId('editor-page').boundingBox())!;
  const f = (await frame.boundingBox())!;
  const fx = f.x + f.width / 2;
  const fy = f.y + f.height / 2;
  // The default frame already sits near the centre, so drag it away first, then back to 1px short of the exact centre.
  const target = pageBox.x + pageBox.width / 2 + 1;
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  await page.mouse.move(fx + 60, fy, { steps: 4 });
  await page.mouse.move(target, fy, { steps: 6 });
  await expect(page.getByTestId('guide').first()).toBeVisible();
  await page.mouse.up();
  await waitSaved(page);
});

test('rectangle and ellipse frames are added in the editor and exported as shapes', async ({ page }) => {
  await openLibraryDoc(page, 'sample-harbor-notes');
  await page.getByTestId('thumbnail').nth(1).click();
  await expect(page.getByTestId('page-caption')).toContainText('Page 2 of 4');
  const editorPage = page.getByTestId('editor-page');
  const shapes = editorPage.locator('[data-kind="shape"]');
  const shapeIds = () => shapes.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.frameId!));
  const before = await shapeIds();

  await page.getByTestId('add-rect').click();
  await expect(shapes).toHaveCount(before.length + 1);
  await page.getByTestId('add-ellipse').click();
  await expect(shapes).toHaveCount(before.length + 2);
  await waitSaved(page);

  const added = (await shapeIds()).filter((id) => !before.includes(id));
  expect(added).toHaveLength(2);
  const [rectId, ellipseId] = added;

  // The exported print HTML carries both shapes, with the ellipse rounded and the rectangle square.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-html').click()]);
  const html = readFileSync((await download.path())!, 'utf8');
  const styleOf = (id: string) => html.match(new RegExp(`data-frame-id="${id}" data-kind="shape" style="([^"]*)"`))?.[1] ?? '';
  expect(styleOf(rectId)).toContain('border-radius: 0');
  expect(styleOf(ellipseId)).toContain('border-radius: 50%');
});

test('page size and zoom controls change the page and the view', async ({ page }) => {
  await openLibraryDoc(page, 'sample-harbor-notes');
  await expect(page.getByTestId('page-caption')).toContainText('148 × 210 mm');
  await page.getByTestId('page-size-select').selectOption('a3');
  await expect(page.getByTestId('page-caption')).toContainText('297 × 420 mm');
  await waitSaved(page);

  const zoom = page.getByTestId('zoom-label');
  const percent = async () => Number((await zoom.textContent())!.replace('%', ''));
  const start = await percent();
  await page.getByTestId('zoom-in').click();
  await expect.poll(percent).toBeGreaterThan(start);
  const zoomedIn = await percent();
  await page.getByTestId('zoom-out').click();
  await expect.poll(percent).toBeLessThan(zoomedIn);
});

test('project file round trip: export JSON, reset to samples and import it back', async ({ page }) => {
  await openLibraryDoc(page, 'sample-night-market');
  await expect(page.getByTestId('page-caption')).toContainText('297 × 420 mm');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-json').click()]);
  const path = (await download.path())!;

  await page.getByTestId('reset-samples').click();
  await expect(page.getByTestId('notice')).toContainText('Restored the two sample publications');
  await expect(page.getByTestId('library-open')).toHaveCount(2);

  await page.getByTestId('import-file').setInputFiles(path);
  await expect(page.getByTestId('notice')).toContainText('Imported "Night Market Poster"');
  await expect(page.getByTestId('page-caption')).toContainText('297 × 420 mm');
});

test('invalid imports are refused with a clear message', async ({ page }) => {
  await page.getByTestId('import-file').setInputFiles({ name: 'broken.paperworks.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"paperworks","formatVersion":1,"publication":{"id":"x"}}') });
  const notice = page.getByTestId('notice');
  await expect(notice).toContainText('Import failed');
  await expect(notice).toContainText('title:');
  await expect(page.getByTestId('library-open')).toHaveCount(2);
});

test('night market poster: layering, alignment and a screenshot', async ({ page }) => {
  await openLibraryDoc(page, 'sample-night-market');
  const editor = page.getByTestId('editor-page');
  await editor.getByTestId('frame').filter({ hasText: 'Riverside Square' }).click();
  await expect(page.getByTestId('frame-name')).toHaveValue('Opening hours');
  await page.getByTestId('z-front').click();
  await expect(page.getByTestId('layers').locator('li').first()).toContainText('Opening hours');
  await page.getByTestId('align-hcenter').click();
  await page.screenshot({ path: shot('poster-layers.png') });
  await waitSaved(page);
});
