// Two original, synthetic sample publications. Everything here (text, colours and
// the inline SVG illustrations) is authored for this project. Ids and timestamps are
// fixed so the example files and the "Reset to samples" action produce identical output.
import { DEFAULT_TEXT_STYLE } from '../model/ops';
import type { Frame, Page, Publication, TextFrame, TextStyle, ShapeFrame, ImageFrame } from '../model/types';

export const SAMPLE_TIMESTAMP = '2026-01-01T00:00:00.000Z';

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const harborSvg = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220">
<rect width="320" height="220" fill="#f6c58b"/>
<circle cx="236" cy="82" r="34" fill="#fbe7b5"/>
<path d="M0 130 Q80 100 160 130 T320 130 V220 H0Z" fill="#2d6a7a"/>
<path d="M0 160 Q80 140 160 160 T320 160 V220 H0Z" fill="#1f4e5f"/>
<path d="M120 112 L210 112 L196 128 L132 128Z" fill="#7a3e2b"/>
<path d="M160 112 V58 L196 106Z" fill="#fff6e6"/>
<path d="M150 112 V76 L124 106Z" fill="#f3d9b1"/>
</svg>`);

const boatSvg = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160">
<rect width="240" height="160" fill="#d7e6e0"/>
<path d="M0 110 H240 V160 H0Z" fill="#8fb8c4"/>
<path d="M40 96 H200 L182 122 H58Z" fill="#c4572f"/>
<path d="M118 96 V26 L178 90Z" fill="#fdf8ef"/>
<path d="M110 96 V42 L66 90Z" fill="#f2c14e"/>
</svg>`);

