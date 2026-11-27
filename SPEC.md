# SPEC.md — Bank Shot (Rough Game Design Specification)

**Working Title:** Bank Shot  
**Lineage:** Combines *Echo Shot* + *Ricochet Kingdom*  
**Genre:** Geometry Ricochet Action / Puzzle-Shooter  
**Orientation:** Portrait (one-handed thumb drag-aim + tap-move)  
**Session Length:** 2–5 minutes per arena cluster  

---

## 1. The Hook

Direct shots are weak (1 DMG). **Banked shots deal 3×+ damage, paint new pinball bumpers onto the walls they strike, and solidify at the end of their path into permanent physical barriers.** You are simultaneously building a pinball death-trap and walling off enemies with your own spent magazine—then navigating the geometry you created.

---

## 2. Core Loop

1. **Enter Arena:** Start an authored room with a strict ammo budget (8–12 slugs) and 1–3 pre-placed wall angles/bumpers.
2. **Aim & Bank:** Drag to line up a bank shot.
   - **0 Banks (Direct Hit):** 1 DMG. Wastes precious ammo.
   - **1–2 Banks:** 3–6 DMG. Pierces soft targets.
   - **3+ Banks:** High multiplier + **paints the impact wall into a reactive bumper** that accelerates future shots.
3. **Solidify Geometry:** When a slug stops (or hits its bounce limit), it locks into the floor/wall as a **destructible physical beam/barrier**.
   - Enemies must path around your solidified slugs (allowing you to trap, funnel, or block chargers).
   - You can vault/bounce off your own solidified slugs to reach exits or new angles.
4. **Extract & Scavenge:** Clear the threat and reach the exit. You can pull up to `N` slugs back out of the walls to carry into the next room; the rest remain as arena history.

---

## 3. MVP Scope (Strict Cap)

- **12 Authored Rooms** across 3 mini-chapters + **1 Crown Boss** (immune to anything under a 5-bank shot).
- **2 Slug Types:**
  - *Standard Lead:* Banks up to 3 times, solidifies into a short blocker wall.
  - *Bumper Ink Slug:* Paints a high-energy pinball bumper on its first bounce and solidifies into a bouncy barrier.
- **3 Enemy Types:**
  - *Grunt:* Walks shortest path to player; blocked/funneled by solidified bullet walls.
  - *Front-Shield Knight:* Immune to 0-bank frontal shots; must be banked behind.
  - *Demolisher:* Slowly chews through your solidified bullet walls if trapped too long.

**Not in MVP:** Multiplayer 1v1, procedural endless maps, 50 gun skins, free-roam twin-stick movement while firing.

---

## 4. Monetization & Core Package Hooks

- `com.studio.core.billing`: Free Act 1 (12 rooms); one-time IAP for Full Campaign / Remove Ads.
- `com.studio.core.ads`: Optional rewarded ad on failure for "+2 Emergency Slugs" or between chapters. Never mid-room.
- `com.studio.core.playgames`: Leaderboards for "Highest Single-Shot Bank Chain" and "Fewest Slugs Used per Chapter".

---

## 5. Kill Criteria

1. **Direct-Shot Spam:** If players can beat rooms by firing straight at enemies without banking, set 0-bank damage to `0` (stagger only) on most enemies.
2. **Visual Junk:** If solidified bullets fill the screen with unreadable clutter, snap solidified slugs to a clean tile/hex lattice and cap magazine size at 8.
3. **Need a "Clear Bullets" Button:** If the player needs a button to delete their own bullet walls because they soft-locked themselves, allow shooting an existing slug-wall at a bank angle to shatter it into shrapnel.
