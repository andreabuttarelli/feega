export type FrameSize = { w: number; h: number };

export type FramePreset = FrameSize & { id: string; label: string };

export const FRAME_PRESETS: FramePreset[] = [
  { id: 'link', label: 'Link preview', w: 1200, h: 630 },
  { id: 'post', label: 'Post', w: 1080, h: 1350 },
  { id: 'story', label: 'Story', w: 1080, h: 1920 }
];

export const DEFAULT_FRAME: FrameSize = { w: 1080, h: 1350 };

export const MAX_FRAME_EDGE = 8000;

const SIZE = /width:\s*(\d+),\s*height:\s*(\d+)/;

const edgeOf = (text: string): number | null => {
  const edge = Math.round(Number(text.trim()));

  return text.trim() !== '' && edge >= 1 && edge <= MAX_FRAME_EDGE ? edge : null;
};

export const customSize = (w: string, h: string): FrameSize | null => {
  const width = edgeOf(w);
  const height = edgeOf(h);

  return width === null || height === null ? null : { w: width, h: height };
};

export const withFrameSize = (code: string, { w, h }: FrameSize): string => code.replace(SIZE, `width: ${w}, height: ${h}`);

export const sizeOfFrameSource = (code: string): FrameSize | null => {
  const found = SIZE.exec(code);

  return found ? { w: Number(found[1]), h: Number(found[2]) } : null;
};

const HEADING = /<h1\b[^>]*>([\s\S]*?)<\/h1>/;
const TAG = /<[^>]*>|\{[^}]*\}/g;
const MAX_HEADING = 48;

export const headingOfFrameSource = (code: string): string | null => {
  const found = HEADING.exec(code);
  const text = (found?.[1] ?? '').replace(TAG, ' ').replace(/\s+/g, ' ').trim();

  return text ? text.slice(0, MAX_HEADING) : null;
};

export const frameSource = ({ w, h }: FrameSize): string => `export default function Poster() {
  return (
    <div
      style={{
        width: ${w},
        height: ${h},
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        gap: 24,
        padding: 96,
        background: 'var(--background, #ffffff)',
        color: 'var(--foreground, #111111)',
        fontFamily: 'var(--font-sans, inherit)'
      }}
    >
      <h1 style={{ margin: 0, fontSize: 120, lineHeight: 1, letterSpacing: '-0.04em' }}>Headline</h1>
      <p style={{ margin: 0, fontSize: 40, opacity: 0.7 }}>One line of supporting text</p>
    </div>
  );
}
`;
