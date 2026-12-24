# Ton Trajet Confort — notes for Claude

French pedestrian route planner for Lyon + Villeurbanne. Ranks walking routes by
each person's comfort and accessibility needs, explains why, and says « à vérifier »
instead of inventing missing data. Owner: Adam (school project treated as a real
public product). Live: GitHub Pages from `main`.

## Hard rules
- Never merge, push to `main` or trigger a deploy without Adam choosing it on a
  decision card. The PreToolUse hook (`scripts/ttc/guard.mjs`) blocks it unless the
  command starts with `TTC_RELEASE_APPROVED=1`; set that only after his choice.
- Zero budget: free tiers only, no paid service or subscription.
- Never commit secrets, `.env`, private interview material, real identities or
  location histories. Supabase anon key only in repository variables.
- Synthetic personas are AI-assisted evaluation, never user research. Never invent
  quotations, transcripts, figures, token counts or improvement percentages.
- Never mark an issue "Verified resolved" because code changed; never reclassify a
  user story as done or change a MoSCoW priority silently.
- Never claim WCAG/RGAA or GDPR compliance; say what was tested.
- Security tests: local builds and synthetic data only; never print a secret.
- The whole interface stays in professional, plain French. Methods and formulas
  are kept off the site (Adam's choice): they live in the Excel « Paramètres et méthodes ».

## Stack and commands
React 19 + Vite + TypeScript, MapLibre (OpenFreeMap tiles), routing in a Web
Worker (`src/core`), UI in `src/ui`. Data built by `npm run data:build` into
`public/data/<zone>/network.json`.
```sh
npx tsc --noEmit
npx vitest run
npx vite build && npx vite preview --port 4173 --strictPort
CHROME_PATH=/usr/bin/google-chrome npx playwright test --trace off   # e2e + axe, desktop and 320 px
npx tsx scripts/trial.ts        # routing bench (fixed Lyon trips × profiles)
```
In the cloud container Playwright's own browser download is blocked: use
`CHROME_PATH`. `api.open-meteo.com` may time out from Node; tests mock it.

## Continuous improvement system (Part XX)
State: `node scripts/ttc/status.mjs` (printed at session start by a hook).
Everything is in `docs/quality/` and `docs/research/personas/`; how it works is in
`docs/quality/README.md`. Entry points (also slash commands):

| Command / skill | Use |
|---|---|
| /ttc-improve-cycle | one bounded cycle: impact → personas → fix → retest → record |
| /ttc-impact-review | what a diff touches, who must test it, coverage |
| /ttc-persona-test | synthetic persona sessions with memory (A retest, B regression, C explore) |
| /ttc-retest | retest "Ready for retest" issues, regression guard |
| /ttc-audit | wide sweep at sprint start/end |
| /ttc-design-review | identity, polish, craft, motion, map rules |
| /ttc-security-review | 14 scenarios, privacy, community integrity |
| /ttc-release-check | quality gate before asking Adam to publish |
| /ttc-sprint-review | Excel rows, backlog, then the live end-of-sprint interview of Adam |
| /ttc-token-review | measured agent cost, cheaper settings |
| ttc-design-thinking | course methods: evidence levels, hypotheses, test cards |
| ttc-group-interview | French question rounds for the group |
| ttc-routing-integrity | routing invariants and bench |

Agents (`.claude/agents/`): ttc-persona-tester (memory: project), ttc-fresh-reviewer,
ttc-routing-auditor, ttc-security-auditor, ttc-design-critic, ttc-verifier. The
main session implements fixes; an agent never verifies its own work. If a new
agent type is not registered yet in this session, dispatch `general-purpose` with
`model: sonnet` and tell it to read the agent file.

Registers (validate with `node scripts/ttc/check-registers.mjs`; the push hook runs it):
`issue-register.json` (stable ids `ACC-001`, `RTE-004`…), `iteration-register.json`,
`token-usage.json` (measured only), `coverage-matrix.json`, `impact-map.json`.

## Permanent method (Part XXIII + §14, Adam 24/12)
`docs/quality/methode-partie-xxiii.md` is the single source; `consignes.json` traces
every standing instruction (and what it superseded); `work-queue.json` is the queue.
| Adam says | Do |
|---|---|
| « Continue », « On reprend » | status.mjs (drift check included), first unblocked work-queue item, the stages |
| « Lance la prochaine itération », « Fais un tour » | one batch of ≤ 3 rounds: discovery (independent agents), improvement + challenge, validation |
| a new rule or a correction | classify it in consignes.json (mark what it supersedes), then apply |
| « on fait le bilan du sprint » | /ttc-sprint-review (live Grill Me) |
Part XXIV (Adam 24/12, C-024/C-025): `docs/quality/methode-partie-xxiv.md` adds "start from the lived
problem" to every lot (success defined before code, neutral mission, one variable at a time, same task
replayed on both versions). Tool state: `docs/quality/outils-etat.md`; at session start check only what
changed. In project cloud sessions the repo hooks (status.mjs, guard.mjs) are NOT loaded (session starts
outside the repo): run `node scripts/ttc/status.mjs` and `node scripts/ttc/install-skills.mjs` by hand and
never rely on the guard; the release rule still holds.
Batch limit is 3 rounds (was 5). Agent board stays visible in the thread. Scheduled rounds (C-023):
Wednesday automatic, Saturday only after Adam says yes on a card.

