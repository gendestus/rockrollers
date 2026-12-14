# Downhill Disaster
## Game Design Document — v0.1

**Status:** Initial concept / prototype specification  
**Working title:** Downhill Disaster  
**Genre:** 2D physics arcade / destruction sandbox  
**Target:** Desktop and mobile web  
**Session length:** 30–60 seconds per run  
**Business model:** Out of scope

## 1. High concept

A giant boulder sits precariously at the top of a mountain. The player gives it one well-aimed shove and watches a peaceful cartoon landscape turn into a ridiculous chain reaction. Trees snap, cottages collapse into confetti-like debris, and objects fly everywhere. At the mountain's base, a ramp launches the boulder toward a smug flying boss worth a huge score bonus — provided the boulder actually hits it.

**Pitch:** One shove. One mountain. Maximum mayhem.

The game is about setting up a satisfying physics experiment, watching the result, and immediately wanting to try again. The player is rewarded for both destruction and learning how the terrain affects momentum.

## 2. Design pillars

- **Simple input, surprising results:** One aimed launch is enough to play. The simulation produces the rest.
- **Momentum matters:** Speed, bounce, terrain and impacts determine the route and final jump.
- **Destruction is the reward:** Every collision should feel funny and satisfying, even when the run goes poorly.
- **The boss is earned:** A real physical collision is required. No guaranteed hit, invisible aim correction, or scripted success.
- **Instant replayability:** Restart in one action without menus, loading screens or resource costs.

## 3. Core gameplay loop

1. Inspect the mountain from the starting position.
2. Drag backward from the boulder to set launch direction and power; release to apply a single impulse.
3. Follow the boulder as it rolls, bounces and destroys objects, earning points and combos.
4. Reach the ramp if the trajectory and momentum allow it.
5. Fly toward the moving boss; collide with it or miss naturally.
6. View the score breakdown and personal best, then retry immediately.

The initial version has no mid-run steering, braking, jumping or power-ups. This is a launch-and-watch arcade game, not a platformer. Small aim changes should produce meaningful but understandable differences. Gravity alone may be enough to roll downhill after a weak launch.

## 4. Controls and camera

| Action | Desktop | Mobile |
|---|---|---|
| Aim and power | Click and drag backward from boulder | Touch and drag backward |
| Launch | Release mouse | Lift finger |
| Restart | R or Retry button | Retry button |
| Pause | Escape / pause button | Pause button |

The aim indicator shows direction and normalized power, plus a short local trajectory preview if useful; it never predicts the entire mountain or the final boss jump. Aim and maximum power are clamped. After launch, the camera smoothly follows the boulder, looks ahead based on horizontal velocity, and zooms out modestly near the ramp to reveal the boss and landing area. Camera movement does not influence physics. The HUD remains readable at all times.

## 5. Mountain and level design

Build one hand-authored side-view mountain that descends from left to right. Use a continuous terrain profile with visible silhouettes and clearly distinguishable collision surfaces. The boulder can bounce above the ground and take different paths through elevated and low targets.

| Section | Purpose | Features |
|---|---|---|
| Summit | Launch tutorial | Boulder, aim space, shallow descent |
| Pine forest | Early satisfaction | Closely spaced trees and shrubs, gentle bumps |
| Village | Main scoring opportunity | Cottages, fences, barrels, rooftops and a steeper slope |
| Rocky runout | Momentum management | Uneven terrain, a small dip, optional airborne route |
| Grand ramp | Final skill test | Curved launch surface and visible boss flight lane |
| Landing meadow | Resolve run | Safe empty space and out-of-bounds boundary |

The course should reward different trajectories, not simply maximum launch power. A fast boulder may skip objects or overshoot the boss; a slower one may destroy more targets but fail to reach the boss's altitude. Ensure weak launches can still create entertaining short runs, and that the level supports both repeatable boss hits and clear misses.

## 6. Boulder and physics

Use a dynamic circular rigid body with rotation, gravity, friction, restitution, mass and an initial impulse. Terrain and ramp are static colliders. The boulder does not grow during a run in the MVP. Its motion is entirely simulated after release. Avoid invisible acceleration, speed boosts or scripted boss impacts; use terrain, mass ratios and material properties to achieve the desired arcade feel.

