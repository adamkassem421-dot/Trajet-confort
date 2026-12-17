#!/usr/bin/env node
/**
 * PreToolUse guard for Bash (see .claude/settings.json).
 * Blocks, with exit code 2 and a reason on stderr:
 *  - a push to main, a PR merge or a Pages deploy trigger, unless the command
 *    starts with TTC_RELEASE_APPROVED=1 (set only after Adam chose to publish
 *    on a decision card);
 *  - any git push while the quality registers are inconsistent.
 * Everything else passes untouched. It never edits files or calls the network.
 */
import { execFileSync } from 'node:child_process';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
let cmd = '';
try { cmd = JSON.parse(raw)?.tool_input?.command ?? ''; } catch { process.exit(0); }
if (!cmd) process.exit(0);

const approved = /^\s*TTC_RELEASE_APPROVED=1\s/.test(cmd);
const release = [
  /\bgit\s+push\b[^;&|]*\b(main|master|HEAD:main|HEAD:refs\/heads\/main)\b/,
  /\bgh\s+api\b[^;&|]*\/pulls\/\d+\/merge\b/,
  /\bgh\s+api\b[^;&|]*\/merges\b/,
  /\bgh\s+pr\s+merge\b/,
  /\bgh\s+(api\b[^;&|]*\/actions\/workflows\/deploy\.yml\/dispatches|workflow\s+run\s+deploy)/,
];
if (!approved && release.some((r) => r.test(cmd))) {
  console.error('TTC guard: merge, push to main or deploy needs Adam\'s approval on a decision card. ' +
    'Run /ttc-release-check, ask Adam, then prefix the command with TTC_RELEASE_APPROVED=1.');
  process.exit(2);
}
if (/\bgit\s+push\b/.test(cmd)) {
  try {
    execFileSync('node', ['scripts/ttc/check-registers.mjs'], { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), stdio: 'pipe' });
  } catch (e) {
    console.error('TTC guard: registers are inconsistent, fix them before pushing:\n' + String(e.stdout || e.stderr || e.message).slice(0, 800));
    process.exit(2);
  }
}
process.exit(0);
