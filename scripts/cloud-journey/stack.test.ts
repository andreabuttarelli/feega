import { describe, expect, it } from 'vitest';
import { configOf } from './stack';

describe('the local database of the journeys', () => {
  const config = configOf();

  it('is its own project, so it never meets another stack on this machine', () => {
    expect(config).toContain('project_id = "feega-journey"');
    expect(config).not.toContain('project_id = "feega"');
  });

  it('moves every port away from the default stack', () => {
    expect(config).not.toMatch(/^(port|shadow_port) = 543\d\d$/m);
    expect(config).toContain('port = 59322');
  });

  it('leaves out what a journey never looks at', () => {
    expect(config).toMatch(/\[studio\]\nenabled = false/);
    expect(config).toMatch(/\[inbucket\]\nenabled = false/);
    expect(config).toMatch(/\[auth\]\nenabled = true/);
  });
});
