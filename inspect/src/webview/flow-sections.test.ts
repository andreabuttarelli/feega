import { describe, expect, it } from 'vitest';
import { Gate } from './flow-gates';
import { LOGIN_GAP, Section, sectionedLayout } from './flow-sections';
import { Size } from './sizes';

const pages = (...routes: string[]) => routes.map((route) => ({ route, dynamic: false }));

const layout = (routes: string[], gates: Record<string, Gate>) => sectionedLayout(pages(...routes), gates, {}, {}, {});

describe('sectionedLayout', () => {
  it('has no sections when nothing sits behind a login', () => {
    const placed = layout(['/', '/pricing'], { '/': Gate.Public, '/pricing': Gate.Public });

    expect(placed.sections).toEqual([]);
    expect(placed.login).toBeNull();
    expect(placed.frames.map((f) => f.route).sort()).toEqual(['/', '/pricing']);
  });

  it('puts the pages behind a login in a section to the right of the others', () => {
    const placed = layout(['/', '/login', '/dashboard'], { '/': Gate.Public, '/login': Gate.Public, '/dashboard': Gate.Protected });
    const desktop = (route: string) => placed.frames.find((f) => f.route === route && f.size === Size.Desktop)!;

    expect(desktop('/dashboard').x).toBeGreaterThan(desktop('/login').x + desktop('/login').width);
    expect(placed.sections.map((s) => s.section)).toEqual([Section.Before, Section.After]);
    expect(placed.sections.map((s) => s.label)).toEqual(['Before login', 'After login']);
  });

  it('draws the login step as an arrow from one section to the other', () => {
    const placed = layout(['/', '/dashboard'], { '/': Gate.Public, '/dashboard': Gate.Protected });
    const [before, after] = placed.sections;

    expect(placed.login).toMatchObject({ label: 'Log in', from: before.x + before.width, to: after.x });
    expect(placed.login!.to - placed.login!.from).toBe(LOGIN_GAP);
  });

  it('keeps every page, once', () => {
    const placed = layout(['/', '/a', '/dashboard', '/settings'], { '/dashboard': Gate.Protected, '/settings': Gate.Protected });

    expect(placed.frames.map((f) => f.route).sort()).toEqual(['/', '/a', '/dashboard', '/settings']);
  });

  it('puts a page nobody probed yet before the login', () => {
    const placed = layout(['/', '/dashboard'], {});

    expect(placed.sections).toEqual([]);
  });

  it('bounds hold both sections', () => {
    const placed = layout(['/', '/dashboard'], { '/dashboard': Gate.Protected });

    expect(placed.bounds.x + placed.bounds.width).toBeGreaterThanOrEqual(Math.max(...placed.frames.map((f) => f.x + f.width)));
  });
});
