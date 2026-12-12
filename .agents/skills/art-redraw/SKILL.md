---
name: art-redraw
description: Minimally redraws an existing image-model art asset in this kids-app repo (peek, icon, prop, or card). Use only when revising current art while keeping manifest keys, file paths, image sizes, and rig part names. Never hand-coded SVG. Do not use for new assets, animation work, design reviews, or screenshot capture.
---

# Art redraw

Repo rules in `GEMINI.md`, `AGENTS.md`, and `docs/PROCESS.md` still apply. This skill covers only a minimal redraw of art that already exists. Use a fresh, short session.

## Keep frozen

- Manifest keys, file paths, width/height, and rig part names stay exactly as in the approved spec and current files.
- Do not add, rename, or remove a registry or manifest entry unless the task says the spec already changed.
- Merge shared registries additively if you must touch them.

## Art

- Art comes from image models only; never hand-coded SVG or vector code.
- Match the existing palette, outline style, and art style of the surrounding set.
- The subject must stay readable at its in-game size (icons, peeks, and HUD marks especially).
- Prefer a small edit of the current image over a full redraw.

## Approved design reference

Once a character design is approved, base new images/poses on the approved design in `public/art/characters/<name>/` or `public/art/animals/<name>/`, and attach the approved design image as a reference (`@path` in the `agy` prompt).

## Version and checks

- No interim versions and no placeholder art: deliver the finished art (see `docs/TEAM-RULES.md`).
- After the edit, run affected tests only, plus a smoke set (journey+hud) for shared code; full suite via `workflow_dispatch`. Read only failure summaries, not full logs.
- If the change is visual and in-game or preview shots are needed, use the `before-after-shots` skill. Do not take screenshots for non-visual changes.
