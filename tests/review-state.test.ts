import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain ESM script without types
import { reviewState, statusLines } from '../scripts/ttc/status.mjs';

// §112 « revue interrompue » : the next session must resume at the unanswered decision.
// Isolated fixtures only (dry run), kept out of the real notes and registers.
const interrupted = `# Notes
## Revue en cours
- Revue : R-999, essai à blanc
- Version : abc1234
- État : en attente de retour
- Question ouverte : Garder le résumé court ou relier le segment à la carte ?
## Leçons
- Question ouverte : ceci appartient à une autre section
`;

describe('open Adam review in the session status (scripts/ttc/status.mjs)', () => {
  it('reads the state and the unanswered question of the review in progress', () => {
    expect(reviewState(interrupted)).toEqual({
      review: 'R-999, essai à blanc',
      state: 'en attente de retour',
      question: 'Garder le résumé court ou relier le segment à la carte ?',
    });
  });

  it('reports no review when none is in progress', () => {
    expect(reviewState('## Revue en cours\n- Revue : aucune\n')).toBeNull();
    expect(reviewState('# Notes sans revue\n')).toBeNull();
  });

  it('keeps fields from other sections out', () => {
    const noQuestion = interrupted.replace(/^- Question ouverte : Garder.*\n/m, '');
    expect(reviewState(noQuestion)?.question).toBeNull();
  });

  it('prints the open review from the real notes file at session start', () => {
    const lines: string[] = statusLines(process.cwd());
    const notes = readFileSync('docs/quality/product-review-notes.md', 'utf8');
    const state = reviewState(notes);
    const line = lines.find((l) => l.startsWith('- Adam review:'));
    expect(line).toBeDefined();
    if (state) expect(line).toContain(state.review);
  });
});