- Use a fixed simulation step (initial target 1/60 second), with substeps or swept collision checks for high-speed contacts as necessary.
- Keep the boulder much heavier than small destructible targets so trees and fences do not routinely halt the run. Larger structures should cost noticeable momentum.
- Break targets only when a qualifying contact exceeds their impact threshold. Calculate impact from pre-collision relative velocity along the contact normal or a suitable physics impulse metric. Never award points for merely resting against a target.
- Award each original target once per run, even if it has multiple colliders or receives repeated collision events. Debris is cosmetic and non-scoring in the MVP.
- Use low-cost cosmetic debris particles or a capped pool of short-lived physical fragments. Prevent debris from routinely trapping the boulder.
- End a run on sustained low speed (suggested: 3 seconds below 5% of maximum launch speed), out-of-bounds travel, or a 90-second safety timeout. Do not trigger the low-speed rule during a normal airborne arc.

## 7. Destruction catalogue and scoring

Initial tuning values; subject to playtesting.

| Target | Base points | Visual payoff |
|---|---:|---|
| Shrub | 5 | Leaves burst outward |
| Fence segment | 10 | Planks pop like matchsticks |
| Pine tree | 25 | Trunk snaps; treetop spins away |
| Barrel | 35 | Cartoon starburst and bouncing lid |
| Cottage | 100 | Roof launches upward; walls burst into chunks |
| Large barn | 200 | Structure crumples into a huge dust cloud |
| Flying boss | 1,000 | Comical impact, spinout and giant score pop-up |

**Combo rule:** Consecutive unique scenery destructions within 1.5 seconds build a chain. Hits 1–2: ×1; 3–5: ×1.5; 6–9: ×2; 10+: ×3. Apply the multiplier to the current target only and round to the nearest integer. The combo resets when the time window expires. The boss is always a fixed 1,000 points, outside the scenery combo. Use no negative score for a miss.

**Score = sum of rounded, combo-adjusted scenery awards + boss bonus.** A results screen separates base destruction points, combo bonus and boss bonus. The first level should initially aim for roughly 500–1,500 scenery points on a good run before the boss bonus; adjust target density and values after playtesting.

## 8. Flying boss encounter

**Working concept: Baron Blimp**, an oversized cartoon flying machine with an expressive face, a spinning propeller, and a pilot who becomes visibly alarmed as the boulder approaches. The boss is a bonus target, not a conventional combat encounter or a mandatory objective.

The boss patrols a short, predictable horizontal lane above and beyond the ramp. Its motion is seeded or otherwise repeatable from run start. The ramp converts the boulder's actual approach velocity into an airborne trajectory through normal physics. The boss collision volume matches the visible body reasonably closely. Use swept collision checks where required; a valid hit must be an actual overlap or continuous contact between the boulder and boss.

- **Hit:** Award 1,000 points once; play a brief squash, spinning retreat and oversized celebration. The boulder continues its physical trajectory. No health bar or second attack.
- **Undershoot:** Boulder passes beneath the boss and lands in the meadow.
- **Overshoot:** Boulder travels over or past the boss.
- **Timing miss:** Boulder and boss cross the same area at different moments.
- **Ramp failure:** Boulder never reaches the ramp or approaches too slowly to make a useful jump.

All outcomes are valid. The player receives their scenery score regardless. Provide a clear hit or miss message once the outcome is known. Boss hit detection and score must not be tied to a cinematic animation, preselected landing target, or invisible catch zone.

## 9. Art, effects and sound

Use a bright illustrated cartoon style: chunky silhouettes, rounded shapes, bold outlines, saturated greens and warm earth tones, layered parallax mountains, fluffy clouds, and an absurdly round boulder. Cottages and trees should look friendly and toy-like. Destruction is slapstick, with no visible injuries or realistic gore.

