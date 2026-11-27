# CONTEXT.md — Bank Shot (Vibe Coding Build Context)

> **Read First:** `../../AGENTS.md`, `../../SOUL.md`, and `./SPEC.md`.
> **Formula:** Combines *Echo Shot* ("bullets never despawn; they become world geometry") + *Ricochet Kingdom* ("billiards + bullets; banked shots deal massive damage and paint new bumpers").

---

## 1. Vibe & Feel Target

- **Elevator Experience:** Arcade pinball meets tactical geometry shooter. Every shot is a commitment: direct hits tickle (1 DMG), but banking off walls multiplies damage (3×, 5×, 8×), paints reactive bumpers onto surfaces, and solidifies the bullet's final resting place into a physical beam/wall that alters the arena.
- **Visual & Audio Juice:**
  - Crisp trajectory preview line (shows first bank; upgrades/skill show multi-bank).
  - Pitch-ascending chime on each consecutive wall bounce (`C4 -> E4 -> G4 -> C5` + screen shake on 3+ bank hit).
  - High-contrast neon/arcade or clean architectural palette so persistent bullet-walls and painted bumpers never turn into unreadable clutter.

---

## 2. Core Technical Modules (`Studio.Games.BankShot`)

When Claude fleshes out and builds this game in Unity 6, structure code into:

1. **`BankShot.Core` (Pure C#, Deterministic 2D Raycast/Segment Math):**
   - `ArenaGrid` / `ArenaGeometry`: Holds static walls, dynamic **Painted Bumpers** (created on 3rd+ bank), and **Solidified Slugs** (persistent destructible beams/pillars left where bullets stop).
   - `ShotSimulator`: Deterministic 2D reflection solver. Calculates bounce points, bank count, damage multiplier (`1` for 0 banks, `3 * bankCount` for `1+` banks), bumper spawning, and final slug placement.
   - `EnemyAgent`: Simple deterministic state behaviors:
     - *Chasers* that path around your solidified bullet-walls (letting you cage or funnel them).
     - *Shielded Elites* that are 100% immune to direct (0-bank) shots.
     - *Crown Bosses* that only take damage from a 5-bank combo.
   - `AmmoEconomy`: Strict magazine cap per room (8–12 slugs). No "clear bullets" button—you must live inside the geometry you fired, and may recover/carry over up to `N` slugs at the exit door.

2. **`BankShot.View` (Unity 6 2D URP Presentation):**
   - **One-Thumb Drag-Aim & Release:** Touch drag pulls back a slingshot/cue aiming line; holding steady triggers slight slow-mo; releasing fires. Optional tap-dash between cover/platforms created by your own solidified bullets.
   - Connects to `Studio.Core.Foundation` (`IAudioService` for bounce pitch scaling, `ISaveService` for room stars/unlocks, `IAdsService` / `IBillingService` between level packs).

---

## 3. Claude Expansion Checklist

When expanding `SPEC.md` into a full implementation plan and code:
- [ ] Define the exact 2D collision/reflection math and how solidified bullet segments snap or orient so they form usable walls/cages rather than random pixel noise.
- [ ] Specify the 5 initial enemy archetypes and 15 authored MVP puzzle-action rooms.
- [ ] Define the scoring/star system (Bank Chain Multiplier, Leftover Ammo recovered, Collateral efficiency).
- [ ] Write NUnit EditMode tests for `ShotSimulator` (0-bank vs 3-bank damage, bumper paint trigger, slug wall insertion).
