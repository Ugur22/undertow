# Undertow

**[Play Undertow in your browser](https://ugur22.github.io/undertow/)**

![Undertow title screen with Şahin and a fighter jet over Istanbul at sunset](screenshots/title.jpg)

*Two jets. One call sign.*

You fly as Şahin, a fictional Turkish pilot. Someone stole your flight codes from a tea tin, and an impostor is using them to slip past radar.

**Undertow** is a vertical shoot ’em up for the browser, built with TypeScript and Phaser 3. Chase the impostor from Istanbul to Lake Van, dodge guided missiles, and decide when to spend your one black hole.

## Play locally

Use Node.js 22.18+ and npm. From the project root, run

```sh
npm ci
npm run dev
```

Open the local URL Vite prints in the terminal. Choose **Campaign** to start over the Bosphorus or **Arcade** to chase a high score at Breakwater. Each mode saves its own credits and equipment in your browser.

### Preview a campaign landscape

With the dev server running, open [the Istanbul preview](http://localhost:5173/?landscape=istanbul). Replace `istanbul` with `cappadocia`, `antalya`, `amman`, `dubai` or `van` to inspect another route. Press Play or drag the timeline to fly past each landmark and into the boss encounter.

### Playtest a boss

Open [the Antalya boss playtest](http://localhost:5173/?playtest=antalya) on the dev server to watch the autopilot fight Riptide. Use any of the six place names from the landscape preview to jump to that boss. The playtest uses a temporary pilot and leaves your saved progress intact.

In the browser console, use `playtest.fly(false)` to take the controls. To inspect overdrive, run these commands while the boss is alive. Use `playtest.resume()` to continue afterward.

```js
playtest.freeze()
playtest.phase(3)
playtest.advance(0.5)
```

## Screenshots

| Lower Düden Falls · Antalya | Event Horizon · Dubai |
| --- | --- |
| ![Firing twin lasers past the waterfall and a çay pickup](screenshots/antalya.jpg) | ![A black hole pulling enemy jets into orbit over Dubai](screenshots/event-horizon.jpg) |
| **Kestrel · Cappadocia** | **Karahan’s shop** |
| ![Kestrel arrives above the rock formations and balloons of Cappadocia](screenshots/kestrel.jpg) | ![Karahan’s shop showing the Turkish radio monitor, eight weapons, nuke stock and the Event Horizon unlock](screenshots/shop.jpg) |

## Campaign

Karahan briefs you over the radio in Turkish before each mission and meets you back in the hangar. Each boss changes tactics at half hull and enters overdrive at quarter hull.

| Mission | Boss | What to watch for |
| --- | --- | --- |
| Istanbul | Gatekeeper | Fire through the open gate. When his nose glows red, leave his firing lane. On the approach, staying near the top of the screen draws a mortar strike. |
| Cappadocia | Kestrel | The marked path shows where he’ll fly and leave a burning trail. Dodge the run, then fire when he stops at the top. |
| Antalya | Riptide | The current carries your jet and his shots sideways. Steer for the gap in each volley. If you stay directly below him, **BREAK AWAY** warns of a three-shot counterattack. |
| Amman | Sandstorm | Duck behind a Citadel column between bursts. Mortars can reach behind cover, so leave the marked impact ring and move away from a glowing column before it falls. |
| Dubai | Nightfall | Fly through cyan links to cut them and avoid live red links. The HUD counts each cut. When it reads **SHIELD DOWN · FIRE**, attack before the links return. |
| Van | Echo | Echo aims at you while recording, then opens his core as his shots retrace their paths. Fire on **REWIND · FIRE**, watch for rounds returning from below, and follow him to the other side for the next recording. |

- **Try a new weapon.** Bank left or right to aim your Wingman Drones, or keep firing to launch Swarm Micro-Missiles at up to five targets. Karahan pays 80% of the shop price for guns and unused nukes. The same rate applies to trade-ins.
- **Stock up on nukes.** A new campaign starts with one nuke. Buy more in the shop and carry up to five. Fire two within one second for a Hyper Blast. Unused nukes carry over between flights.
- **Unlock Event Horizon.** Once per flight, pull enemies and incoming shots into a black hole. Bosses resist the pull but take damage when it collapses.
- **Grab the çay.** Pepe restores up to 25 hull points or adds armor at full health. Şahin portraits give credits and a gold S gives you an extra life.

## Controls

With a mouse or touchscreen, hold and drag to steer and fire. Tap the equipped weapon to cycle through your loadout. Use the on-screen buttons for special abilities.

The in-game flight manual opens to **Flight controls**. Choose **Advanced systems** for weapon abilities, supplies and pickups.

| Action | Input |
| --- | --- |
| Move | WASD or arrow keys |
| Fire | Space or Z |
| Cycle weapons | Q / E or right-click |
| Select weapon | 1–8 |
| Launch a nuke | X or Shift |
| Event Horizon | H |
| Laser Surge | C |
| Pause | Esc or P |
| Toggle sound | M |
| Toggle fullscreen | F |

PlayStation (or any standard) controllers work over Bluetooth or USB: left stick or d-pad to move, ✕ or R2 to fire, ○ nuke, □ Laser Surge, △ Event Horizon, L1 / R1 cycle weapons, Options to pause. In menus, d-pad or stick moves the focus, ✕ confirms and ○ goes back.

Laser Surge fires both lasers for ten seconds, once per flight. In Campaign, own both the double laser and tracking laser to unlock it.

## Build and test

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check and build the game into `dist/` |
| `npm run preview` | Serve the production build locally |
| `node --test combat.test.mjs landscape.test.mjs` | Test combat, purchases, saves, campaign progression and scenery |
| `CAMPAIGN_BALANCE=1 node --test combat.test.mjs` | Also simulate 60 flights per mission, 20 at each of three reaction speeds |
