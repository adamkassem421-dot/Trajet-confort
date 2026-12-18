---
name: ttc-persona-test
description: Run synthetic persona sessions in a real browser with persistent memory (returning persona retest/regression/explore, fresh reviewer, cross-persona review). Use for /ttc-persona-test or when a cycle needs user-perspective evidence.
---

# ttc-persona-test — persona memory, exploration, cross-persona review

Merges ttc-persona-memory, exploratory-testing and cross-persona-review.
Personas are **synthetic**. Their output is "évaluation assistée par IA", never
user research, never a quotation from a real person.

## Fixed material
- Panel: `docs/research/personas/panel.json` (26 personas, stable ids
  `PERSONA-<NEED>-NN`). Requirements are fixed; a change needs a documented reason.
- Journal per persona: `docs/research/personas/<ID>/journal.md`, ≤ 25 lines per iteration.
- Agent: `.claude/agents/ttc-persona-tester.md` (memory: project → lessons in
  `.claude/agent-memory/ttc-persona-tester/MEMORY.md`).
- Harness: `scripts/ttc/browser.ts` (`openApp`, `snap`, `announced`, `axe`,
  `overflow`, `focused`, `pickPlace`, `shot`), offline mocks, French locale.
  Needs the preview server: `npx vite build && npx vite preview --port 4173 --strictPort`.

## Dispatch
If the `ttc-persona-tester` agent type is registered, use it. Otherwise (a cloud
session started before the file existed) dispatch a `general-purpose` agent with
`model: sonnet` and this prompt, nothing more:
```
Lis .claude/agents/ttc-persona-tester.md et suis-le.
persona: <ID>  mode: returning|fresh  iteration: <iteration-NNN>
scope: <areas / journeys>  retest: <ids or none>
```

## Modes
- **Returning** (same persona as before): reads its journal and its own register
  entries, then pass A (retest ids), pass B (regression on its "Working" lines in
  the changed areas), pass C (explore one journey it has not covered yet).
- **Fresh** (`PERSONA-FRESH-01` or a persona never run): no journal, no register.
  First-impression notes are valid findings of kind "proposal".
Use at least one fresh reviewer at level ≥ 2 so returning personas do not go blind.
Both modes walk the screens with Adam's five questions in order (what I notice first,
what I am deciding, what made me hesitate, what I expected to change, what else came
up) and, when the scope fits, a Lyon task from the table in
`docs/quality/methode-revue-adam.md` A1–A2. The fresh reviewer's brief holds only the
goal, the starting situation and the build: no known issues, planned fixes, Adam's
preferences or other reviewers' answers.

## Cross-persona review (level 3 or a shared component)
After the runs, compare findings that touch the same component:
- conflict (e.g. larger targets vs denser map for low vision; fewer steps vs more
  warnings): write one register entry with both personas and both criteria,
  kind "hypothesis", and a proposed resolution that serves both, or Blocked → Adam.
- duplicate: keep the oldest id, add the persona to `affected_personas`.

## Findings format (compact, internal)
```
ID? | Pass A/B/C | Task | Expected | Observed | Evidence (selector, aria snapshot, live text, axe id) |
Severity | Kind issue/hypothesis/proposal | Areas | Root-cause guess | Acceptance criterion (Étant donné/quand/alors) | Test idea
```
The orchestrator assigns ids and writes the register; the persona never edits it.

## Limits to state in every report
Chromium only; no real screen reader (accessibility tree + live-region capture);
emulated touch and viewport; geolocation simulated; data mocked offline.
