import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Command, HOME_VIEW } from './commands';

const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

describe('commands', () => {
  it('every registered command is declared, with a title, and nothing else is', () => {
    const declared = manifest.contributes.commands.map((c: { command: string; title: string }) => (expect(c.title).toBeTruthy(), c.command));

    expect(declared.sort()).toEqual(Object.values(Command).sort());
  });

  it('the explorer offers folder and page design and the dashboard on folders', () => {
    const menu = manifest.contributes.menus['explorer/context'].map((m: { command: string }) => m.command);

    expect(menu).toEqual([Command.DesignFolder, Command.OpenDashboardHere, Command.DesignPage]);
  });

  it('the dashboard menu entry sits on folders, next to design this folder', () => {
    const entries = manifest.contributes.menus['explorer/context'];
    const design = entries.find((m: { command: string }) => m.command === Command.DesignFolder);
    const dashboard = entries.find((m: { command: string }) => m.command === Command.OpenDashboardHere);

    expect(dashboard.when).toBe('explorerResourceIsFolder');
    expect(dashboard.group).toBe(design.group);
  });

  it('the palette lists Feega: Open dashboard and hides the menu twin', () => {
    const commands = manifest.contributes.commands;
    const palette = commands.find((c: { command: string }) => c.command === Command.OpenDashboard);
    const hidden = manifest.contributes.menus.commandPalette.map((m: { command: string }) => m.command);

    expect([palette.category, palette.title]).toEqual(['Feega', 'Open dashboard']);
    expect(commands.find((c: { command: string }) => c.command === Command.OpenDashboardHere).title).toBe('Open Feega dashboard');
    expect(hidden).toContain(Command.OpenDashboardHere);
    expect(hidden).not.toContain(Command.OpenDashboard);
  });

  it('the activity bar has a Feega container whose view offers the dashboard button', () => {
    const container = manifest.contributes.viewsContainers.activitybar[0];
    const views = manifest.contributes.views[container.id];
    const welcome = manifest.contributes.viewsWelcome;

    expect(container.title).toBe('Feega');
    expect(existsSync(new URL(`../../${container.icon}`, import.meta.url))).toBe(true);
    expect(views.map((v: { id: string }) => v.id)).toEqual([HOME_VIEW]);
    expect(welcome.map((w: { view: string }) => w.view)).toEqual([HOME_VIEW]);
    expect(welcome[0].contents).toContain(`(command:${Command.OpenDashboard})`);
  });

  it('the activity bar icon is one colour that follows the theme', () => {
    const svg = readFileSync(new URL('../../images/activity.svg', import.meta.url), 'utf8');

    expect(svg).toContain('currentColor');
    expect(svg).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});
