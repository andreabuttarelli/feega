import { describe, expect, it } from 'vitest';
import { carryCopyPath, carryCopyPrefix } from './copy-path';
import { carryRefOf } from './ref';

const ORG = 'org-1';
const PROJECT = 'p1';
const PERSON = '3f2a9c10-aaaa-4bbb-8ccc-123456789abc';
const PLACE = 'laptop-0001';

describe('where the copy of a computer is kept', () => {
  it('is one path per person and place, under the project of the team', () => {
    expect(carryCopyPath({ orgId: ORG, projectId: PROJECT, ref: carryRefOf({ person: PERSON, place: PLACE }) })).toBe('org-1/p1/carry-3f2a9c10-laptop00.json.gz');
  });

  it('has a prefix that holds every place of one person and nobody else', () => {
    const prefix = carryCopyPrefix({ orgId: ORG, projectId: PROJECT, person: PERSON });

    expect(carryCopyPath({ orgId: ORG, projectId: PROJECT, ref: carryRefOf({ person: PERSON, place: PLACE }) })!.startsWith(prefix)).toBe(true);
    expect(carryCopyPath({ orgId: ORG, projectId: PROJECT, ref: carryRefOf({ person: 'someone-else-0001', place: PLACE }) })!.startsWith(prefix)).toBe(false);
  });

  it('names nothing for a ref that is not a carry ref', () => {
    expect(carryCopyPath({ orgId: ORG, projectId: PROJECT, ref: 'refs/heads/main' })).toBeNull();
  });
});