## Master brief (§1–112) and Adam's reviews
- Adam's consolidated master prompt (Parts I–XXII) stays outside the public repo
  (`/mnt/project-files/ttc/brief/`). Index and status of every section:
  `docs/quality/brief-coverage.md`. Load sections on demand; never give an agent the whole brief.
- Its opening and Part XXII govern timing and scope: product work only on a task Adam
  authorises, within approved user stories; his feedback never authorises a merge or a release.
- Every sprint ends with a live interview of Adam in French (Grill Me), started by
  `/ttc-sprint-review` or « on fait le bilan du sprint ». A report alone is not a review.
  Method: `docs/quality/methode-revue-adam.md`; predictions, decisions, lessons:
  `docs/quality/product-review-notes.md` (its open question is printed at session start).
- Audiences: people with access needs (wheelchair, reduced mobility, low endurance,
  blind or low vision, stroller or luggage, dense screens) and the general public.
  Preferences are weights; constraints are strict and never silently relaxed.
- Domain triggers (`scripts/ttc/impact.mjs` maps files to them): profile → personalisation,
  accessibility and privacy; routing or data → ttc-routing-integrity; design →
  ttc-design-review, responsive, accessibility; auth or storage → ttc-security-review;
  release candidate → ttc-release-check.

## Design skills on every site iteration (Adam's standing rule, 22/12)
Adam does not want to repeat this. Any change Adam will see on the site uses the design
skills he chose, and every report to him says which ones were used and what each one
changed, plus any rule from his screenshots that was not applied and why.
- At session start run `node scripts/ttc/install-skills.mjs`: it installs the pinned
  third-party skills of `.claude/skills.ttc-lock.json` that are missing (taste-skill,
  impeccable, ui-ux-pro-max and its family, gsap-*, playwright-cli, supabase).
- Visual work: frontend-design + design-taste-frontend (direction, anti-template),
  impeccable (critique, layout, typeset, colorize, onboard, animate, polish, audit),
  ui-ux-pro-max (palettes, type, UX rules), gsap-react/timeline (motion), then
  ttc-design-review. His screenshots (17 polish tips, 10 UI hacks, 20 UX and motion
  principles, 14 attacks) are written out in ttc-design-review and ttc-security-review.
- Not available: React Bits (reactbits.dev refused by the network proxy).

## Caveman (internal only)
The vendored `caveman` skill (`.claude/skills/caveman/`, pinned, Apache-2.0) may be
used for agent-to-agent prompts, persona findings blocks, journals and register
evidence lines. Never for: UI text, Claude Docs or messages for Adam and the group,
commit messages, PR descriptions, `docs/*.md`.

## Conventions
- Commits in French or English, imperative, with the session trailers.
- New UI copy: sentence case, verbs on buttons, « » quotes, no jargon.
- Design tokens and identity: `docs/DESIGN.md` (Urban Explorer: green #176443,
  lime #c5f36d never as text on cream, cream #fff9ef, terracotta #b84332).
- Accessibility defaults follow the arrêté du 15/01/2007 (slope 5 %, 8 % ≤ 2 m,
  12 % ≤ 0,50 m; 1,40 m clear width; 2 cm step), user-adjustable.
- Third-party design skills in `.claude/skills/` other than `ttc-*` and `caveman`
  are installed per session and are not committed (`.git/info/exclude`).