const stallSvg = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 180">
<rect width="300" height="180" fill="#1b2b4a"/>
<circle cx="150" cy="40" r="14" fill="#ffd166"/>
<path d="M60 120 H240 V150 H60Z" fill="#fca311"/>
<path d="M40 110 Q60 80 80 110 Q100 80 120 110 Q140 80 160 110 Q180 80 200 110 Q220 80 240 110 Q260 80 280 110Z" fill="#e63946"/>
<rect x="72" y="60" width="18" height="60" fill="#ffd166"/>
<rect x="210" y="60" width="18" height="60" fill="#ffd166"/>
</svg>`);

const frameBase = (id: string, name: string, x: number, y: number, w: number, h: number) => ({ id, name, x, y, w, h });

function text(id: string, name: string, x: number, y: number, w: number, h: number, content: string, style: Partial<TextStyle> = {}): TextFrame {
  return { ...frameBase(id, name, x, y, w, h), kind: 'text', content, style: { ...DEFAULT_TEXT_STYLE, ...style } };
}

function image(id: string, name: string, x: number, y: number, w: number, h: number, src: string, alt: string, fit: ImageFrame['fit'] = 'cover'): ImageFrame {
  return { ...frameBase(id, name, x, y, w, h), kind: 'image', src, alt, fit };
}

function shape(id: string, name: string, kind: ShapeFrame['shape'], x: number, y: number, w: number, h: number, fill: string, stroke = '#1d1d1b', strokeWidth = 0): ShapeFrame {
  return { ...frameBase(id, name, x, y, w, h), kind: 'shape', shape: kind, fill, stroke, strokeWidth };
}

function page(id: string, frames: Frame[]): Page {
  return { id, frames };
}

export function buildHarborBooklet(): Publication {
  return {
    id: 'sample-harbor-notes',
    title: 'Harbor Notes',
    pageSize: { width: 148, height: 210 },
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
    pages: [
      page('harbor-p1', [
        shape('harbor-cover-bg', 'Cover background', 'rect', 0, 0, 148, 210, '#1f4e5f'),
        image('harbor-cover-art', 'Cover illustration', 10, 34, 128, 92, harborSvg, 'Harbor at dusk with two sailboats'),
        text('harbor-cover-title', 'Cover title', 10, 138, 128, 22, 'Harbor Notes', { font: 'serif', sizePt: 30, bold: true, align: 'center', color: '#f6ecd9', lineHeight: 1.1 }),
        text('harbor-cover-sub', 'Cover subtitle', 10, 164, 128, 12, 'A four-page field booklet', { font: 'sans', sizePt: 12, align: 'center', color: '#f6ecd9' }),
      ]),
      page('harbor-p2', [
        text('harbor-h2', 'Heading', 12, 12, 124, 14, 'Tides and Tables', { font: 'serif', sizePt: 22, bold: true, color: '#1f4e5f' }),
        text(
          'harbor-body',
          'Body text',
          12,
          30,
          124,
          120,
          'Slack water is the quiet window between tides, when the current barely moves.\n\nKeep a simple notebook: the time of high water, the wind direction, and how far the boats drifted on their moorings.\n\nRead the tables before you leave the slip, not after. A few minutes of planning keeps the afternoon calm.',
          { font: 'serif', sizePt: 10.5, lineHeight: 1.45 },
        ),
        shape('harbor-marker', 'Tide marker', 'ellipse', 104, 160, 32, 32, '#f2c14e', '#1d1d1b', 0.4),
        text('harbor-marker-label', 'Marker label', 12, 168, 86, 14, 'Slack water: 14:20', { font: 'sans', sizePt: 10, bold: true, color: '#1d1d1b' }),
      ]),
      page('harbor-p3', [
        image('harbor-boat', 'Boat photo', 12, 12, 124, 84, boatSvg, 'Small sailboat on a calm bay'),
        text('harbor-caption', 'Caption', 12, 98, 124, 10, 'Figure 1. A calm morning on the bay.', { font: 'sans', sizePt: 8.5, italic: true, color: '#4a4a46' }),
        shape('harbor-callout', 'Callout box', 'rect', 12, 114, 124, 46, '#f0e6d2', '#c4572f', 0.6),
        text(
          'harbor-callout-text',
          'Callout text',
          18,
          120,
          112,
          34,
          'Check the slack water before you cast off. If the wind is against the tide, wait for the next window.',
          { font: 'sans', sizePt: 11, color: '#1d1d1b', lineHeight: 1.4 },
        ),
      ]),
      page('harbor-p4', [
        shape('harbor-back-bg', 'Back background', 'rect', 0, 0, 148, 210, '#f0e6d2'),
        shape('harbor-back-dot', 'Decorative circle', 'ellipse', 56, 26, 36, 36, '#c4572f'),
        text('harbor-back-title', 'Back title', 12, 80, 124, 16, 'Next Issue', { font: 'serif', sizePt: 20, bold: true, align: 'center', color: '#1f4e5f' }),
        text(
          'harbor-back-body',
          'Back body',
          16,
          102,
          116,
          60,
          'Mooring knots\nFog signals\nReading a chart at low light',
          { font: 'sans', sizePt: 11, align: 'center', lineHeight: 1.6, color: '#1d1d1b' },
        ),
      ]),
    ],
  };
}

export function buildNightMarketPoster(): Publication {
  return {
    id: 'sample-night-market',
    title: 'Night Market Poster',
    pageSize: { width: 297, height: 420 },
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
    pages: [
      page('market-p1', [
        shape('market-bg', 'Background', 'rect', 0, 0, 297, 420, '#14213d'),
        shape('market-moon', 'Moon', 'ellipse', 186, 96, 84, 84, '#e5e5e5'),
        text('market-title', 'Headline', 18, 26, 261, 62, 'NIGHT MARKET', { font: 'sans', sizePt: 60, bold: true, align: 'left', color: '#fca311', lineHeight: 1 }),
        text('market-tag', 'Tagline', 18, 92, 180, 20, 'Lanterns, noodles and paper goods', { font: 'serif', sizePt: 18, italic: true, color: '#e5e5e5' }),
        image('market-stalls', 'Stall illustration', 18, 196, 261, 156, stallSvg, 'Row of market stalls under string lights', 'contain'),
        shape('market-band', 'Info band', 'rect', 0, 372, 297, 48, '#fca311'),
        text('market-info', 'Opening hours', 18, 380, 261, 32, 'Open 6 pm to midnight  |  Riverside Square', { font: 'sans', sizePt: 17, bold: true, align: 'center', color: '#14213d' }),
      ]),
    ],
  };
}

export function buildSamples(): Publication[] {
  return [buildHarborBooklet(), buildNightMarketPoster()];
}
