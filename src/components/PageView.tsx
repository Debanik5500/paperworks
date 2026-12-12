import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { frameCss } from '../render/frameStyle';
import { screenUnits } from '../render/units';
import type { Frame, Page, PageSize } from '../model/types';
import type { Guide } from '../model/geometry';

interface PageViewProps {
  page: Page;
  size: PageSize;
  ppm: number;
  selection?: string[];
  guides?: Guide[];
  /** Interactive pages handle pointer events; thumbnails pass nothing and render read-only. */
  onPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onDoubleClick?: (e: ReactMouseEvent<HTMLDivElement>) => void;
  testId?: string;
  children?: ReactNode;
}

export function FrameView({ frame, ppm, selected }: { frame: Frame; ppm: number; selected: boolean }) {
  const style = frameCss(frame, screenUnits(ppm));
  const className = `frame frame-${frame.kind}${selected ? ' selected' : ''}`;
  const common = { 'data-frame-id': frame.id, 'data-kind': frame.kind, 'data-testid': 'frame', className, style } as const;
  if (frame.kind === 'text') return <div {...common}>{frame.content}</div>;
  if (frame.kind === 'image') {
    return (
      <div {...common}>
        <img src={frame.src} alt={frame.alt} draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: frame.fit }} />
      </div>
    );
  }
  return <div {...common} />;
}

export function PageView({ page, size, ppm, selection = [], guides = [], testId, children, ...handlers }: PageViewProps) {
  const interactive = Boolean(handlers.onPointerDown);
  return (
    <div
      className={`page-surface${interactive ? ' interactive' : ''}`}
      data-testid={testId}
      style={{ width: size.width * ppm, height: size.height * ppm }}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onDoubleClick={handlers.onDoubleClick}
    >
      {page.frames.map((f) => (
        <FrameView key={f.id} frame={f} ppm={ppm} selected={selection.includes(f.id)} />
      ))}
      {guides.map((g, i) => (
        <div
          key={i}
          className={`guide guide-${g.axis}`}
          data-testid="guide"
          style={
            g.axis === 'x'
              ? { left: g.pos * ppm, top: g.from * ppm, height: (g.to - g.from) * ppm }
              : { top: g.pos * ppm, left: g.from * ppm, width: (g.to - g.from) * ppm }
          }
        />
      ))}
      {children}
    </div>
  );
}
