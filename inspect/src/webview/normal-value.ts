const NORMAL_ROWS = ['line-height', 'letter-spacing'];
const NORMAL = 'normal';

export const isNormal = (name: string, styles: Record<string, string>): boolean => NORMAL_ROWS.includes(name) && (styles[name] ?? NORMAL) === NORMAL;
