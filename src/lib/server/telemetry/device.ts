export type Device = { browser: string; browser_major: number | null; form_factor: string };

const MOBILE_HINT = '?1';

const BROWSERS: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\/(\d+)/, 'edge'],
  [/(?:Firefox|FxiOS)\/(\d+)/, 'firefox'],
  [/(?:Chrome|CriOS)\/(\d+)/, 'chrome'],
  [/Version\/(\d+)[\d.]*.*Safari\//, 'safari']
];

const TABLET = /iPad|Tablet|Android(?!.*Mobile)/;
const PHONE = /Mobi|iPhone|Android/;

function browserOf(agent: string): Pick<Device, 'browser' | 'browser_major'> {
  for (const [pattern, browser] of BROWSERS) {
    const match = agent.match(pattern);
    if (match) {
      return { browser, browser_major: Number(match[1]) };
    }
  }

  return { browser: 'other', browser_major: null };
}

function formFactorOf(agent: string, mobileHint: string | null): string {
  if (TABLET.test(agent)) {
    return 'tablet';
  }
  if (mobileHint === MOBILE_HINT || PHONE.test(agent)) {
    return 'mobile';
  }

  return 'desktop';
}

export function deviceOf(headers: Headers): Device {
  const agent = headers.get('user-agent') ?? '';

  return { ...browserOf(agent), form_factor: formFactorOf(agent, headers.get('sec-ch-ua-mobile')) };
}
