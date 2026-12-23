import { describe, expect, it } from 'vitest';
import { penpotInstanceOf, penpotLinkOf } from './client';

const TEAM = '11111111-1111-4111-8111-111111111111';
const FILE = '22222222-2222-4222-8222-222222222222';

describe('penpotLinkOf', () => {
  for (const [what, link, base] of [
    ['a current link', `https://design.penpot.app/workspace?team-id=${TEAM}&file-id=${FILE}&page-id=${TEAM}`, 'https://design.penpot.app'],
    ['a hash link', `https://design.penpot.app/#/workspace?team-id=${TEAM}&file-id=${FILE}`, 'https://design.penpot.app'],
    ['an old path link', `https://design.penpot.app/#/workspace/${TEAM}/${FILE}?page-id=${TEAM}`, 'https://design.penpot.app'],
    ['a view link', `https://design.penpot.app/view?file-id=${FILE}`, 'https://design.penpot.app'],
    ['a self-hosted instance with a port', `http://localhost:9001/#/workspace?file-id=${FILE}`, 'http://localhost:9001'],
    ['an instance under a path', `https://acme.test/penpot/workspace?file-id=${FILE}`, 'https://acme.test/penpot'],
    ['an instance under a path, with a hash', `https://acme.test/penpot/#/workspace?file-id=${FILE}`, 'https://acme.test/penpot']
  ]) {
    it(`reads ${what}`, () => {
      expect(penpotLinkOf(`  ${link} `)).toEqual({ base, fileId: FILE });
    });
  }

  it('reads the board of a board link', () => {
    expect(penpotLinkOf(`https://design.penpot.app/#/workspace?team-id=${TEAM}&file-id=${FILE}&page-id=${TEAM}&board-id=${FILE}`)).toEqual({ base: 'https://design.penpot.app', fileId: FILE, boardId: FILE });
  });

  for (const link of ['', 'nope', FILE, 'https://design.penpot.app/dashboard/recent', 'https://design.penpot.app/workspace?file-id=12', `file:///workspace?file-id=${FILE}`]) {
    it(`refuses ${link || 'nothing'}`, () => {
      expect(penpotLinkOf(link)).toBeNull();
    });
  }
});

describe('penpotInstanceOf', () => {
  for (const [what, link, base] of [
    ['a bare instance', 'https://penpot.acme.test', 'https://penpot.acme.test'],
    ['a trailing slash', 'https://penpot.acme.test/', 'https://penpot.acme.test'],
    ['a file link', `https://design.penpot.app/#/workspace?file-id=${FILE}`, 'https://design.penpot.app'],
    ['an instance under a path', 'https://acme.test/penpot/', 'https://acme.test/penpot']
  ]) {
    it(`reads ${what}`, () => {
      expect(penpotInstanceOf(` ${link} `)).toBe(base);
    });
  }

  for (const link of ['', 'nope', 'ftp://penpot.acme.test']) {
    it(`refuses ${link || 'nothing'}`, () => {
      expect(penpotInstanceOf(link)).toBeNull();
    });
  }
});
