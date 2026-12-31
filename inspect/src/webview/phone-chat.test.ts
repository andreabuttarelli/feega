import { describe, expect, it } from 'vitest';
import { ChipIcon } from './ai-chip';
import { phoneAsks, phoneCanSee, phoneChangeLine, phoneChipLabel, phoneFileName, phonePermissionLine } from './phone-chat';

const view = (icon: ChipIcon, name: string, place = 'index.html:26') => ({ icon, name, place, title: '' });

describe('phoneChipLabel', () => {
  it('names an element by what it is, never by file and line', () => {
    expect(phoneChipLabel(view(ChipIcon.Heading, 'Heading 1', '+page.svelte:26'))).toBe('heading');
    expect(phoneChipLabel(view(ChipIcon.Button, 'Button'))).toBe('button');
  });

  it('names the page by its name', () => {
    expect(phoneChipLabel(view(ChipIcon.Box, 'Page', '/'))).toBe('home');
    expect(phoneChipLabel(view(ChipIcon.Box, 'Page', '/about'))).toBe('about');
  });

  it('keeps the count of a selection of many', () => {
    expect(phoneChipLabel(view(ChipIcon.Many, '3 elements', ''))).toBe('3 elements');
  });
});

describe('phoneFileName', () => {
  it('calls the root page home', () => {
    expect(phoneFileName('src/routes/+page.svelte')).toBe('home');
  });

  it('calls a page by its folder', () => {
    expect(phoneFileName('src/routes/about/+page.svelte')).toBe('about');
  });

  it('calls other files by their plain name', () => {
    expect(phoneFileName('src/lib/Hero.svelte')).toBe('Hero');
    expect(phoneFileName('src/lib/note.txt')).toBe('note');
  });
});

describe('phonePermissionLine', () => {
  it('says what your agent wants to change in plain words', () => {
    expect(phonePermissionLine([{ path: 'src/routes/+page.svelte' }])).toBe('Your agent wants to change home');
  });

  it('uses the chat name when known', () => {
    expect(phonePermissionLine([{ path: 'src/routes/+page.svelte' }], 'Giulia')).toBe('Giulia wants to change home');
  });

  it('still asks when it does not know the file', () => {
    expect(phonePermissionLine([])).toBe('Your agent needs your ok');
  });
});

describe('phoneChangeLine', () => {
  it('names the one page that changed', () => {
    expect(phoneChangeLine(['src/routes/+page.svelte'])).toBe('home changed');
  });

  it('counts a file that is not a page', () => {
    expect(phoneChangeLine(['src/lib/note.txt'])).toBe('1 file changed');
  });

  it('counts when several changed', () => {
    expect(phoneChangeLine(['a.svelte', 'b.svelte'])).toBe('2 files changed');
  });
});

describe('phoneCanSee', () => {
  it('can show a page', () => {
    expect(phoneCanSee(['src/routes/about/+page.svelte'])).toBe(true);
  });

  it('cannot show a file that is not on screen', () => {
    expect(phoneCanSee(['src/lib/note.txt'])).toBe(false);
  });
});

describe('phoneAsks', () => {
  it('offers page things with nothing selected', () => {
    expect(phoneAsks(null)).toContain('make the button easier to notice');
  });

  it('offers things about the selected element', () => {
    expect(phoneAsks(view(ChipIcon.Heading, 'Heading 1'))).not.toContain('make the button easier to notice');
    expect(phoneAsks(view(ChipIcon.Heading, 'Heading 1')).length).toBeGreaterThanOrEqual(2);
  });
});
