type Amount = { value: number; unit: string };

const PART = /\s*(?:(\d*\.?\d+)(px|rem|em|%)?(?![\w.%])|([-+*/()]))/y;
const DEFAULT_UNIT = 'px';
const PLACES = 4;

type Part = Amount | string;

function partsOf(text: string): Part[] | null {
  const source = text.trim();
  const parts: Part[] = [];
  PART.lastIndex = 0;

  while (PART.lastIndex < source.length) {
    const match = PART.exec(source);
    if (!match) {
      return null;
    }
    parts.push(match[3] ?? { value: Number(match[1]), unit: match[2] ?? '' });
  }

  return parts;
}

const sharedUnit = (a: Amount, b: Amount): string | null => (a.unit === b.unit || !b.unit ? a.unit : a.unit ? null : b.unit);

function summed(a: Amount, b: Amount, sign: number): Amount | null {
  const unit = sharedUnit(a, b);

  return unit === null ? null : { value: a.value + sign * b.value, unit };
}

const OPERATIONS: Record<string, (a: Amount, b: Amount) => Amount | null> = {
  '+': (a, b) => summed(a, b, 1),
  '-': (a, b) => summed(a, b, -1),
  '*': (a, b) => (a.unit && b.unit ? null : { value: a.value * b.value, unit: a.unit || b.unit }),
  '/': (a, b) => (b.unit || b.value === 0 ? null : { value: a.value / b.value, unit: a.unit })
};

const SUMS = ['+', '-'];
const PRODUCTS = ['*', '/'];

function amountOf(parts: Part[]): Amount | null {
  let at = 0;

  function single(): Amount | null {
    const part = parts[at++];
    if (typeof part === 'object') {
      return part;
    }
    if (part === '-') {
      const amount = single();

      return amount && { ...amount, value: -amount.value };
    }
    if (part !== '(') {
      return null;
    }
    const inner = sum();

    return parts[at++] === ')' ? inner : null;
  }

  const chain = (operators: string[], next: () => Amount | null) => (): Amount | null => {
    let total = next();
    while (total && operators.includes(parts[at] as string)) {
      const operate = OPERATIONS[parts[at++] as string];
      const right = next();
      total = right && operate(total, right);
    }

    return total;
  };

  const product = chain(PRODUCTS, single);
  const sum = chain(SUMS, product);
  const total = sum();

  return at === parts.length ? total : null;
}

export function lengthOf(text: string): string | null {
  const parts = partsOf(text);
  const amount = parts?.length ? amountOf(parts) : null;

  return amount && `${Number(amount.value.toFixed(PLACES))}${amount.unit || DEFAULT_UNIT}`;
}
