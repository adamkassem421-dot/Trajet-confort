#!/usr/bin/env node
/**
 * Installs the pinned third-party skills of .claude/skills.ttc-lock.json into .claude/skills/
 * when they are missing (run by the SessionStart hook, so a new session has them without
 * Adam repeating the list). Prints one line. Never fails the session start.
 *   node scripts/ttc/install-skills.mjs          install what is missing
 *   node scripts/ttc/install-skills.mjs --force  reinstall every skill at its pinned commit
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const lock = JSON.parse(readFileSync(join(root, '.claude/skills.ttc-lock.json'), 'utf8'));
const force = process.argv.includes('--force');
const dest = join(root, '.claude/skills');
const cache = join(tmpdir(), 'ttc-skill-src');
const installed = [];
const failed = [];
const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'ignore', timeout: 120_000 });

for (const s of lock.skills) {
  const target = join(dest, s.name);
  if (existsSync(join(target, 'SKILL.md')) && !force) continue;
  try {
    const src = join(cache, `${s.repo.replace('/', '_')}@${s.commit.slice(0, 12)}`);
    if (!existsSync(src)) {
      mkdirSync(src, { recursive: true });
      git(['init', '-q'], src);
      git(['remote', 'add', 'origin', `https://github.com/${s.repo}`], src);
      git(['fetch', '-q', '--depth', '1', 'origin', s.commit], src);
      git(['checkout', '-q', 'FETCH_HEAD'], src);
    }
    rmSync(target, { recursive: true, force: true });
    cpSync(join(src, s.path), target, { recursive: true });
    installed.push(s.name);
  } catch {
    failed.push(s.name);
  }
}
const total = lock.skills.length;
const present = lock.skills.filter((s) => existsSync(join(dest, s.name, 'SKILL.md'))).length;
console.log(`Skills tiers : ${present}/${total} présents${installed.length ? ` (installés : ${installed.join(', ')})` : ''}${failed.length ? ` ; échec : ${failed.join(', ')}` : ''}.`);
