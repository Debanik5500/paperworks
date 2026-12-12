// Domain model for a PaperWorks publication. All geometry is in millimetres,
// measured from the top-left corner of a page. Frames are stored in z-order:
// index 0 is the bottom-most frame on the page.

export const FONT_FAMILIES = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'Helvetica, Arial, sans-serif',
  mono: '"Courier New", Courier, monospace',
} as const;
export type FontKey = keyof typeof FONT_FAMILIES;

export type Align = 'left' | 'center' | 'right' | 'justify';

export interface TextStyle {
  font: FontKey;
  /** Size in typographic points. */
  sizePt: number;
  bold: boolean;
  italic: boolean;
  align: Align;
  lineHeight: number;
  color: string;
}

interface FrameBase {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextFrame extends FrameBase {
  kind: 'text';
  content: string;
  style: TextStyle;
}

export interface ImageFrame extends FrameBase {
  kind: 'image';
  /** Raster or sanitised SVG data URL, embedded so the file is self-contained. */
  src: string;
  alt: string;
  fit: 'cover' | 'contain';
}

export interface ShapeFrame extends FrameBase {
  kind: 'shape';
  shape: 'rect' | 'ellipse';
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export type Frame = TextFrame | ImageFrame | ShapeFrame;
export type FrameKind = Frame['kind'];

export interface Page {
  id: string;
  frames: Frame[];
}

export interface PageSize {
  width: number;
  height: number;
}

export interface Publication {
  id: string;
  title: string;
  pageSize: PageSize;
  pages: Page[];
  createdAt: string;
  updatedAt: string;
}

/** Envelope used for the JSON project file. */
export interface ProjectFile {
  format: 'paperworks';
  formatVersion: 1;
  publication: Publication;
}
