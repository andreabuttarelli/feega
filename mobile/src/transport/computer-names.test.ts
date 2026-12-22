import { describe, expect, it } from 'vitest';
import { apartLabels } from './computer-names';

describe('apartLabels', () => {
  it('leaves a name alone when no other computer has it', () => {
    expect(apartLabels([{ id: 'a', label: 'Mac', port: 47633 }, { id: 'b', label: 'Studio', port: 47633 }])).toEqual({ a: 'Mac', b: 'Studio' });
  });

  it('tells two hosts of one computer apart by their port', () => {
    expect(apartLabels([{ id: 'a', label: 'Mac', port: 47633 }, { id: 'b', label: 'Mac', port: 47634 }])).toEqual({ a: 'Mac :47633', b: 'Mac :47634' });
  });
});
