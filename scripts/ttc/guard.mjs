#!/usr/bin/env node
/**
 * PreToolUse guard for Bash (see .claude/settings.json).
 * Blocks, with exit code 2 and a reason on stderr:
 *  - a push to main/master (explicit refspec, or a bare push while on main),
 *    a PR merge, a merge through the API, or a workflow dispatch, unless that
 *    command segment starts with TTC_RELEASE_APPROVED=1 (set only after Adam
 *    chose to publish on a decision card);
 *  - any git push while the quality registers are inconsistent.
 * It is a speed bump against mistakes, not a security boundary: an agent could
 * type the prefix itself, which is why the rule also lives in CLAUDE.md.
 * Quoted strings and heredoc bodies are ignored, so a commit message that
 * mentions "git push main" is not blocked. No network, no file writes.
 */
import { execFileSync } from 'node:child_process';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const PROTECTED = /^\+?(?:HEAD:|[^:\s]*:)?(?:refs\/heads\/)?(main|master)$/;

export function strip(cmd) {
  return cmd
    .replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\s*\1\s*(\n|$)/g, ' ') // heredoc bodies
    .replace(/'[^']*'/g, ' Q ')
    .replace(/"(?:\\.|[^"\\])*"/g, ' Q ');
}

/** Returns { approved, tool, sub, args } for each command segment. */
export function segments(cmd) {
  return strip(cmd).split(/&&|\|\||[;|\n]/).map((seg) => {
    const t = seg.trim().split(/\s+/).filter(Boolean);
    let approved = false;
    while (t.length && /^[A-Z_][A-Z0-9_]*=/.test(t[0])) { if (t[0] === 'TTC_RELEASE_APPROVED=1') approved = true; t.shift(); }
    while (t.length && ['sudo', 'env', 'command', 'exec', 'nohup', 'time'].includes(t[0])) t.shift();
    const tool = (t.shift() || '').split('/').pop();
    // skip global options: git -C dir / -c k=v / --git-dir=x ; gh -R repo / --repo x
    const withValue = tool === 'git' ? ['-C', '-c', '--git-dir', '--work-tree', '--namespace'] : ['-R', '--repo', '--hostname'];
    while (t.length && t[0].startsWith('-')) { const o = t.shift(); if (withValue.includes(o)) t.shift(); }
    const sub = t.shift() || '';
    return { approved, tool, sub, args: t };
  });
}

function currentBranch() {
  try { return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, stdio: 'pipe' }).toString().trim(); } catch { return ''; }
}

export function verdict(cmd, branch = currentBranch) {
  let push = false;
  for (const s of segments(cmd)) {
    let release = false;
    if (s.tool === 'git' && s.sub === 'push') {
      push = true;
      const refs = s.args.filter((a) => !a.startsWith('-'));
      if (refs.slice(1).some((r) => PROTECTED.test(r))) release = true;
      else if (refs.length <= 1 && /^(main|master)$/.test(branch())) release = true;
      if (s.args.includes('--all') || s.args.includes('--mirror')) release = true;
    }
    if (s.tool === 'git' && s.sub === 'merge' && /^(main|master)$/.test(branch())) release = true;
    if (s.tool === 'gh' && s.sub === 'pr' && s.args[0] === 'merge') release = true;
    if (s.tool === 'gh' && s.sub === 'workflow' && s.args[0] === 'run') release = true;
    if (s.tool === 'gh' && s.sub === 'api' && s.args.some((a) => /\/pulls\/\d+\/merge\b|\/merges\b|\/dispatches\b|\/ccr\/auto_merge\b|\/pages\b/.test(a))) release = true;
    if (release && !s.approved) return 'release';
  }
  return push ? 'push' : 'ok';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let cmd = '';
  try { cmd = JSON.parse(raw)?.tool_input?.command ?? ''; } catch { process.exit(0); }
  const v = cmd ? verdict(cmd) : 'ok';
  if (v === 'release') {
    console.error('TTC guard: merge, push to main or deploy needs Adam\'s approval on a decision card. ' +
      'Run /ttc-release-check, ask Adam, then prefix that command with TTC_RELEASE_APPROVED=1.');
    process.exit(2);
  }
  if (v === 'push') {
    try {
      execFileSync('node', ['scripts/ttc/check-registers.mjs'], { cwd: root, stdio: 'pipe' });
    } catch (e) {
      console.error('TTC guard: registers check failed (inconsistent or unreadable registers); fix before pushing:\n' +
        String(e.stdout || e.stderr || e.message).slice(0, 800));
      process.exit(2);
    }
  }
  process.exit(0);
}
