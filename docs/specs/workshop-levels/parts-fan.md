# Workshop part: the fan (levels L14-L16) and the generic part view

Status: **draft, approved in its PR** (Workshop parts plan PR 1/5, `ff-briefs/plans/simple-workshop-parts.md` §3 step 1).
Pass in progress: **1**

## Goal

The Workshop gets its first new part since the engine: a fan, with its own levels L14-L16 that play from the hub like every other
level. The level scene also gets one generic view for parts it does not draw itself, so the next parts (gear, hamster wheel,
candle) need no scene edits.

## The part (`src/games/mysteryEgg/workshop/parts/fan.ts`)

- Kind `fan` (one word in `engine/levelDef.ts` `partKind`, one line in `parts/index.ts`). No new hooks, types, materials or events.
- Params: `x`, `y` (the housing centre, which is also the art centre), `flip` (default `false`), `reach` (320), `halfHeight` (70),
  `strength` (2).
- Body: a static staticWood housing, 70 x 140, labelled with the instance id.
- Direction: the art (`ws-fan`) faces left, so an unflipped fan blows left. A fixed fan uses `flip: true` to blow right. A
  kid-placed fan takes its direction from the socket variant `left` / `right`, and the variant wins over the param. Its tray
  `variants` are `["left", "right"]`, so a flip by a tap turns it to blow right.
- Air box: from the housing's front edge, `reach` px in the blow direction, and `halfHeight` px above and below the head line
  (`y - 25`).
- Mechanism (phase a, the existing `PartHandle.mechanism` hook): every ball (`engine/balls.ts`) whose centre is inside the air box
  gets a horizontal force of `mass x gravity.scale x strength` each step, which is a sideways acceleration of `strength` x gravity.
  Nothing happens during settle, and the fan emits no event: levels win through their existing bell sensor.

## The generic part view (`WorkshopLevelScene.ts`)

Every body of every unsocketed build part gets a view, except the kinds the scene already draws (`basket`, `ramp`). Kid-placed
parts keep their tray views. The view is the art `ws-<kind>` when the manifest has it, or otherwise a rounded placeholder card the
size of the body. A truthy `params.flip` mirrors the art. The rest poses come from a throwaway world built once at scene creation
with an empty placement. `restViews` puts the views back to those poses, and `syncViews` makes them follow their bodies'
position and angle during a run.

## Levels

| Level | Title (fr) | Sleeper | The kid places | Machine | Solution |
|---|---|---|---|---|---|
| L14 | Le ventilateur | Moustache | the fan (arrives blowing left) | chute over an open floor, bell at (850, 640) | fan → right |
| L15 | La rampe et le ventilateur | Bruno | a ramp (arrives ↙) and the fan (arrives blowing left) | chute, a low wall at x 620-650, bell behind it | ramp ↘, fan → right |
| L16 | Contre le vent | Moustache | a ramp (arrives ↘) and the fan (arrives blowing right) | a fixed fan (strength 1) launches the ball off a shelf, bell at (500, 640) | ramp ↙, fan ← left |

All three levels use `markerBand: advanced`, the `full-6` ladder (`full6-fail-plan`), sockets mode, the generic VO keys
(`l1-help`, `hint-look`, `hint-goal`, `win-bravo`), and `ws-fan` in `art.extras`. The fan socket uses the existing socket type
`spring` (a standing part on a strip marker). The difficulty grows: L14 needs 1 part and 1 flip, L15 needs 2 parts and 2 flips,
and in L16 the machine's own fan sets the ball moving and both parts must face the other way from L15.

## Art

`ws-fan.webp`, `ws-fan-body.webp` and `ws-fan-blades.webp` come from `grokker-art/objects/workshop-parts/final-styleA/`, are copied
to `public/art/mystery-egg/`, and are listed in `src/content/workshopAssets.json` (display 98x160, 98x160 and 80x80; the files are
2x) and in `WORKSHOP_ASSET_IDS`. Only `ws-fan` is drawn for now. The body and blades are there for a later spinning-blades view,
which the plan leaves out of scope (§4).

## Acceptance criteria

| AC | Criterion | Pass | Verified by | Test |
|---|---|---|---|---|
| AC-01 | `fan` is a registered kind; its body is the static housing at (x, y); the air box starts at the housing's front edge in the blow direction | 1 | unit | `workshop-engine.partsB.test.ts` |
| AC-02 | A ball inside the air box is pushed sideways in the blow direction, and harder with `strength`. The variant (socketed) or `flip` (fixed) sets the side. A ball behind the fan, beyond its reach or outside its band is not pushed. An unknown variant is an error | 1 | unit | `workshop-engine.partsB.test.ts` |
| AC-03 | Unsocketed non-basket/ramp parts are drawn by the generic part view (`ws-<kind>` or a placeholder card) and follow their bodies; L16's fixed fan shows | 1 | e2e | `workshop-l2-l4.spec.ts` journey (plays every level from its config solution) |
| AC-04 | L14, L15 and L16 each win with their official solution in 50/50 jittered runs and in the unjittered run; every wrong row (the fail plan) wins 0/50 and fails with `no-goal` | 1 | unit | `workshop-engine.partsB.test.ts` |
| AC-05 | The difficulty grows from L14 to L16 (tray parts 1, 2, 2; more wrong rows in L15 than L14; L16 adds a fixed machine fan) | 1 | unit | `workshop-engine.partsB.test.ts` |

Test titles carry `[parts-fan AC-xx]`.

## Changelog

- 2026-12-08: first version (plan PR 1/5).
