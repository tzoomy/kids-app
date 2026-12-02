# workshop-l2-l4 progress

Branch `feat/workshop-l2-l4` (clone `/workspace/wt-workshop-l2l4`), base main `82a71d4` + media merges (VO `cc03df5`, art `000a5d0`). Brief: `/workspace/wt-workshop-l2l4-notes/brief.md` (outside the repo).

## Status

- [x] Spec `docs/specs/workshop-l2-l4.md`
- [ ] T1 engine seams (AC-05) + Grok bipPlace nit (AC-06)
- [ ] T2 L2 def + sim50 (AC-01)
- [ ] T3 L3 def + sim50 (AC-02)
- [ ] T4 L4 def + sim50 (AC-03)
- [ ] T5 registry/progression (AC-04), fail plan (AC-08), trays (AC-07)
- [ ] T6 WorkshopPackScene + 3 scenes + read hook
- [ ] T7 free sweep (AC-09)
- [ ] T8 media test fallout (workshop-engine AC-08/19/21 tests)
- [ ] T9 e2e (AC-10..AC-14)
- [ ] T10 docs, whole-branch review, PR ready

## Next step

T1.

## Gotchas

- Local e2e: git-excluded `playwright.l2l4.config.ts` on port 4601; never `npm run build` while it serves `dist`.
- AC tests must live in files named `workshop-l2-l4.*` (check:ac maps by file-name prefix), not `workshop-l2.sim50.test.ts`.
- No Co-Authored-By trailers (brief).
