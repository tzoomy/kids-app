# workshop-l2-l4 progress

Branch `feat/workshop-l2-l4` (clone `/workspace/wt-workshop-l2l4`), base main `82a71d4` + media merges (VO `cc03df5`, art `000a5d0`). Brief: `/workspace/wt-workshop-l2l4-notes/brief.md` (outside the repo). PR: #136 (draft).

## Status

- [x] Spec `docs/specs/workshop-l2-l4.md` (Pass in progress 1)
- [x] T1 engine seams (AC-05) + Grok bipPlace nit (AC-06)
- [x] T2 L2 def + sim50 (AC-01)
- [x] T3 L3 def + sim50 (AC-02)
- [x] T4 L4 def + sim50 (AC-03)
- [x] T5 registry/progression (AC-04), fail plan (AC-08), trays (AC-07)
- [x] T6 WorkshopPackScene + 3 scenes + read hook
- [x] T7 free sweep (AC-09) — the ↙ top-lip finding is an open question for the owner
- [x] T8 media test fallout (workshop-engine AC-08/19/21 tests pin 80 library + 107 vo ids)
- [x] T9 e2e (AC-10..AC-14), incl. reload resume after every win (lead request)
- [x] Lead request: chain L1 → L2 → L3 → L4, L20 preview-only (home-workshop Mechanic 8 / AC-13 / AC-15)
- [x] Docs: authoring guide §11, PENDING-DECISIONS, engine spec AC-08/AC-21 wording
- [x] Merge origin/main (7a3eda3), full local checks
- [x] Whole-branch review (opus), fixes (findings 2, 4, 5, 7, 8, 9 fixed; 1 flagged to the owner; 3, 6 noted)
- [x] Tablet fix: mute `sfx-ws-yawn` on fail, L20 + pack (da7380a)
- [ ] Push, CI green on the head, PR body, `gh pr ready 136`

## Next step

Push, watch CI on the exact head, update the PR #136 body, `gh pr ready 136` only when green.

## Gotchas

- Local e2e: git-excluded `playwright.l2l4.config.ts` on port 4601 (it builds first); never `npm run build` while it serves `dist`.
- AC tests must live in files named `workshop-l2-l4.*` (check:ac maps by file-name prefix), not `workshop-l2.sim50.test.ts`.
- `check:ac` parses the AC table: never put a `|` (even escaped) inside a criterion.
- The progression e2e (`home-workshop.progression.spec.ts`) must not contain a literal level 20 (`home-workshop.progression-spec.test.ts` scans it).
- No Co-Authored-By trailers (brief).
