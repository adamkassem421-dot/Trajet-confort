import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { verdict } from '../scripts/ttc/guard.mjs';

const onBranch = (b: string) => () => b;

describe('release guard (scripts/ttc/guard.mjs)', () => {
  const feature = onBranch('ttc-amelioration-continue');
  it.each([
    'git push origin main',
    'git push origin HEAD:main',
    'git push origin +main',
    'git push origin feature:refs/heads/main',
    'git -C . push origin main',
    'git -c k=v push origin master',
    'cd x && git push origin main',
    'gh pr merge 3',
    'gh -R o/r pr merge 3',
    'gh api -X PUT repos/o/r/pulls/4/merge -f merge_method=squash',
    'gh api -X PUT repos/o/r/pulls/4/ccr/auto_merge',
    'gh workflow run deploy.yml',
    'gh api -X POST repos/o/r/actions/workflows/deploy.yml/dispatches',
    'TTC_RELEASE_APPROVED=1 true; git push origin main',
  ])('blocks %s', (cmd) => expect(verdict(cmd, feature)).toBe('release'));

  it.each([
    ['git push -u origin ttc-amelioration-continue', 'push'],
    ['git push origin feature/main-fix', 'push'],
    ['git push origin fix-main', 'push'],
    ['git commit -m "never git push origin main"', 'ok'],
    ["git commit -m 'gh pr merge 3'", 'ok'],
    ['npx vitest run', 'ok'],
    ['TTC_RELEASE_APPROVED=1 gh api -X PUT repos/o/r/pulls/4/merge', 'ok'],
  ])('lets %s through (%s)', (cmd, want) => expect(verdict(cmd, feature)).toBe(want));

  it('blocks a bare push while on main, not on a feature branch', () => {
    expect(verdict('git push', onBranch('main'))).toBe('release');
    expect(verdict('git push origin', onBranch('main'))).toBe('release');
    expect(verdict('git push', feature)).toBe('push');
  });
});
