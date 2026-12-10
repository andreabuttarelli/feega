import { describe, expect, it } from 'vitest';
import { callSiteText } from './call-site-text';

const CARD = `function Card({ className, ...props }) {
  return <div data-slot="card" className={className} {...props} />;
}

function CardTitle({ className, ...props }) {
  return <div data-slot="card-title" className={cn('font-semibold', className)} {...props} />;
}

function Label({ children }) {
  return <span>{children}</span>;
}

function Badge() {
  return <b>New</b>;
}
`;

const PAGE = `export function Dashboard() {
  return (
    <Card>
      <CardTitle>Total Revenue</CardTitle>
      <Label>Sales</Label>
    </Card>
  );
}
`;

const CARD_FILE = 'src/components/ui/card.tsx';
const PAGE_FILE = 'src/pages/dashboard.tsx';

const filesOf = (page: string): Record<string, string> => ({ [CARD_FILE]: CARD, [PAGE_FILE]: page });
const readOf = (page: string) => async (path: string) => filesOf(page)[path] ?? null;
const users = async () => [PAGE_FILE];

const TITLE = { file: CARD_FILE, line: 6, col: 10 };

describe('callSiteText', () => {
  it('writes the text where the component is used when the element spreads its props', async () => {
    const out = await callSiteText(readOf(PAGE), users, TITLE, 'Net Revenue', 'Total Revenue');

    expect(out).toEqual({ ok: true, changes: [{ path: PAGE_FILE, before: PAGE, after: PAGE.replace('Total Revenue', 'Net Revenue') }] });
  });

  it('writes the text where the component is used when the element renders {children}', async () => {
    const out = await callSiteText(readOf(PAGE), users, { file: CARD_FILE, line: 10, col: 10 }, 'Revenue', 'Sales');

    expect(out).toEqual({ ok: true, changes: [{ path: PAGE_FILE, before: PAGE, after: PAGE.replace('Sales', 'Revenue') }] });
  });

  it('leaves an element that holds its own text alone', async () => {
    const out = await callSiteText(readOf(PAGE), users, { file: CARD_FILE, line: 14, col: 10 }, 'Old', 'New');

    expect(out).toBeNull();
  });

  it('refuses when the same text is written in more than one place', async () => {
    const twice = PAGE.replace('<Label>Sales</Label>', '<CardTitle>Total Revenue</CardTitle>');
    const out = await callSiteText(readOf(twice), users, TITLE, 'x', 'Total Revenue');

    expect(out).toMatchObject({ ok: false });
  });

  it('refuses when no page writes that text', async () => {
    const out = await callSiteText(readOf(PAGE), users, TITLE, 'x', 'Something else');

    expect(out).toMatchObject({ ok: false });
  });
});
