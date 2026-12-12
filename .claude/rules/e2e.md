---
paths:
  - "tests/e2e/**"
  - "playwright.config.ts"
---
UI e2e rules (full text: `docs/PROCESS.md` §4):

- Real taps. Enter games from the map via `getBuildingHit(<id>)` or `data-testid`.
- Test hooks only seed or read state; they never drive navigation.
- One full journey per game. No `goToScreen` in AC tests. When you touch a game, replace its legacy `goToScreen` tests with map-entry journeys.
- The parent gate is tested without `?e2e=1`.
- Voice is checked with a speech spy.
- Tag `@single-orientation` where orientation does not matter.
- Run only the specs you touched, with `flock /tmp/kids-app-heavy.lock` wrapping the playwright command, `--workers=2` and a private `PW_PORT`.