Give the boulder a rolling texture so spin is readable. Use exaggerated dust clouds, flying roof tiles, comic-book impact words, squash-and-stretch on breakable objects, brief screen shake and short visual impact pauses for major hits. A visual impact pause should not silently change the final physics trajectory. Boss hits get a distinct sound and celebration; ordinary targets use varied wooden cracks, pops and crashes. Include mute, reduced shake and reduced flashes settings. Keep large effects from obscuring the boulder or ramp.

## 10. Interface

**Start:** Game title, Play button and a one-line instruction. The first run may start directly in the aiming state.

**In-run HUD:** Top-left current score and personal best; top-center combo indicator; top-right pause and mute; bottom launch power indicator while aiming. Show floating point awards at impact locations. A subtle boss indicator appears near the final section.

**Results:** Total score, destruction points, combo bonus, boss bonus, best score, number of objects destroyed, and a large Retry button. Display a celebratory personal-best marker only when earned. Store best score locally. Avoid mandatory transitions or long unskippable result animations.

## 11. Technical approach

**Recommendation:** Browser-first using HTML/CSS, JavaScript (or TypeScript), Canvas 2D and a rigid-body physics library such as Matter.js. The game needs a handful of simple bodies, terrain, sprite animation and particles, not a full 3D engine. Use Unity 2D instead if the prototype evolves into a 3D game or requires a more advanced editor-driven asset pipeline.

Separate input, simulation, rendering, scoring and UI. Suggested modules: Game, Level, PhysicsWorld, Boulder, Destructible, Boss, ScoreSystem, Camera, Effects, Audio and HUD. Keep level geometry and target data in a configuration file; store tuning parameters separately from simulation code. Run physics with fixed time steps and render with requestAnimationFrame. Pause simulation when the page is hidden or paused; clear the accumulator when resuming. Reset bodies, counters, boss timing, effects and random seed on retry. Use a stable logical world coordinate system independent of screen size; target landscape first while supporting touch and responsive scaling.

Prototype physics with placeholder geometry before investing in art. Test frame-rate independence and high-speed collision behavior explicitly; browser physics libraries may need extra collision handling at extreme speeds. The choice of library is provisional, not a requirement.

## 12. MVP scope and implementation order

1. **Physics greybox:** One boulder, input, terrain, camera, reset and a visible ramp. Validate that changing aim/power changes the route and ramp launch.
2. **Destruction and scoring:** Add trees, cottages and other targets, thresholds, unique scoring, combo tracking and basic effects.
3. **Boss:** Add predictable patrol, physical hit/miss detection, bonus and outcome messaging. Tune ramp and course together.
4. **Presentation:** Replace placeholders with cartoon sprites, parallax, particles, sound and responsive HUD; add local best score.
5. **Playtest and polish:** Tune performance, readability, aim sensitivity, score balance and retry speed on desktop and mobile.

**Not in MVP:** Multiple mountains, upgrades, unlockable boulders, procedural terrain, multiplayer, online leaderboards, mid-run controls, monetization and destructible terrain. Consider these only after the one-mountain loop is satisfying.

## 13. Prototype acceptance criteria

- Mouse and touch can launch a boulder, and aim/power materially affect the trajectory.
- The boulder rolls, rotates, bounces and launches from the ramp without scripted movement.
- At least four destructible scenery types work, each scoring at most once per run.
- The combo system visibly increases awards and resets after its window expires.
- At least one reproducible input hits the boss, and at least one reproducible input reaches the ramp and misses it; the test is based on actual collision geometry.
- The boss bonus is awarded once on a hit and never on a miss.
- A stopped or out-of-bounds boulder ends the run, and Retry resets all gameplay state without reloading the page.
- The same launch and initial conditions yield materially consistent outcomes at different display refresh rates; no high-speed tunneling in representative test runs.
- The prototype targets smooth 60 FPS on a typical desktop browser, with practical effects limits for mobile.

## 14. Open design decisions

The name, boss identity, launch-only controls, scoring values, combo window and visual style details are working proposals, not final commitments. The first playtest should answer whether the single shove offers enough agency, whether the ramp is too forgiving or too demanding, and whether the boss bonus encourages replay without making scenery destruction feel irrelevant. Add optional limited mid-run influence only if the launch-only loop proves too passive.
