// Right-hand panel: publication and page settings, properties of the selected frame(s),
// arrange tools (align, z-order) and the layer list.
import type { ChangeEvent, ReactNode, RefObject } from 'react';
import { alignFrames, findFrame, mapFrame, reorderFrames, setPageSize, setTextStyle } from '../model/ops';
import { MIN_FRAME_MM, MAX_PAGE_MM, MIN_PAGE_MM, PAGE_SIZE_PRESETS, clampRectToPage, type AlignMode } from '../model/geometry';
import { FONT_FAMILIES, type Align, type Frame, type FontKey, type Publication } from '../model/types';

export type ApplyFn = (fn: (p: Publication) => Publication, key?: string) => void;

interface InspectorProps {
  pub: Publication;
  pageIndex: number;
  selection: string[];
  apply: ApplyFn;
  onSelect: (ids: string[]) => void;
  onDeleteSelection: () => void;
  onDuplicateSelection: () => void;
  onReplaceImage: (frameId: string, file: File) => void;
  textAreaRef: RefObject<HTMLTextAreaElement>;
}

const round = (n: number) => Number(n.toFixed(2));

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function NumberField({ label, value, min, max, step = 0.5, onValue, testId }: { label: string; value: number; min: number; max?: number; step?: number; onValue: (v: number) => void; testId?: string }) {
  return (
    <Field label={label}>
      <input
        type="number"
        data-testid={testId}
        value={round(value)}
        min={min}
        max={max}
        step={step}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const v = e.target.valueAsNumber;
          if (Number.isFinite(v)) onValue(v);
        }}
      />
    </Field>
  );
}

const ALIGN_BUTTONS: Array<{ mode: AlignMode; label: string }> = [
  { mode: 'left', label: 'Left' },
  { mode: 'hcenter', label: 'H centre' },
  { mode: 'right', label: 'Right' },
  { mode: 'top', label: 'Top' },
  { mode: 'vcenter', label: 'V middle' },
  { mode: 'bottom', label: 'Bottom' },
];

