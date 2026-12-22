import { describe, expect, it } from 'vitest';

import { isInternalToolPath } from './internal-tools';

describe('internal tool paths', () => {
  it('hides the agent console and leaves the public skill file alone', () => {
    expect(isInternalToolPath('/agents')).toBe(true);
    expect(isInternalToolPath('/agents/carsi-catalogue.md')).toBe(true);
    expect(isInternalToolPath('/.well-known/agent-skills/carsi-catalogue.md')).toBe(false);
  });
});
