export type Origin = { x: number; y: number };

type Segment = { command: string; numbers: number[] };

enum Axis {
  X = 'x',
  Y = 'y',
  None = '.'
}

const MAX_PATH_CHARS = 200_000;
const DIGITS = 100;
const TOKEN = /\s*(?:([MLHVCSQTAZ])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?))[\s,]*/iy;

const AXES: Record<string, string> = { M: 'xy', L: 'xy', T: 'xy', C: 'xyxyxy', S: 'xyxy', Q: 'xyxy', H: 'x', V: 'y', A: '.....xy', Z: '' };

const round = (n: number) => Math.round(n * DIGITS) / DIGITS;

function segmentsOf(text: string): Segment[] | null {
  const segments: Segment[] = [];
  TOKEN.lastIndex = 0;

  while (TOKEN.lastIndex < text.length) {
    const token = TOKEN.exec(text);
    if (!token) {
      return null;
    }

    const [, command, number] = token;
    if (command) {
      segments.push({ command, numbers: [] });
      continue;
    }

    const current = segments.at(-1);
    const value = Number(number);
    if (!current || !Number.isFinite(value)) {
      return null;
    }
    current.numbers.push(value);
  }

  return segments;
}

function isComplete({ command, numbers }: Segment): boolean {
  const arity = AXES[command.toUpperCase()].length;
  if (!arity) {
    return numbers.length === 0;
  }

  return numbers.length > 0 && numbers.length % arity === 0;
}

function shifted({ command, numbers }: Segment, origin: Origin): number[] {
  const axes = AXES[command.toUpperCase()];
  const absolute = command === command.toUpperCase();

  return numbers.map((value, at) => {
    const axis = axes[at % axes.length];
    if (!absolute || axis === Axis.None) {
      return value;
    }

    return value - (axis === Axis.X ? origin.x : origin.y);
  });
}

export function pathData(content: unknown, origin: Origin): string {
  if (typeof content !== 'string' || content.length > MAX_PATH_CHARS) {
    return '';
  }

  const segments = segmentsOf(content);
  if (!segments?.length || segments[0].command.toUpperCase() !== 'M' || !segments.every(isComplete)) {
    return '';
  }

  return segments.map((segment) => `${segment.command}${shifted(segment, origin).map(round).join(',')}`).join('');
}