export function Inspector(props: InspectorProps) {
  const { pub, pageIndex, selection, apply, onSelect, onDeleteSelection, onDuplicateSelection, onReplaceImage, textAreaRef } = props;
  const page = pub.pages[pageIndex];
  const selected = selection.map((id) => findFrame(pub, pageIndex, id)).filter((f): f is Frame => Boolean(f));
  const single = selected.length === 1 ? selected[0] : null;
  const presetKey = PAGE_SIZE_PRESETS.find((p) => p.width === pub.pageSize.width && p.height === pub.pageSize.height)?.key ?? 'custom';

  const patch = (id: string, fn: (f: Frame) => Frame, key: string) => apply((p) => mapFrame(p, pageIndex, id, fn), key);

  function setGeometry(frame: Frame, field: 'x' | 'y' | 'w' | 'h', v: number) {
    const next = { x: frame.x, y: frame.y, w: frame.w, h: frame.h, [field]: v };
    const minimum = field === 'w' || field === 'h' ? MIN_FRAME_MM : 0;
    next[field] = Math.max(minimum, v);
    const r = clampRectToPage(next, pub.pageSize);
    patch(frame.id, (f) => ({ ...f, ...r }), `geom:${frame.id}:${field}`);
  }

  function setPageDims(width: number, height: number) {
    if (width < MIN_PAGE_MM || height < MIN_PAGE_MM || width > MAX_PAGE_MM || height > MAX_PAGE_MM) return;
    apply((p) => setPageSize(p, { width, height }), 'page-size');
  }

  return (
    <div className="inspector" data-testid="inspector">
      <section>
        <h2>Publication</h2>
        <Field label="Title">
          <input
            type="text"
            data-testid="title-input"
            value={pub.title}
            maxLength={200}
            onChange={(e) => apply((p) => ({ ...p, title: e.target.value }), 'title')}
          />
        </Field>
        <Field label="Page size">
          <select
            data-testid="page-size-select"
            value={presetKey}
            onChange={(e) => {
              const preset = PAGE_SIZE_PRESETS.find((p) => p.key === e.target.value);
              if (preset) apply((p) => setPageSize(p, preset), 'page-size');
            }}
          >
            {PAGE_SIZE_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            {presetKey === 'custom' && <option value="custom">Custom</option>}
          </select>
        </Field>
        <div className="row">
          <NumberField label="Width mm" testId="page-width" value={pub.pageSize.width} min={MIN_PAGE_MM} max={MAX_PAGE_MM} step={1} onValue={(v) => setPageDims(v, pub.pageSize.height)} />
          <NumberField label="Height mm" testId="page-height" value={pub.pageSize.height} min={MIN_PAGE_MM} max={MAX_PAGE_MM} step={1} onValue={(v) => setPageDims(pub.pageSize.width, v)} />
        </div>
        <p className="hint">Page {pageIndex + 1} of {pub.pages.length}. Frames that no longer fit are moved inside the page.</p>
      </section>

      {selected.length === 0 && <p className="hint" data-testid="no-selection">Nothing selected. Click a frame on the page, or add one from the toolbar.</p>}

      {selected.length > 0 && (
        <section>
          <h2>{single ? `${single.kind[0].toUpperCase()}${single.kind.slice(1)} frame` : `${selected.length} frames selected`}</h2>
          <div className="row buttons">
            <button type="button" data-testid="duplicate" onClick={onDuplicateSelection}>Duplicate</button>
            <button type="button" data-testid="delete" className="danger" onClick={onDeleteSelection}>Delete</button>
          </div>
          <p className="hint">Align {selected.length > 1 ? 'selection' : 'to page'}</p>
          <div className="grid-buttons">
            {ALIGN_BUTTONS.map((b) => (
              <button key={b.mode} type="button" data-testid={`align-${b.mode}`} onClick={() => apply((p) => alignFrames(p, pageIndex, selection, b.mode))}>
                {b.label}
              </button>
            ))}
          </div>
          <p className="hint">Layer order</p>
          <div className="grid-buttons four">
            {(['front', 'forward', 'backward', 'back'] as const).map((op) => (
              <button key={op} type="button" data-testid={`z-${op}`} onClick={() => apply((p) => reorderFrames(p, pageIndex, selection, op))}>
                {op === 'front' ? 'To front' : op === 'back' ? 'To back' : op === 'forward' ? 'Forward' : 'Backward'}
              </button>
            ))}
          </div>
        </section>
      )}

      {single && (
        <section data-testid="frame-properties">
          <Field label="Name">
            <input type="text" data-testid="frame-name" maxLength={200} value={single.name} onChange={(e) => patch(single.id, (f) => ({ ...f, name: e.target.value }), `name:${single.id}`)} />
          </Field>
          <div className="row">
            <NumberField label="X mm" testId="frame-x" value={single.x} min={0} onValue={(v) => setGeometry(single, 'x', v)} />
            <NumberField label="Y mm" testId="frame-y" value={single.y} min={0} onValue={(v) => setGeometry(single, 'y', v)} />
          </div>
          <div className="row">
            <NumberField label="W mm" testId="frame-w" value={single.w} min={MIN_FRAME_MM} onValue={(v) => setGeometry(single, 'w', v)} />
            <NumberField label="H mm" testId="frame-h" value={single.h} min={MIN_FRAME_MM} onValue={(v) => setGeometry(single, 'h', v)} />
          </div>

          {single.kind === 'text' && (
            <>
              <Field label="Text (double-click a text frame to jump here)">
                <textarea
                  ref={textAreaRef}
                  data-testid="text-content"
                  rows={6}
                  maxLength={20000}
                  value={single.content}
                  onChange={(e) => patch(single.id, (f) => (f.kind === 'text' ? { ...f, content: e.target.value } : f), `content:${single.id}`)}
                />
              </Field>
              <div className="row">
                <Field label="Font">
                  <select data-testid="text-font" value={single.style.font} onChange={(e) => patch(single.id, (f) => (f.kind === 'text' ? setTextStyle(f, { font: e.target.value as FontKey }) : f), `font:${single.id}`)}>
                    {(Object.keys(FONT_FAMILIES) as FontKey[]).map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </Field>
                <NumberField label="Size pt" testId="text-size" value={single.style.sizePt} min={4} step={0.5} onValue={(v) => patch(single.id, (f) => (f.kind === 'text' && v >= 4 && v <= 200 ? setTextStyle(f, { sizePt: v }) : f), `size:${single.id}`)} />
              </div>
              <div className="row buttons">
                <label className="check">
                  <input type="checkbox" data-testid="text-bold" checked={single.style.bold} onChange={(e) => patch(single.id, (f) => (f.kind === 'text' ? setTextStyle(f, { bold: e.target.checked }) : f), `bold:${single.id}`)} />
                  Bold
                </label>
                <label className="check">
                  <input type="checkbox" data-testid="text-italic" checked={single.style.italic} onChange={(e) => patch(single.id, (f) => (f.kind === 'text' ? setTextStyle(f, { italic: e.target.checked }) : f), `italic:${single.id}`)} />
                  Italic
                </label>
              </div>
              <div className="row">
                <Field label="Align">
                  <select data-testid="text-align" value={single.style.align} onChange={(e) => patch(single.id, (f) => (f.kind === 'text' ? setTextStyle(f, { align: e.target.value as Align }) : f), `align:${single.id}`)}>
                    <option value="left">Left</option>
                    <option value="center">Centre</option>
                    <option value="right">Right</option>
                    <option value="justify">Justify</option>
                  </select>
                </Field>
                <NumberField label="Line height" testId="text-line-height" value={single.style.lineHeight} min={0.8} step={0.05} onValue={(v) => patch(single.id, (f) => (f.kind === 'text' && v >= 0.8 && v <= 3 ? setTextStyle(f, { lineHeight: v }) : f), `lh:${single.id}`)} />
              </div>
              <Field label="Colour">
                <input type="color" data-testid="text-color" value={single.style.color} onChange={(e) => patch(single.id, (f) => (f.kind === 'text' ? setTextStyle(f, { color: e.target.value }) : f), `color:${single.id}`)} />
              </Field>
            </>
          )}

          {single.kind === 'image' && (
            <>
              <Field label="Alt text">
                <input type="text" data-testid="image-alt" maxLength={300} value={single.alt} onChange={(e) => patch(single.id, (f) => (f.kind === 'image' ? { ...f, alt: e.target.value } : f), `alt:${single.id}`)} />
              </Field>
              <Field label="Fit">
                <select data-testid="image-fit" value={single.fit} onChange={(e) => patch(single.id, (f) => (f.kind === 'image' ? { ...f, fit: e.target.value as 'cover' | 'contain' } : f), `fit:${single.id}`)}>
                  <option value="cover">Fill and crop</option>
                  <option value="contain">Fit inside</option>
                </select>
              </Field>
              <Field label="Replace image">
                <input
                  type="file"
                  data-testid="image-replace"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onReplaceImage(single.id, file);
                    e.target.value = '';
                  }}
                />
              </Field>
            </>
          )}

          {single.kind === 'shape' && (
            <>
              <Field label="Shape">
                <select data-testid="shape-kind" value={single.shape} onChange={(e) => patch(single.id, (f) => (f.kind === 'shape' ? { ...f, shape: e.target.value as 'rect' | 'ellipse' } : f), `shape:${single.id}`)}>
                  <option value="rect">Rectangle</option>
                  <option value="ellipse">Ellipse</option>
                </select>
              </Field>
              <div className="row">
                <Field label="Fill">
                  <input type="color" data-testid="shape-fill" value={single.fill} onChange={(e) => patch(single.id, (f) => (f.kind === 'shape' ? { ...f, fill: e.target.value } : f), `fill:${single.id}`)} />
                </Field>
                <Field label="Stroke">
                  <input type="color" data-testid="shape-stroke" value={single.stroke} onChange={(e) => patch(single.id, (f) => (f.kind === 'shape' ? { ...f, stroke: e.target.value } : f), `stroke:${single.id}`)} />
                </Field>
              </div>
              <NumberField label="Stroke width mm" testId="shape-stroke-width" value={single.strokeWidth} min={0} max={10} step={0.1} onValue={(v) => patch(single.id, (f) => (f.kind === 'shape' && v >= 0 && v <= 10 ? { ...f, strokeWidth: v } : f), `sw:${single.id}`)} />
            </>
          )}
        </section>
      )}

      <section>
        <h2>Layers (top first)</h2>
        <ol className="layers" data-testid="layers">
          {page.frames
            .slice()
            .reverse()
            .map((f) => (
              <li key={f.id}>
                <button type="button" className={selection.includes(f.id) ? 'selected' : ''} data-testid="layer-item" data-frame-id={f.id} onClick={(e) => onSelect(e.shiftKey ? [...selection, f.id] : [f.id])}>
                  {f.name} <span className="kind">{f.kind}</span>
                </button>
              </li>
            ))}
          {page.frames.length === 0 && <li className="hint">This page has no frames yet.</li>}
        </ol>
      </section>
    </div>
  );
}

