# PaperWorks

PaperWorks is an offline, browser-based page layout studio for small print publications such as booklets and posters. You work on multi-page documents made of free-positioned text, image and shape frames, then print the result or save it as PDF from the browser.

It runs entirely in the browser. There is no server-side logic, no login, no remote fonts or assets, and no GPU or WebGL. Documents are stored in IndexedDB on your machine.

## Features (implemented)

- **Multi-page editor.** Add, select and remove pages. Thumbnails in the left panel show every page.
- **Free-positioned frames.** Text, image (PNG, JPEG, GIF, WebP), rectangle and ellipse frames. Move with the mouse or arrow keys (Shift for 10 mm), resize from the corner handle, and set X/Y/W/H numerically.
- **Multi-select.** Shift-click to add frames to a selection. Duplicate and delete work on the whole selection.
- **Alignment guides and snapping.** While dragging, a frame snaps to page edges and centre and to the edges and centre of other frames. Pink guide lines show each snap.
- **Align tools.** Left, horizontal centre, right, top, vertical middle and bottom, for a selection (to its bounds) or for one frame (to the page).
- **Layer ordering.** Bring to front, forward, backward and send to back, plus a layer list (top first) that selects frames.
- **Basic typography.** Serif, sans and mono families (system fonts only), size in points, bold, italic, alignment, line height and colour.
- **Page size controls.** A4, A5, US Letter, A3 poster, square 210 mm, or custom width and height (40 to 1000 mm). Frames that no longer fit are pulled inside the page.
- **Undo and redo.** Covers every edit, including moves, property changes and z-order. Consecutive keystrokes in one field merge into one step.
- **Zoom.** 25% to 300%, plus Fit to window. Fit is applied automatically when a document opens.
- **Save, open and autosave.** Edits are saved to IndexedDB about half a second after you stop. Save forces a write. The library lists saved publications, and the most recently edited one opens on start.
- **Project files.** Export a `.paperworks.json` file and import it again. Import validates the file and reports each problem with its location (for example `pages[1].frames[0]: frame extends beyond its page`).
- **Printable output.** Export a standalone print HTML file with one sheet per page at the page size, or open the print preview and print or save as PDF from there. The exported file contains no scripts and no external references. An end-to-end test renders the exported HTML with Chromium's `page.pdf()` and checks that the PDF has four pages at A5 size.
- **Two original sample publications.** "Harbor Notes" (a four-page A5 booklet) and "Night Market Poster" (an A3 poster), both built in code. "Reset to samples" restores them.

## Limitations and reserved future work

PaperWorks is an MVP. The following are deliberately not implemented. See `ARCHITECTURE.md` and the FEATURES_AND_LIMITS section below.

- Linked text flow, text measurement and pagination. Text in a frame does not flow into another frame. Overflowing text is clipped.
- Constraints, text wrapping and anchored objects.
- Master pages and paragraph or character style libraries.
- Undo history is per session and is not saved with the document.
- The print output relies on the browser's print engine. Page-break behaviour is that of the browser, not a PaperWorks layout engine.
- Images must be raster (PNG, JPEG, GIF, WebP) and at most 3 MB. SVG can be used only in the bundled samples.
- No keyboard-only frame placement beyond arrow-key nudging, and no touch-optimised editing.

## FEATURES_AND_LIMITS

| Area | Status in this MVP | Reserved for later milestones |
| --- | --- | --- |
| Free frames (text, image, shape) | Implemented | Anchored and inline objects |
| Text typography | Basic: font family, size, weight, italic, align, line height, colour | Paragraph and character styles, kerning |
| Text flow and pagination | Not implemented (clipped overflow) | Linked frames, measured lines, automatic pagination |
| Constraints and layout rules | Not implemented | Text wrapping, constrained alignment, conflict checks |
| Master pages and style inheritance | Not implemented | Master pages, nested styles, dependency views |
| Pages, page size, thumbnails | Implemented | Per-page sizes, page numbering |
| Undo and redo | Implemented (session) | Undo across saves |
| Save, open, project file | Implemented (IndexedDB and JSON) | Version history, merge |
| Print output | Print HTML export and print preview | Deterministic PDF engine |

## Requirements

- Node.js 22 or newer and npm 10 or newer. The last full verification ran on Node 25.2.1; Node 22 has not been run yet.
- Chromium for the browser tests (installed once with Playwright, see below).

## Commands

Run everything from the project folder.

```bash
npm ci                          # install exact versions from package-lock.json
npx playwright install chromium # one-time browser download for the e2e tests
npm run dev                     # development server at http://127.0.0.1:5206
npm start                       # production build, then preview at http://127.0.0.1:5206
npm run build                   # type-check and build into dist/
npm test                        # unit + integration tests, then Playwright e2e tests
npm run test:unit               # Vitest only
npm run test:e2e                # Playwright only (builds and serves on port 5206)
npm run samples:write           # regenerate examples/*.paperworks.json from the built-in samples
```

**Reset.** Click **Reset to samples** in the Documents panel. This replaces every stored publication with the two samples. The example files in `examples/` can be imported with **Import project file**.

**Export.** Use **Export project** for a JSON project file, **Export print HTML** for the printable HTML, or **Print preview** and then **Print / Save as PDF**.

The app works offline once loaded. Nothing in the build or runtime requires a network connection.

## Project layout

```
src/model/        domain types, pure operations, geometry, history reducer, validation
src/storage/      versioned IndexedDB schema, migration, CRUD helpers
src/render/       shared frame styling for screen and print
src/export/       print/export HTML builder
src/samples/      the two original sample publications
src/components/   editor canvas, inspector, sidebar, print preview
tests/unit/       Vitest unit tests
tests/integration/ Vitest tests against IndexedDB, export bytes and example files
tests/e2e/        Playwright browser workflow tests (screenshots in docs/screenshots/)
examples/         example project files
scripts/          sample-file generator
```

## Licence

MIT. See `LICENSE`.
