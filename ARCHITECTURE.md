# PaperWorks architecture

## Overview

PaperWorks is a React 18 + TypeScript single-page app built with Vite. Its state is a single immutable `Publication` value held in a history reducer. Pure functions in `src/model` produce every change, so undo, redo, validation and export all operate on the same data. Persistence uses IndexedDB through the `idb` wrapper. There is no backend and no network access at runtime.

```
UI components (App, Editor, Inspector, Sidebar, PrintPreview)
        |  call pure ops, dispatch history actions
        v
src/model (ops, geometry, history, validate)  <-- src/samples (fixed sample data)
        |                         |
        v                         v
src/storage/db.ts (IndexedDB)   src/export/printHtml.ts + src/render/frameStyle.ts
```

## Data model (`src/model/types.ts`)

- All geometry is in millimetres from the top-left corner of a page.
- `Publication`: `id`, `title`, `pageSize { width, height }`, `pages[]`, `createdAt`, `updatedAt` (ISO strings).
- `Page`: `id` and `frames[]`. Array order is z-order: index 0 is the bottom.
- `Frame` is a discriminated union on `kind`:
  - `text`: `content`, `style` (`font` key, `sizePt`, `bold`, `italic`, `align`, `lineHeight`, `color`).
  - `image`: `src` (embedded data URL), `alt`, `fit` (`cover` or `contain`).
  - `shape`: `shape` (`rect` or `ellipse`), `fill`, `stroke`, `strokeWidth`.
- Fonts are limited to three system font stacks (`FONT_FAMILIES`), so no font files are bundled or fetched.

Project file (`.paperworks.json`): `{ "format": "paperworks", "formatVersion": 1, "publication": {...} }`.

## Domain logic

- **Operations (`ops.ts`).** Every operation returns a new publication and never mutates its input. Frame positions are clamped to the page with `clampRectToPage`. Moving, resizing, aligning, duplicating and changing the page size all go through this clamp, so frames stay on their page.
- **Snapping (`geometry.computeSnap`).** For a moving rectangle, it compares the left, centre and right x-lines (and top, middle and bottom y-lines) with page lines and with other frames. It keeps the closest candidate per axis within the threshold, which the editor sets to 6 screen pixels converted to millimetres. It returns the offset and the guide segments to draw.
- **Z-order (`reorderFrames`).** `front` and `back` keep the selection's relative order. `forward` and `backward` swap each selected frame only with an unselected neighbour, so a group never passes through itself.
- **Alignment (`alignFrames`, `alignRects`).** A selection aligns to its bounding box. A single frame aligns to the page.
- **History (`history.ts`).** A reducer with `past`, `present`, `future` and a bounded stack of 200 entries. A commit that carries the same `key` as the previous commit replaces the present state instead of pushing a new undo step. This merges typing and nudging into one step. `replace` clears history and is used when a document is opened.
- **Drag previews (`Editor.tsx`).** During a drag, the editor keeps a draft publication in component state and renders it. On release it commits the draft once, and only if the frames actually changed.

## Storage (`src/storage/db.ts`)

- Database name `paperworks`. Store `publications` keyed by `id`.
- **Schema versions:**
  - v1: `publications` object store.
  - v2: adds the `byUpdated` index (on `updatedAt`) used for the library list. Existing rows are kept.
- `migrate(db, oldVersion, tx)` runs the steps for every version the browser is upgrading from. The integration test creates a real v1 database, writes a row, and checks that opening it at v2 keeps the row and adds the index.
- Every write is validated with `validatePublication` first, so invalid data is refused before it reaches IndexedDB. Reads are validated too.
- `resetToSamples` clears the store and writes the samples in one transaction. `seedIfEmpty` runs on first start.
- Autosave: each commit schedules a write 500 ms later, and a newer commit cancels the pending one. Navigation (open, new, delete, import, reset) flushes or cancels pending writes first so an older document cannot be written back after a reset.

## Validation (`src/model/validate.ts`)

- Returns `{ ok: true, value }` or `{ ok: false, errors[] }`. It never throws.
- Each error includes a path such as `pages[1].frames[0].w`. Errors are capped at 20.
- Checks include: ids and titles; page sides between 40 and 1000 mm; 1 to 200 pages; at most 500 frames per page; finite geometry with minimum frame size 2 mm; every frame inside its page; allowed font keys; `#rrggbb` colours; text length up to 20,000 characters; alt text up to 300 characters.
- Image sources must be embedded PNG, JPEG, GIF or WebP data URLs, or SVG data URLs that contain no `<script`, `<foreignObject`, `javascript:` or inline event handlers.
- Files are limited to 25 MB. The file envelope must have `format: "paperworks"` and `formatVersion: 1`.

## Rendering and export

- `frameCss` (`src/render/frameStyle.ts`) returns the same style values for every frame. The editor converts them to pixels with `screenUnits(ppm)`, and the export converts them to mm and pt. Preview and export therefore share one source of truth.
- `buildPrintHtml` (`src/export/printHtml.ts`) produces one `<section class="page">` per page with `@page { size: W H; margin: 0 }`, and `break-after: page` between pages. All text is HTML-escaped and attribute values are escaped too. Images are embedded. The output has no external references.
- The print preview loads the same HTML into an iframe at true size. The **Print** button calls `print()` on that frame.

## Testing

- `tests/unit`: geometry, operations, history and validation, all as pure functions.
- `tests/integration`: IndexedDB persistence and migration with `fake-indexeddb`; exported HTML parsed with jsdom (frame positions in mm, escaping, page count, determinism); example files on disk compared with the generated samples.
- `tests/e2e`: Playwright on Chromium. It runs the booklet workflow (add and edit text, add an image, undo and redo, reload, reopen, print preview with placement checks, HTML download), a JSON export and import round trip, invalid import messages, and poster layering and alignment. Screenshots are written to `docs/screenshots/`.

## Future milestones (not implemented)

Linked text frames and pagination would need a text measurement engine and a frame-to-frame flow graph. Constraints would need a rule evaluator over frame geometry. Master pages and styles would need a style inheritance model with overrides. The current frame model (absolute positions, z-ordered arrays, validated JSON) is designed so these can be added as new fields and a new schema version. The schema version would then be bumped with a migration step.
