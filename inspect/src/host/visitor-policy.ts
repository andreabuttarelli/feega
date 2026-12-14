const SELF = "'self'";
const FRAMING = 'frame-ancestors';
const SCRIPT_SOURCES = ['script-src', 'script-src-elem'];
const FALLBACK = 'default-src';

type Directive = { name: string; values: string[] };

const parsed = (policy: string): Directive[] =>
  policy
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .filter(([name]) => name)
    .map(([name, ...values]) => ({ name: name.toLowerCase(), values }));

const withSelf = (directive: Directive): Directive => (directive.values.includes(SELF) ? directive : { ...directive, values: [...directive.values, SELF] });

export function visitorPolicy(policy: string): string {
  const directives = parsed(policy).filter(({ name }) => name !== FRAMING);
  const scriptNames = directives.some(({ name }) => SCRIPT_SOURCES.includes(name)) ? SCRIPT_SOURCES : [FALLBACK];

  return directives
    .map((directive) => (scriptNames.includes(directive.name) ? withSelf(directive) : directive))
    .map(({ name, values }) => [name, ...values].join(' '))
    .join('; ');
}
