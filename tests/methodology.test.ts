import { describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error plain ESM script without types
import { driftWarnings, nextWork, statusLines } from '../scripts/ttc/status.mjs';

/**
 * Controlled tests of the permanent method (Part XXIII §14.10). What can run without a person
 * runs here; the cases that need a new session or a live conversation are listed in
 * docs/quality/brief-coverage.md (§126) as environment-dependent.
 */
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
type Consigne = { id: string; status: string; superseded_by?: string; implemented_in?: string[] };
const consignes = (JSON.parse(read('docs/quality/consignes.json')) as { consignes: Consigne[] }).consignes;

describe('§14 permanent method', () => {
  it('« Continue » and « Lance la prochaine itération » lead to the method, from the project instructions', () => {
    const claude = read('CLAUDE.md');
    expect(claude).toContain('« Continue »');
    expect(claude).toContain('« Lance la prochaine itération »');
    expect(claude).toContain('docs/quality/methode-partie-xxiii.md');
  });

  it('a new session sees the queue and the drift check in the start-up status', () => {
    const lines = statusLines(root).join('\n');
    expect(lines).toMatch(/- work queue: /);
    expect(lines).toMatch(/- drift check: ok|- DRIFT: /);
  });

  it('every standing instruction is traced to files that exist, and nothing drifts today', () => {
    expect(new Set(consignes.map((c) => c.id)).size).toBe(consignes.length);
    expect(driftWarnings(root)).toEqual([]);
  });

  it('a corrected preference keeps its history: the batch of 5 is superseded by the batch of 3', () => {
    const old = consignes.find((c) => c.id === 'C-005')!;
    expect(old.status).toBe('remplacée');
    expect(consignes.find((c) => c.id === old.superseded_by)?.status).toBe('active');
    const skill = read('.claude/skills/ttc-improve-cycle/SKILL.md');
    expect(skill).toContain('min(3,');
    expect(skill).not.toMatch(/at most\s+min\(5/);
    expect(read('docs/quality/methode-historique.md')).toContain('lot de 5 cycles');
  });

  it('« Continue » never starts work that waits for Adam', () => {
    const w = nextWork(root);
    if (w) expect(w.blocked_by).toBeFalsy();
    const items = (JSON.parse(read('docs/quality/work-queue.json')) as { items: { id: string; blocked_by: string }[] }).items;
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('a discrepancy between what the method says and the code is reported (memory vs code)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ttc-drift-'));
    try {
      cpSync(join(root, 'docs/quality'), join(dir, 'docs/quality'), { recursive: true });
      const list = JSON.parse(readFileSync(join(dir, 'docs/quality/consignes.json'), 'utf8'));
      list.consignes.push({ id: 'C-999', status: 'active', implemented_in: ['src/does-not-exist.ts'] });
      list.consignes.push({ id: 'C-998', status: 'remplacée', superseded_by: 'C-404' });
      writeFileSync(join(dir, 'docs/quality/consignes.json'), JSON.stringify(list));
      const warnings = driftWarnings(dir).join('\n');
      expect(warnings).toContain('C-999: src/does-not-exist.ts missing');
      expect(warnings).toContain('C-998: superseded without an active replacement');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('an unavailable skill is said, never silently replaced (React Bits)', () => {
    expect(read('CLAUDE.md')).toMatch(/Not available: React Bits/);
  });

  it('a sprint that ends asks for the live Grill Me interview, not a report alone', () => {
    expect(read('CLAUDE.md')).toMatch(/A report alone is not a review/);
    expect(read('.claude/skills/ttc-improve-cycle/SKILL.md')).toMatch(/never\s+with a report alone/);
  });
});
