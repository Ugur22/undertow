import type { Pilot, Stage } from './campaign'

type Point = { x: number; y: number }
export type Loadout = 'slug' | 'salvo' | 'laser' | 'spread' | 'drones' | 'tracker' | 'eclipse' | 'swarm'
export type HostileWeapon = 'orb' | 'bullet' | 'sabot' | 'energy' | 'dumbfire' | 'missile' | 'plasma' | 'pulse'
export type RailTint = 'crimson' | 'cyan' | 'amber' | 'violet' | 'jade'
export type Input = { dx: number; dy: number; fire: boolean; bomb: boolean; horizon?: boolean }
type Projectile = Point & { vx: number; vy: number }
type SwarmShot = Projectile & { kind: 'swarm'; target: Enemy; age: number; fan: number }
type Round = Projectile & {
  kind: 'slug' | 'salvo' | 'spread' | 'droneBolt' | 'orb'
  guidance?: number
  // A lobbed shell flies over barriers and the jet, then bursts where it lands when its fuse runs out.
  lobbed?: boolean
  fuse?: number
  flight?: number
  land?: Point
  weapon?: HostileWeapon
  accel?: number
  maxSpeed?: number
  // Seconds since Echo recorded this round; it runs back to zero during a rewind.
  tape?: number
}
export type Shot = Round | SwarmShot
export type Well = Point & { age: number }
type Beam = { offset: number; to?: Point; stop?: number; life: number }
// Barriers are axis-aligned boxes (half extents) that stop rounds from both sides; lobbed shells pass over them.
export type Barrier = Point & { w: number; h: number; style: 'shutter' | 'column'; doomed?: number }
// Sandstorm's Citadel: four columns shelter the jet from his curtain fire until he brings them down.
export const columnRow = 440
export const columnSites = [84, 188, 292, 396]
export const mortarRadius = 34
// Gatekeeper's Toll Gate: six steel shutters span the strait, and only the open lanes let rounds through.
export const gateRow = 300
export const gateLanes = 6
export const laneWidth = 480 / gateLanes
export const laneX = (lane: number) => (lane + .5) * laneWidth
// Kestrel's Afterburner runs: each pass is a fixed path from one perch to the other, laid down as a burning fuse.
export type Run = { kind: 'stoop' | 'weave' | 'lasso'; at: number; time: number; from: Point; to: Point; via: Point }
export const runAim = .8
export const perchY = 118
// Wide enough that the middle of the loop is a real refuge from both the hull and the trail.
export const lassoRadius = 120
// Mid-run Kestrel flies nose-first, so contact is a circle in screen pixels instead of the level-flight box.
export const runContact = 60
export function runPoint({ kind, from, to, via }: Run, u: number): Point {
  if (kind === 'stoop') {
    const cx = 2 * via.x - (from.x + to.x) / 2, cy = 2 * via.y - (from.y + to.y) / 2
    const a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u
    return { x: a * from.x + b * cx + c * to.x, y: a * from.y + b * cy + c * to.y }
  }
  if (kind === 'weave') {
    const dip = Math.sin(Math.PI * u)
    return { x: from.x + (to.x - from.x) * u + 110 * Math.sin(3 * Math.PI * u) * dip, y: from.y + (via.y - from.y) * dip }
  }
  // Lasso: drop onto a ring around where the jet was, loop it once, then climb back to the far perch.
  const r = lassoRadius, top = { x: via.x, y: via.y - r }
  if (u < .2) {
    const k = u / .2
    return { x: from.x + (top.x - from.x) * k, y: from.y + (top.y - from.y) * k }
  }
  if (u < .85) {
    const angle = (u - .2) / .65 * Math.PI * 2
    return { x: via.x + Math.sin(angle) * r, y: via.y - Math.cos(angle) * r }
  }
  const k = (u - .85) / .15
  return { x: top.x + (to.x - top.x) * k, y: top.y + (to.y - top.y) * k }
}
// Which way Kestrel's nose points mid-run, in screen space: 0 is level flight, facing down the screen.
export function runHeading(run: Run, age: number) {
  const eased = (v: number) => v * v * (3 - 2 * v)
  const u = Math.max(0, Math.min(.99, (age - run.at) / run.time))
  const a = runPoint(run, eased(u)), b = runPoint(run, eased(u + .01))
  return Math.atan2((b.y - a.y) * vertical, (b.x - a.x) * horizontal) - Math.PI / 2
}
// Riptide's Rip Current: the water below the waterline carries the jet and every hostile round sideways.
export const waterline = 260
export const bandSplit = 470
export const currentSpeed = 95
export const alignmentTime = 2
export const counterWarning = .65
export const channelWidth = 52
// An empty `next` announces the rip, which then holds for the rest of the fight.
export type Tide = { dirs: number[]; prev: number[]; next?: number[]; flip: number; shifted: number; rip: boolean; age: number }
// Nightfall's uplinks: he is shielded until the jet flies through every one, but a live (red) link is an armed rail.
export type Link = { anchor: Point; head: Point; cut?: boolean; rail?: Rail }
export type Uplink = { links: Link[]; raised: number; restore: number; nextLive: number; turn: number }
export const linkRise = .8
const linkAnchors = [[34, 446], [34, 240, 446], [34, 160, 320, 446]]
// Echo's tape: he records while armored, then plays it backwards with his core open. A cue's `at` is when its rail fired.
// `side` is the half of the lake he flies over; it flips with every new tape.
export type Tape = { side: number; t: number; rewinding: boolean; cues: { at: number; target: Point; gun: number; warning: number }[] }
export const tapeLength = 3.2
export const rewindRate = .8
export const rewindWarning = .6
// Gatekeeper always parks over the first open lane; overdrive opens a second one away from him.
export type TollGate = { open: number[]; next?: number[]; shift: number; warn: number; shifts: number; age: number }
export type Rail = {
  boss: Enemy
  target: Point
  gun: number
  countdown: number
  warning: number
  tint?: RailTint
  muzzleY?: number
  halfWidth?: number
  damage?: number
  // A free rail starts here instead of at a boss gun; a segment rail ends at its target instead of the screen edge.
  from?: Point
  segment?: boolean
  // Kestrel's contrail: a segment that burns as a fuse instead of charging like a beam.
  contrail?: boolean
}
type CombatEvent = Point & {
  kind: 'shoot' | 'hit' | 'explode' | 'hurt' | 'release' | 'link' | 'ignite' | 'bomb' | 'hyper' | 'repair' | 'armor' | 'rocket' | 'boss' | 'laser' | 'tracker' | 'lance' | 'charge' | 'rail' | 'credit' | 'life' | 'revive' | 'capture' | 'eclipse' | 'intercept' | 'drones' | 'swarm' | 'spread' | 'salvo' | 'horizon' | 'collapse' | 'pod' | 'blaster' | 'plasma' | 'enrage' | 'deflect' | 'mortar' | 'topple' | 'cut' | 'shatter' | 'rewind'
  target?: Kind
  value?: number
  implosion?: boolean
}

const fleet = {
  scout:  { w: 16, h: 15, hp: 3, reward: 10, delay: 1.45 },
  wing:   { w: 23, h: 18, hp: 9, reward: 25, delay: 1.2 },
  heli:   { w: 20, h: 30, hp: 13, reward: 35, delay: 1.35 },
  lancer: { w: 29, h: 33, hp: 30, reward: 60, delay: 2.1 },
  heavy:  { w: 31, h: 27, hp: 34, reward: 60, delay: 1.5 },
  turret: { w: 20, h: 20, hp: 18, reward: 40, delay: 1.75 },
  interceptor: { w: 17, h: 20, hp: 10, reward: 30, delay: 1.05 },
  skimmer: { w: 22, h: 16, hp: 13, reward: 40, delay: 1.2 },
  hunter: { w: 24, h: 25, hp: 21, reward: 50, delay: 1.6 },
  tug:    { w: 19, h: 14, hp: 16, reward: 40, delay: Infinity },
  boss:   { w: 95, h: 59, hp: 1150, reward: 500, delay: 2.2 },
}
const terrainTier: Record<Stage['terrain'], number> = { strait: 0, valley: 1, reef: 2, hills: 3, city: 4, lake: 5 }
type Kind = keyof typeof fleet
export const viewWidth = 600
export const viewHeight = 480
export const horizontal = viewWidth / 480
export const vertical = viewHeight / 640
const flightSpeed = 330
export const lanceOffset = 19.2
export const lanceDuration = .58
export const lanceWarning = .85
export const volleyWarning = .5
export const railHalfWidth = 15
export const railDuration = .32
export const railCharge = .3
export const surgeDuration = 10
export const eclipseDuration = 1.75
const eclipseCooldown = 1.5
export const eclipseRadius = 74
const laserInterval = 1 / 3
const trackerInterval = .3
export const swarmSize = 5
const swarmInterval = 1
const packSize = 25
export const horizonDuration = 3.2
export const horizonCore = 68
export const horizonBossDamage = 90
export function horizonScale(age: number) {
  const open = clamp(age / .65, 0, 1)
  const close = clamp((horizonDuration - age) / .42, 0, 1)
  return (1 - (1 - open) ** 3) * close ** 2
}

export const portraitReward = 50
const campaignRewardDivisor = 10
export const campaignPortraitReward = portraitReward / campaignRewardDivisor
export type CannonPlacement = 'inner' | 'wing'
const innerCannon = { x: 6.4, y: -20 }
const wingCannon = { x: 15.5, y: -11 }
const noseLaser = { x: 0, y: -28 }
const wingLaser = { x: 15.5, y: -17 }
const salvoMount = { x: 19, y: -14 }
const spreadMount = { x: 20, y: -6 }
const cannonCarry = .52
const lateralDrag = 6

export function cannonPlacement(loadout: Loadout, surging = false): CannonPlacement {
  if (surging || loadout === 'laser' || loadout === 'salvo' || loadout === 'swarm' || loadout === 'spread') return 'inner'
  return 'wing'
}
type Enemy = Point & {
  armored?: boolean
  run?: Run
  perch?: number
  runs?: number
  trail?: Point
  home?: Point
  sidestep?: number
  diveX?: number
  nextSpecial?: number
  specialCount?: number
  phase?: number
  rage?: number
  level?: number
  nextEscort?: number
  aligned?: number
  burstLeft?: number
  nextBurst?: number
  burstAim?: number
  kind: Kind; origin: number; age: number; hp: number; maxHp: number
  flash: number; windup: number; nextVolley: number; volleys: number
}
export function firingLances(enemy: Enemy) {
  return enemy.kind === 'lancer' && enemy.age >= enemy.nextVolley && enemy.age < enemy.nextVolley + lanceDuration
}

// The airframe stretches horizontally, so the gun heights stay in sprite pixels.
export function railPath({ boss, gun, target, countdown, muzzleY, halfWidth, from, segment }: Rail) {
  const width = halfWidth ?? railHalfWidth
  if (from) {
    const x = from.x * horizontal, y = from.y * vertical
    const dx = target.x * horizontal - x, dy = target.y * vertical - y
    const distance = Math.max(1, Math.hypot(dx, dy))
    const ux = dx / distance, uy = dy / distance
    const side = ux < 0 ? -x / ux : ux > 0 ? (viewWidth - x) / ux : Infinity
    const floor = uy < 0 ? -y / uy : uy > 0 ? (viewHeight - y) / uy : Infinity
    const reach = segment ? distance : Math.min(side, floor) + width
    return { x, y, ux, uy, length: countdown > 0 ? reach : reach * Math.min(1, -countdown / .06) }
  }
  const x = (boss.x + gun) * horizontal
  const y = boss.y * vertical + (muzzleY ?? (gun ? 31 : 54))
  const dx = target.x * horizontal - x
  // Limit inward shots so a close pass can't turn a wing gun through the nose.
  const dy = Math.max(1, Math.abs(dx) * .5, target.y * vertical - y)
  const distance = Math.hypot(dx, dy)
  const ux = dx / distance, uy = dy / distance
  const side = ux < 0 ? -x / ux : (viewWidth - x) / ux
  const reach = Math.min(side, (viewHeight - y) / uy) + width
  const length = countdown > 0 ? reach : reach * Math.min(1, -countdown / .06)
  return { x, y, ux, uy, length }
}

const approach = 2.4
const bossWave = { strait: 90, valley: 112, reef: 130, hills: 148, city: 168, lake: 158 } satisfies Record<Stage['terrain'], number>
export function bossArrival(terrain: Stage['terrain']) { return bossWave[terrain] + approach }
export const bossIntro = 2.35
export const gatekeeperArrival = bossArrival('strait')
export const scrollSpeed = 55

function mission(stage?: Stage) {
  const waves: { at: number; kind: Kind; x: number }[] = []
  function line(at: number, kind: Kind, xs: number[], interval = 0) {
    xs.forEach((x, i) => waves.push({ at: at + interval * i, kind, x }))
  }
  function arrow(at: number, x: number) {
    line(at, 'scout', [x])
    line(at + 0.32, 'scout', [x - 64, x + 64])
    line(at + 0.64, 'scout', [x - 128, x + 128])
  }
  function echelon(at: number, kind: Kind, start: number, step: number, count: number, interval = .34) {
    for (let i = 0; i < count; i++) waves.push({ at: at + i * interval, kind, x: start + i * step })
  }
  function pincer(at: number, kind: Kind, outer: number, inner: number, interval = .44) {
    line(at, kind, [outer, 480 - outer])
    line(at + interval, kind, [inner, 480 - inner])
  }
  function escort(at: number, core: Kind, x: number, flank: Kind, spread = 88, lag = .45) {
    line(at, core, [x])
    line(at + lag, flank, [clamp(x - spread, 56, 424), clamp(x + spread, 56, 424)])
  }
  function corridor(at: number, anchor: Kind, anchors: number[], chaser: Kind, chasers: number[], lag = 1.15) {
    line(at, anchor, anchors, .35)
    line(at + lag, chaser, chasers, .48)
  }

  if (stage) {
    switch (stage.terrain) {
      case 'strait':
        // Act I: Historic peninsula (0–28s)
        arrow(0, 240)
        echelon(3.6, 'scout', 80, 75, 5, .36)
        line(6.8, 'interceptor', [395])
        pincer(9.5, 'wing', 80, 170, .5)
        arrow(13, 175)
        line(15.5, 'interceptor', [85, 395], .65)
        escort(18.5, 'heli', 240, 'wing', 115, .45)
        echelon(22, 'scout', 410, -76, 5, .34)
        corridor(24.8, 'turret', [145, 335], 'interceptor', [240], 1)
        line(28, 'heli', [110, 370], .55)

        // Act II: Tanker Channel Blockade (31–58s)
        escort(31.5, 'heavy', 240, 'wing', 110, .45)
        line(35, 'interceptor', [390, 90, 240], .5)
        arrow(38, 305)
        corridor(41, 'turret', [100, 240, 380], 'wing', [165, 315], .9)
        echelon(45, 'scout', 70, 68, 6, .3)
        line(48, 'interceptor', [105, 375], .48)
        escort(51, 'heavy', 160, 'wing', 80, .45)
        escort(54.5, 'heli', 320, 'wing', 80, .4)
        line(57.5, 'interceptor', [240, 90, 390], .5)

        // Act III: Asian coastline (60–84s)
        pincer(60.5, 'wing', 75, 175, .42)
        escort(64, 'heavy', 165, 'heli', 95, .48)
        arrow(68, 300)
        corridor(70.5, 'turret', [105, 240, 375], 'interceptor', [85, 395, 240], .85)
        echelon(74.5, 'scout', 405, -66, 6, .28)
        line(77.8, 'heavy', [150, 330], .7)
        line(81.2, 'interceptor', [385, 95, 240], .5)
        pincer(84, 'wing', 85, 180, .4)
        line(bossWave.strait, 'boss', [240])
        break

      case 'valley':
        // Act I: Balloon Slalom & Uçhisar Approach (0–36s)
        line(0, 'heli', [90, 390], .7)
        arrow(2.4, 175)
        line(5, 'skimmer', [240, 355], .6)
        pincer(8.2, 'wing', 80, 180, .48)
        line(11.5, 'interceptor', [70, 410], .55)
        echelon(14.2, 'scout', 65, 70, 6, .32)
        escort(17.5, 'heli', 240, 'skimmer', 110, .45)
        arrow(21, 305)
        line(23.8, 'interceptor', [385, 95], .55)
        pincer(27, 'skimmer', 95, 185, .5)
        escort(30.5, 'heavy', 240, 'scout', 95, .45)
        corridor(34, 'turret', [125, 355], 'interceptor', [240], 1)

        // Act II: Canyon Crosswinds (38–74s)
        echelon(38, 'wing', 395, -78, 5, .38)
        line(41.8, 'skimmer', [135, 240, 345], .48)
        arrow(45, 240)
        line(47.2, 'interceptor', [90, 390], .52)
        escort(50, 'heavy', 160, 'wing', 78, .42)
        echelon(53.8, 'scout', 415, -68, 6, .3)
        escort(57, 'heavy', 320, 'skimmer', 82, .45)
        line(60.8, 'heli', [85, 240, 395], .6)
        line(64.5, 'interceptor', [400, 80], .52)
        corridor(67.5, 'turret', [110, 370], 'skimmer', [175, 305], .95)
        pincer(71.5, 'wing', 75, 170, .44)

        // Act III: Hidden Cargo Convoy (75–105s)
        arrow(75, 175)
        escort(77.5, 'heavy', 155, 'scout', 75, .4)
        line(81, 'skimmer', [120, 360], .5)
        arrow(84, 305)
        line(86.5, 'interceptor', [85, 395], .5)
        escort(89.5, 'heavy', 240, 'skimmer', 92, .45)
        line(93.5, 'heli', [100, 380], .55)
        corridor(96.5, 'turret', [130, 350], 'interceptor', [240], 1)
        pincer(100, 'skimmer', 90, 180, .46)
        escort(103.5, 'heavy', 240, 'wing', 95, .45)
        line(bossWave.valley, 'boss', [240])
        break

      case 'reef':
        // Act I: Coastal Batteries & Seeker Lock (0–42s)
        line(0, 'turret', [155, 325], .55)
        echelon(2, 'scout', 420, -72, 6, .32)
        line(4.5, 'hunter', [240])
        escort(7.5, 'heavy', 335, 'wing', 85, .42)
        line(11, 'interceptor', [70, 410], .5)
        arrow(13.5, 175)
        corridor(16.5, 'turret', [90, 240, 390], 'skimmer', [155, 325], .95)
        line(20.5, 'hunter', [110, 370], .75)
        pincer(24, 'wing', 75, 175, .4)
        escort(27.5, 'heavy', 145, 'heli', 85, .45)
        echelon(31, 'skimmer', 95, 96, 4, .38)
        corridor(35, 'lancer', [240], 'hunter', [95, 385], 1.1)
        line(39, 'interceptor', [395, 85], .45)

        // Act II: Twin-Callsign Chase (43–86s)
        line(43, 'turret', [80, 186, 294, 400], .48)
        escort(46.5, 'heavy', 240, 'skimmer', 120, .4)
        line(50, 'hunter', [240])
        line(51.2, 'interceptor', [75, 405], .45)
        echelon(54.5, 'scout', 60, 72, 6, .26)
        corridor(57.5, 'lancer', [145, 335], 'skimmer', [240], 1)
        pincer(61.5, 'wing', 70, 165, .38)
        line(65, 'heavy', [130, 350], .8)
        line(68, 'hunter', [85, 395], .65)
        corridor(72, 'turret', [390, 290, 190, 90], 'interceptor', [150, 330], 1)
        escort(77, 'lancer', 240, 'heli', 130, .45)
        pincer(81, 'skimmer', 85, 185, .4)

        // Act III: Deep-Reef Wall (87–123s)
        line(85.5, 'lancer', [105, 240, 375], .55)
        line(89, 'hunter', [135, 345], .6)
        echelon(92.5, 'wing', 80, 80, 5, .32)
        escort(96, 'heavy', 145, 'skimmer', 85, .4)
        escort(99.5, 'heavy', 335, 'interceptor', 85, .4)
        corridor(103.5, 'turret', [95, 240, 385], 'hunter', [240], .9)
        arrow(107.5, 175)
        arrow(109, 305)
        corridor(112, 'lancer', [155, 325], 'interceptor', [75, 405], .95)
        line(116.5, 'heavy', [140, 340], .7)
        line(119.5, 'hunter', [240])
        line(121, 'skimmer', [110, 370])
        line(bossWave.reef, 'boss', [240])
        break

      case 'hills':
        line(0, 'lancer', [165, 315], .5)
        arrow(1.5, 240)
        line(4.5, 'skimmer', [130, 350], .45)
        line(7.5, 'heli', [75, 405])
        escort(10.5, 'heavy', 125, 'wing', 70, .4)
        escort(13.5, 'heavy', 355, 'interceptor', 75, .4)
        line(17, 'hunter', [240])
        line(19.5, 'lancer', [95, 240, 385], .5)
        echelon(23, 'scout', 430, -70, 6, .27)
        pincer(26, 'wing', 75, 180, .42)
        corridor(29.5, 'lancer', [130, 350], 'hunter', [240], 1)
        line(33.5, 'interceptor', [85, 395, 240], .45)
        escort(37, 'heavy', 240, 'skimmer', 125, .4)
        arrow(40.5, 175)
        arrow(42, 305)
        line(45, 'lancer', [105, 240, 375], .48)

        // Act II: Transmitter Fortress (49–98s)
        corridor(49.5, 'turret', [85, 190, 290, 395], 'hunter', [135, 345], 1)
        echelon(54, 'skimmer', 85, 103, 4, .35)
        line(57.5, 'heavy', [140, 340], .7)
        line(60.5, 'interceptor', [65, 415], .45)
        corridor(63.5, 'lancer', [110, 370], 'lancer', [200, 280], 1.4)
        pincer(68, 'wing', 70, 170, .36)
        line(71.5, 'hunter', [90, 240, 390], .6)
        escort(75.5, 'heavy', 240, 'heli', 130, .45)
        echelon(79, 'scout', 55, 75, 6, .26)
        corridor(82, 'turret', [115, 240, 365], 'interceptor', [80, 400], .9)
        escort(86.5, 'lancer', 155, 'skimmer', 85, .4)
        escort(90, 'lancer', 325, 'hunter', 85, .4)
        pincer(94, 'interceptor', 75, 175, .4)

        // Act III: Sandstorm Elite Guard (99–141s)
        line(98.5, 'heavy', [125, 355], .65)
        line(101, 'hunter', [175, 305], .5)
        line(104.5, 'lancer', [90, 240, 390], .45)
        echelon(108, 'wing', 405, -82, 5, .3)
        line(111.5, 'interceptor', [70, 410, 155, 325], .38)
        corridor(115.5, 'turret', [80, 400, 175, 305], 'skimmer', [120, 240, 360], .95)
        escort(120.5, 'heavy', 240, 'hunter', 130, .45)
        corridor(124.5, 'lancer', [135, 345], 'interceptor', [240, 85, 395], .9)
        line(129, 'heli', [80, 240, 400], .45)
        line(132.5, 'heavy', [135, 345], .6)
        line(135.5, 'lancer', [240])
        pincer(138, 'skimmer', 85, 185, .38)
        line(bossWave.hills, 'boss', [240])
        break

      case 'city':
        // Act I: Seafront Air-Defense Grid (0–54s)
        arrow(0, 175)
        arrow(1, 305)
        line(3, 'turret', [70, 240, 410], .5)
        line(5.5, 'heavy', [130, 350], .5)
        line(8, 'interceptor', [240, 85], .48)
        pincer(11, 'wing', 70, 170, .36)
        corridor(14, 'lancer', [120, 360], 'hunter', [65, 415], .9)
        echelon(18, 'scout', 55, 75, 6, .26)
        escort(21, 'heavy', 240, 'skimmer', 115, .4)
        pincer(24.5, 'wing', 70, 170, .32)
        corridor(27.5, 'turret', [105, 375], 'heli', [180, 300], .8)
        line(31, 'heavy', [240])
        line(32, 'hunter', [130, 350], .6)
        line(35.5, 'lancer', [90, 240, 390], .48)
        line(39, 'interceptor', [95, 385, 240], .42)
        escort(42.5, 'heavy', 145, 'skimmer', 85, .38)
        escort(46, 'heavy', 335, 'hunter', 85, .38)
        pincer(50, 'wing', 68, 160, .34)

        // Act II: Palm Jumeirah Causeway (55–112s)
        line(54.5, 'turret', [395, 240, 85], .55)
        escort(58, 'heavy', 240, 'lancer', 125, .5)
        line(62, 'heli', [90, 390], .5)
        line(65, 'hunter', [85, 395], .6)
        line(68.5, 'interceptor', [395, 85, 240], .42)
        echelon(72, 'skimmer', 90, 100, 4, .36)
        corridor(75.5, 'lancer', [155, 325], 'hunter', [240], .95)
        line(79.5, 'heavy', [140, 340], .65)
        echelon(83, 'scout', 425, -74, 6, .28)
        corridor(86.5, 'turret', [95, 240, 385], 'interceptor', [135, 345], .95)
        pincer(90.5, 'skimmer', 80, 180, .4)
        line(94, 'lancer', [115, 365], .5)
        escort(97.5, 'heavy', 155, 'hunter', 95, .45)
        escort(101.5, 'heavy', 325, 'heli', 95, .45)
        pincer(105, 'wing', 70, 165, .36)
        line(108.5, 'interceptor', [80, 400], .45)

        // Act III: Nightfall Autonomous Squadron (113–160s)
        corridor(113, 'lancer', [140, 340], 'hunter', [240], .95)
        line(117.5, 'heavy', [135, 345], .6)
        pincer(121, 'skimmer', 80, 180, .4)
        line(124.5, 'turret', [80, 240, 400], .55)
        line(128, 'hunter', [115, 365], .6)
        line(131.5, 'interceptor', [75, 405, 240], .42)
        escort(135.5, 'heavy', 240, 'lancer', 130, .5)
        line(139.5, 'heli', [95, 240, 385], .45)
        echelon(143, 'wing', 75, 82, 5, .32)
        corridor(146.5, 'turret', [105, 375], 'hunter', [145, 335], .9)
        line(150.5, 'lancer', [135, 345], .5)
        line(154, 'heavy', [240])
        line(156.5, 'interceptor', [85, 395], .42)
        pincer(159.5, 'skimmer', 95, 185, .4)
        line(bossWave.city, 'boss', [240])
        break

      case 'lake':
        // Echo repeats the approach from the opposite shore.
        for (const [pass, start] of [0, 48, 96].entries()) {
          const lead = pass % 2 ? 340 : 140
          const reply = 480 - lead
          arrow(start, lead)
          arrow(start + 1.4, reply)
          escort(start + 4, 'heavy', lead, 'interceptor', 80)
          line(start + 7, 'hunter', [reply, lead], .65)
          pincer(start + 10, 'wing', 65, 160)
          corridor(start + 13, 'lancer', [lead, reply], 'skimmer', [85, 395])
          line(start + 17, 'heli', pass ? [75, 405, 240] : [75, 405], .5)
          echelon(start + 20, 'scout', 65, 70, 6, .28)
          echelon(start + 21.4, 'scout', 415, -70, 6, .28)
          corridor(start + 25, 'turret', [85, 395, 240], 'hunter', [reply, lead])
          escort(start + 29, 'heavy', reply, pass ? 'hunter' : 'wing', 80)
          line(start + 32, 'lancer', pass === 2 ? [95, 385, 240] : [lead, reply], .52)
          pincer(start + 36, 'interceptor', 75, 175)
          escort(start + 39, 'heavy', 240, 'skimmer', 140)
          line(start + 43, pass === 2 ? 'heavy' : 'hunter', [lead, reply], .55)
        }
        line(146, 'lancer', [120, 360], .5)
        pincer(149, 'skimmer', 80, 175)
        line(bossWave.lake, 'boss', [240])
        break
    }
    return waves.sort((a, b) => a.at - b.at)
  }

  // Arcade · Breakwater (176s gauntlet)
  arrow(0, 240)
  line(4, 'scout', [60, 150, 240, 330, 420], 0.35)
  line(8, 'heli', [90, 390])
  arrow(11, 175)
  line(15, 'turret', [240])
  line(16, 'scout', [430, 360, 290, 220, 150, 80], 0.36)
  line(20, 'wing', [180, 300])
  line(24, 'lancer', [240])
  line(26, 'scout', [60, 420, 120, 360], 0.42)

  corridor(30, 'turret', [80, 400], 'interceptor', [240], 1)
  arrow(33, 240)
  pincer(36, 'wing', 65, 175, .45)
  line(38.5, 'heli', [240])
  line(41, 'skimmer', [120, 360], .5)
  line(44, 'heavy', [120, 360], 1.1)
  line(47.5, 'interceptor', [85, 395], .48)
  corridor(51, 'turret', [165, 315], 'heli', [415, 65, 240], .7)
  arrow(56, 175)
  arrow(58, 305)

  escort(62, 'heavy', 240, 'wing', 150, .4)
  line(65.5, 'hunter', [130, 350], .65)
  echelon(68.5, 'scout', 55, 75, 6, 0.28)
  line(71.5, 'turret', [405, 240, 75], 0.65)
  pincer(75, 'skimmer', 85, 185, .4)
  corridor(79, 'lancer', [120, 360], 'interceptor', [240], .95)
  echelon(83, 'wing', 90, 100, 4, .4)
  escort(87, 'heavy', 145, 'hunter', 85, .45)
  escort(91, 'heavy', 335, 'skimmer', 85, .45)
  corridor(95.5, 'turret', [90, 190, 290, 390], 'interceptor', [140, 340], .9)

  line(100.5, 'lancer', [95, 240, 385], .5)
  pincer(104.5, 'wing', 70, 165, .36)
  line(108, 'hunter', [85, 240, 395], .55)
  escort(112, 'heavy', 240, 'heli', 130, .45)
  echelon(116, 'skimmer', 400, -105, 4, .34)
  corridor(120, 'lancer', [150, 330], 'interceptor', [75, 405, 240], .9)
  line(125, 'heavy', [130, 350], .65)
  line(128.5, 'turret', [80, 240, 400], .5)
  pincer(132, 'hunter', 95, 185, .45)
  echelon(136, 'scout', 60, 72, 6, .25)
  corridor(139.5, 'lancer', [105, 240, 375], 'skimmer', [165, 315], .9)
  line(144.5, 'interceptor', [70, 410, 165, 315], .36)
  escort(149, 'heavy', 140, 'hunter', 85, .4)
  escort(153, 'heavy', 340, 'lancer', 85, .4)
  line(157.5, 'turret', [75, 185, 295, 405], .45)
  line(161.5, 'heavy', [145, 335], .55)
  pincer(165, 'interceptor', 80, 180, .36)
  line(168, 'heli', [120, 240, 360], .4)
  line(176, 'boss', [240])
  return waves.sort((a, b) => a.at - b.at)
}

type Bonus = Point & { at: number; kind: 'credit' | 'life' }
const arcadeBonuses: Bonus[] = [
  { at: 4, kind: 'credit', x: 368, y: 200 },
  { at: 4, kind: 'credit', x: 368, y: 290 },
  { at: 7, kind: 'life', x: 148, y: 350 },
  { at: 23, kind: 'credit', x: 96, y: 320 },
  { at: 23, kind: 'credit', x: 96, y: 410 },
  { at: 43, kind: 'credit', x: 310, y: 250 },
  { at: 43, kind: 'credit', x: 310, y: 340 },
  { at: 62, kind: 'credit', x: 180, y: 210 },
  { at: 62, kind: 'credit', x: 180, y: 300 },
  { at: 77, kind: 'life', x: 340, y: 370 },
  { at: 97, kind: 'credit', x: 118, y: 350 },
  { at: 97, kind: 'credit', x: 118, y: 440 },
  { at: 122, kind: 'credit', x: 346, y: 230 },
  { at: 122, kind: 'credit', x: 346, y: 320 },
  { at: 142, kind: 'life', x: 240, y: 260 },
  { at: 158, kind: 'credit', x: 132, y: 260 },
  { at: 158, kind: 'credit', x: 132, y: 350 },
]
const campaignBonuses: Bonus[] = [
  { at: 14, kind: 'credit', x: 364, y: 210 },
  { at: 14, kind: 'credit', x: 364, y: 300 },
  { at: 38, kind: 'credit', x: 104, y: 240 },
  { at: 38, kind: 'credit', x: 104, y: 330 },
  { at: 66, kind: 'credit', x: 332, y: 220 },
  { at: 66, kind: 'credit', x: 332, y: 310 },
  { at: 96, kind: 'credit', x: 144, y: 215 },
  { at: 96, kind: 'credit', x: 144, y: 305 },
  { at: 102, kind: 'life', x: 240, y: 245 },
  { at: 126, kind: 'credit', x: 348, y: 230 },
  { at: 126, kind: 'credit', x: 348, y: 320 },
  { at: 152, kind: 'credit', x: 126, y: 240 },
  { at: 152, kind: 'credit', x: 126, y: 330 },
]
// The 480×640 flight area renders at 600×480. Allow 6px beyond the jet + pack for wingtip passes.
function touches(player: Point, item: Point) {
  return Math.hypot((item.x - player.x) / 38, (item.y - player.y) / 63) <= 1
}
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

export class Combat {
  time = 0
  scroll = 0
  hp = 100
  reserve = 0
  bombs: number
  lives: number
  pickups: Bonus[] = []
  bomb?: Point & { origin: Point; age: number; link?: Point & { at: number } }
  credits = 0
  invincible = 0
  status: 'playing' | 'won' | 'lost' = 'playing'
  player = { x: 240, y: 536 }
  readonly playerVelocity = { x: 0, y: 0 }
  enemies: Enemy[] = []
  shots: Shot[] = []
  rails: Rail[] = []
  barriers: Barrier[] = []
  tollGate?: TollGate
  rubble: Point[] = []
  tide?: Tide
  uplink?: Uplink
  tape?: Tape
  private playerVx = 0
  private highTime = 0
  private nextCrackle = 0
  beams: Beam[] = []
  eclipse = { charge: 0, captured: 0, cooldown: 0, rechargeTime: eclipseCooldown }
  arcs: { from: Point; to: Point; bend: number; life: number }[] = []
  swarmLocks: Enemy[] = []
  private swarmTime = 0
  repair: boolean
  readonly hasHorizon: boolean
  private horizonUsed = false
  well?: Well
  get horizonReady() { return this.hasHorizon && !this.horizonUsed && this.status === 'playing' }
  repairs: Point[] = []
  events: CombatEvent[] = []
  loadout: Loadout
  private wave = 0
  private nextBonus = 0
  private gun = 0
  private cannonSpeed = 0
  private nextPulse: Partial<Record<Loadout, number>> = {}
  private surgePulse = 0
  private surgeEnd?: number
  private kills = 0

  readonly stage?: Stage
  readonly hasSurge: boolean
  private readonly tier: number
  private readonly bonusSchedule: Bonus[]
  private readonly waves: ReturnType<typeof mission>

  constructor(loadout: Loadout, stage?: Stage, gear?: Pick<Pilot, 'owned' | 'bombs' | 'horizon' | 'repair' | 'shield'>) {
    this.stage = stage
    this.tier = stage ? terrainTier[stage.terrain] : 3
    this.bonusSchedule = stage ? campaignBonuses : arcadeBonuses
    this.waves = mission(stage)
    this.bombs = gear?.bombs ?? 0
    this.repair = gear?.repair ?? false
    this.lives = gear?.shield ? 1 : 0
    this.hasHorizon = gear?.horizon ?? false
    this.hasSurge = !stage || !!(gear?.owned.includes('laser') && gear.owned.includes('tracker'))
    this.loadout = loadout
  }

  private reward(value: number) { return this.stage ? Math.floor(value / campaignRewardDivisor) : value }
  private get openingFireRate() { return this.stage?.terrain === 'strait' && this.time < 25 ? .85 : 1 }
  get pickupValue() { return this.stage ? campaignPortraitReward : portraitReward }
  get repairAmount() {
    if (this.hp < 100) return Math.min(packSize, 100 - this.hp)
    return this.stage ? Math.max(0, packSize - this.reserve) : packSize
  }
  get eclipseArcs() { return Math.min(3, 1 + Math.floor(3 * this.eclipse.charge / eclipseDuration)) }
  get surgeReady() { return this.hasSurge && this.surgeEnd === undefined }
  get surgeLeft() { return Math.max(0, (this.surgeEnd ?? 0) - this.time) }
  get cannonMount() { return cannonPlacement(this.loadout, this.surgeLeft > 0) }

  activateSurge() {
    if (!this.surgeReady || this.status !== 'playing') return false
    this.surgePulse = this.time
    this.surgeEnd = this.time + surgeDuration
    this.resetSwarm()
    return true
  }

  step(dt: number, input: Input) {
    this.events.length = 0
    if (this.status !== 'playing') return
    this.time += dt
    this.scroll = this.time * scrollSpeed
    this.invincible = Math.max(0, this.invincible - dt)
    const p = this.player
    const previousX = p.x
    const previousY = p.y
    p.x = clamp(p.x + input.dx * flightSpeed * dt / horizontal, 26, 454)
    p.y = clamp(p.y + input.dy * flightSpeed * dt / vertical, this.tollGate ? Math.min(gateRow + 44, 42 + this.tollGate.age * 500) : 42, 598)
    if (this.tide) {
      const flow = this.drift(p.x, p.y)
      p.x = clamp(p.x + flow.x * dt, 26, 454)
      p.y = clamp(p.y + flow.y * dt, 42, 598)
    }
    for (const b of this.barriers) {
      if (b.style !== 'column') continue
      const dx = p.x - b.x, dy = p.y - b.y
      const ox = b.w + 14 - Math.abs(dx), oy = b.h + 18 - Math.abs(dy)
      if (ox <= 0 || oy <= 0) continue
      // Faster than the jet, so it holds, but a column rising under the jet nudges it aside instead of teleporting it.
      const push = Math.min(ox, oy, 600 * dt)
      if (ox < oy) p.x = clamp(p.x + (dx < 0 ? -push : push), 26, 454)
      else p.y = clamp(p.y + (dy < 0 ? -push : push), 42, 598)
    }
    if (dt > 0) {
      this.playerVx += ((p.x - previousX) / dt - this.playerVx) * (1 - Math.exp(-dt * 8))
      this.playerVelocity.x = clamp((p.x - previousX) * horizontal / (dt * flightSpeed), -1, 1)
      this.playerVelocity.y = clamp((p.y - previousY) * vertical / (dt * flightSpeed), -1, 1)
    }
    const bonuses = this.bonusSchedule
    while (this.nextBonus < bonuses.length && bonuses[this.nextBonus].at <= this.time) {
      this.pickups.push(bonuses[this.nextBonus++])
    }
    this.pickups = this.pickups.filter(item => {
      if (this.time >= item.at + 10) return false
      if (!touches(p, item)) return true
      if (item.kind === 'life') {
        this.lives++
        this.emit('life', item)
      } else {
        this.credits += this.pickupValue
        this.emit('credit', item, this.pickupValue)
      }
      return false
    })
    // Forward guns cannot reach a pilot parked above the incoming formations.
    if (this.stage?.terrain === 'strait' && this.time < gatekeeperArrival - 1.2) {
      this.highTime = p.y < 160 && !this.well ? this.highTime + dt : 0
      if (this.highTime >= 3) {
        this.lob(p.x, 0, p, 1.2)
        this.highTime = 0
      }
    }
    const waves = this.waves
    while (this.wave < waves.length && waves[this.wave].at + approach <= this.time) {
      const { kind, x } = waves[this.wave++]
      const { h, delay } = fleet[kind]
      const hp = kind === 'boss' && this.stage ? this.stage.hp : fleet[kind].hp
      this.enemies.push({ kind, x, y: -h - 28, hp, maxHp: hp, origin: x, age: 0,
        flash: 0, windup: 0, nextVolley: (this.stage && kind === 'scout' ? .98 : delay) / this.openingFireRate, volleys: 0 })
      if (kind === 'boss') {
        // Later drops would reward stalling a short mission's boss fight.
        if (this.stage) this.nextBonus = bonuses.length
        this.emit('boss', { x, y: 0 })
      }
    }
    if (input.horizon && this.horizonReady) {
      this.horizonUsed = true
      this.well = { x: 240, y: 280, age: 0 }
      this.cancelRails()
      this.invincible = Math.max(this.invincible, horizonDuration + .35)
      this.emit('horizon', this.well)
    }
    for (const e of this.enemies) this.advance(e, dt)
    if (this.well) this.advanceWell(this.well, dt)
    for (const beam of this.beams) beam.life -= dt
    this.beams = this.beams.filter(beam => beam.life > 0)
    if (this.arcs.length) this.arcs = this.arcs.filter(arc => (arc.life -= dt) > 0)
    this.advanceEclipse(input.fire, dt)
    const lateralSpeed = dt > 0 ? (p.x - previousX) / dt : 0
    // Ease into a bank so an instant keyboard reversal doesn't split the stream.
    if (!lateralSpeed) this.cannonSpeed = 0
    else this.cannonSpeed += (lateralSpeed - this.cannonSpeed) * (1 - Math.exp(-dt / .15))
    this.fire(input.fire, dt)
    this.advanceBomb(input.bomb, dt)
    if (this.rails.length) this.rails = this.rails.filter(rail => {
      if (rail.boss.hp <= 0 || (rail.boss.kind !== 'boss' && rail.boss.y > 640)) return false
      const before = rail.countdown
      rail.countdown -= dt
      if (rail.countdown <= -railDuration) return false
      if (rail.countdown > railCharge) return true
      const { x, y, ux, uy, length } = railPath(rail)
      if (before > railCharge && !rail.contrail) this.emit('charge', { x: x / horizontal, y: y / vertical })
      if (rail.countdown > 0) return true
      // A run lights some twenty trail segments in a row; one ignition sound covers several.
      if (before > 0 && (!rail.contrail || this.time >= this.nextCrackle)) {
        this.emit('rail', { x: x / horizontal, y: y / vertical })
        if (rail.contrail) this.nextCrackle = this.time + .35
      }
      const dx = p.x * horizontal - x, dy = p.y * vertical - y
      const along = dx * ux + dy * uy
      const across = dx * uy - dy * ux
      if (along >= 0 && along <= length && Math.abs(across) < (rail.halfWidth ?? railHalfWidth)) {
        this.hurt(rail.damage ?? 18)
      }
      return true
    })
    this.interceptMissiles()
    const activeShots = this.shots
    this.shots = []
    for (const s of activeShots) {
      if (this.moveShot(s, dt)) this.shots.push(s)
    }
    this.enemies = this.enemies.filter(e => {
      if (e.hp <= 0 || (e.y > 680 && e.kind !== 'boss')) return false
      if (!this.well && firingLances(e)
        && p.y > e.y + 21 && Math.abs(Math.abs(p.x - e.x) - lanceOffset) < 9) this.hurt(14)
      const { w, h } = fleet[e.kind]
      const running = e.run && e.age >= e.run.at
      if (running ? Math.hypot((e.x - p.x) * horizontal, (e.y - p.y) * vertical) < runContact
        : Math.abs(e.x - p.x) < w && Math.abs(e.y - p.y) < h) this.hurt(20)
      return true
    })
    this.repairs = this.repairs.filter(r => {
      r.y += dt * 92
      if (this.hp > 0 && touches(p, r)) {
        const restored = this.repairAmount
        if (this.hp < 100) {
          this.hp += restored
          this.emit('repair', r, restored)
        } else {
          this.reserve += restored
          this.emit('armor', r, restored)
        }
        return false
      }
      return r.y < 655
    })
    if (this.status !== 'playing') {
      this.playerVelocity.x = 0
      this.playerVelocity.y = 0
      this.shots.length = 0
      this.beams.length = 0
      this.arcs.length = 0
      this.repairs.length = 0
      this.pickups.length = 0
      this.rails.length = 0
      this.barriers.length = 0
      this.tollGate = undefined
      this.rubble.length = 0
      this.tide = undefined
      this.uplink = undefined
      this.tape = undefined
      this.resetSwarm()
      this.well = undefined
      this.bomb = undefined
    }
  }

  private advanceBomb(release: boolean, dt: number) {
    if (release && this.bombs > 0 && !this.bomb) {
      this.bombs--
      this.invincible = Math.max(this.invincible, 1.6)
      this.bomb = { ...this.player, origin: { ...this.player }, age: 0 }
      this.emit('release', this.player)
    } else if (release && this.bombs > 0 && this.bomb && !this.bomb.link) {
      this.bombs--
      this.bomb.link = { ...this.player, at: this.bomb.age }
      this.emit('link', this.player)
    }
    const bomb = this.bomb
    if (!bomb) return
    const before = bomb.age
    bomb.age += dt
    const travel = 1 - (1 - Math.min(1, bomb.age / .83)) ** 2
    const targetY = bomb.origin.y > 285 ? 225 : 355
    bomb.x = bomb.origin.x + (240 - bomb.origin.x) * travel * .74
    bomb.y = bomb.origin.y + (targetY - bomb.origin.y) * travel
    if (before < .38 && bomb.age >= .38) this.emit('ignite', bomb)
    if (bomb.age < 1) return
    this.emit(bomb.link ? 'hyper' : 'bomb', bomb)
    this.bomb = undefined
    this.cancelRails()
    this.shots = this.shots.filter(s => s.kind !== 'orb')
    for (const e of this.enemies) if (e.y >= 0 && e.hp > 0) this.damage(e, bomb.link ? 64 : 32, e, false, true)
  }

  private emit(kind: CombatEvent['kind'], { x, y }: Point, value?: number) {
    this.events.push({ kind, x, y, value })
  }

  private advanceWell(well: Well, dt: number) {
    well.age += dt
    if (well.age + 1e-10 < horizonDuration) return
    this.well = undefined
    this.emit('collapse', well, 440)
    this.shots = this.shots.filter(s => s.kind !== 'orb')
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.y < 0 || e.y >= 640) continue
      this.damage(e, e.kind === 'boss' ? horizonBossDamage : e.hp, e, e.kind !== 'boss', true)
    }
  }

  private attract(well: Well, point: Point, dt: number, orb: boolean) {
    // Spiral in screen space so the non-square flight coordinates don't stretch the orbit.
    const dx = (point.x - well.x) * horizontal
    const dy = (point.y - well.y) * vertical
    const distance = Math.hypot(dx, dy)
    const gravity = Math.min(1, .2 + well.age * 2) * (1 + 160 / (80 + distance))
    const pull = Math.max(0, distance - dt * gravity * (orb ? 370 : 205))
    if (pull <= Math.max(8, horizonCore * horizonScale(well.age) * .85)) return true
    // Limit tangential speed at the edges so corner spawns stay in the playfield.
    const turn = dt * gravity * Math.min(1, 120 / distance) * (orb ? 1.6 : 1.05)
    const cos = Math.cos(turn) * pull / distance
    const sin = Math.sin(turn) * pull / distance
    point.x = well.x + (dx * cos - dy * sin) / horizontal
    point.y = well.y + (dx * sin + dy * cos) / vertical
    return false
  }

  private advanceEclipse(held: boolean, dt: number) {
    const field = this.eclipse
    field.cooldown = Math.max(0, field.cooldown - dt)
    if (field.cooldown > 0) return
    if (held && this.loadout === 'eclipse' && !this.surgeLeft) {
      field.charge += dt
      if (field.charge < eclipseDuration) return
    }
    if (!field.charge) return
    const manual = !held && this.loadout === 'eclipse' && !this.surgeLeft
    const from = { ...this.player }
    const distance = (e: Enemy) => Math.hypot(e.x - from.x, e.y - from.y)
    const targets = this.enemies
      .filter(e => e.hp > 0 && e.y >= 0 && e.y < 640)
      .filter(e => !this.screened(from, e))
      .filter(e => manual || Math.abs(e.x - from.x) * horizontal <= eclipseRadius)
      .sort((a, b) => distance(a) - distance(b))
    const base = manual ? this.eclipseArcs : 1
    const count = base + field.captured
    for (let i = 0; i < count; i++) {
      const enemy = targets.shift()
      const bend = (i % 2 ? 1 : -1) * (48 + Math.floor(i / 2) * 23)
      const to = enemy ? { x: enemy.x, y: enemy.y } : { x: from.x + bend, y: -16 }
      this.arcs.push({ from, to, bend, life: .36 })
      if (enemy) {
        this.damage(enemy, i < base ? 4 : 6, to)
        if (enemy.hp > 0) targets.push(enemy)
      }
    }
    this.emit('eclipse', from, count)
    field.charge = field.captured = 0
    field.rechargeTime = manual ? eclipseCooldown : 2
    field.cooldown = field.rechargeTime
  }

  get drones() {
    if (this.loadout !== 'drones' || this.surgeLeft || this.status !== 'playing') return []
    const bank = this.playerVx * horizontal / flightSpeed
    return [-1, 1].map(side => {
      const offset = side * 40 - bank * 6
      const x = clamp(this.player.x + offset, 10, 470)
      // Tuck the outside pod forward when there isn't room beside the wing.
      const tucked = Math.abs(x - this.player.x - offset)
      const y = this.player.y + 6 + side * Math.sin(this.time * 3) * 3 - tucked * 1.8
      const angle = bank * .43 - (x - this.player.x) * horizontal / 340
      return { x, y: Math.max(20, y), angle }
    })
  }

  private fireDrones(held: boolean) {
    if (this.time + 1e-10 < (this.nextPulse.drones ?? 0)) return
    if (!held && !this.enemies.some(e => e.hp > 0 && e.y >= 0 && e.y < this.player.y)
      && !this.shots.some(s => s.kind === 'orb' && s.weapon === 'missile' && s.y < this.player.y)) return
    for (const { x, y, angle } of this.drones) {
      const dx = Math.sin(angle) / horizontal, dy = -Math.cos(angle) / vertical
      this.shots.push({ kind: 'droneBolt', x: x + dx * 11, y: y + dy * 11, vx: dx * 610, vy: dy * 610 })
    }
    this.emit('drones', this.player)
    this.nextPulse.drones = this.time + 1 / 6
  }

  private interceptMissiles() {
    if (!this.shots.some(s => s.kind === 'droneBolt')) return
    // Resolve both projectiles together so a hit never depends on which one spawned first.
    const spent = new Set<Shot>()
    for (const missile of this.shots) {
      if (missile.kind !== 'orb' || missile.weapon !== 'missile') continue
      const bolt = this.shots.find(s => s.kind === 'droneBolt' && !spent.has(s)
        && Math.hypot((s.x - missile.x) * horizontal, (s.y - missile.y) * vertical) <= 12)
      if (!bolt) continue
      spent.add(bolt)
      spent.add(missile)
      this.emit('intercept', missile)
    }
    if (spent.size) this.shots = this.shots.filter(s => !spent.has(s))
  }

  private barrierAt(x: number, y: number) {
    return this.barriers.find(b => Math.abs(x - b.x) <= b.w && Math.abs(y - b.y) <= b.h)
  }

  // Where an upward beam from (x, y) is cut off by the nearest barrier above it.
  private beamStop(x: number, y: number) {
    let stop: number | undefined
    for (const b of this.barriers) {
      if (Math.abs(x - b.x) <= b.w && b.y - b.h < y) stop = Math.max(stop ?? -Infinity, Math.min(y, b.y + b.h))
    }
    return stop
  }

  private screened(from: Point, to: Point) {
    if (!this.barriers.length) return false
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 6)
    for (let i = 1; i < steps; i++) {
      if (this.barrierAt(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps)) return true
    }
    return false
  }

  private resetSwarm() {
    this.swarmLocks.length = 0
    this.swarmTime = 0
  }

  private advanceSwarm(dt: number) {
    const { x, y } = this.player
    const targets = this.enemies.filter(e => e.hp > 0 && e.y >= 0 && e.y < y + salvoMount.y && e.x >= 0 && e.x <= 480)
    if (!targets.length) return this.resetSwarm()
    const distance = (e: Enemy) => ((e.x - x) * horizontal) ** 2 + ((e.y - y) * vertical) ** 2
    targets.sort((a, b) => distance(a) - distance(b))
    const count = Math.min(swarmSize, 1 + Math.floor(this.swarmTime * swarmSize / swarmInterval + 1e-10))
    // Spread locks before stacking, including when a new escort enters mid-cycle.
    for (let i = 0; i < count; i++) this.swarmLocks[i] = targets[i % targets.length]
    this.swarmTime += dt
    if (this.swarmTime + 1e-10 < swarmInterval) return
    this.swarmLocks.sort((a, b) => a.x - b.x)
    this.swarmLocks.forEach((target, i) => {
      const fan = i - Math.floor(swarmSize / 2)
      const side = fan < 0 ? -1 : 1
      this.shots.push({ kind: 'swarm', target, fan, age: 0,
        x: x + side * salvoMount.x, y: y + salvoMount.y, vx: 0, vy: 0 })
    })
    this.emit('swarm', this.player)
    this.resetSwarm()
  }

  private guideMissile(s: SwarmShot, dt: number) {
    s.age += dt
    if (s.age > 1.65) return false
    if (s.target.hp <= 0 || s.target.y >= 640) {
      const targets = this.enemies.filter(e => e.hp > 0 && e.y >= 0 && e.y < this.player.y)
      if (!targets.length) return false
      const range = (e: Enemy) => Math.hypot((e.x - s.x) * horizontal, (e.y - s.y) * vertical)
      s.target = targets.reduce((a, b) => range(a) < range(b) ? a : b)
    }
    const dx = (s.target.x - s.x) * horizontal
    const dy = (s.target.y - s.y) * vertical
    const speed = 740 / Math.max(1, Math.hypot(dx, dy))
    // The wings eject outward before guidance takes over. Keep the fan inside the screen at the rails.
    const launch = Math.max(0, 1 - s.age / .22)
    s.vx = (s.fan * 270 * launch + dx * speed * (1 - launch)) / horizontal
    s.vy = (-230 * launch + dy * speed * (1 - launch)) / vertical
    s.x = clamp(s.x + dt * s.vx, 2, 478)
    s.y += dt * s.vy
    if (this.barrierAt(s.x, s.y)) {
      this.emit('deflect', s)
      return false
    }
    const { w, h } = fleet[s.target.kind]
    if (Math.abs(s.x - s.target.x) > w + 2 || Math.abs(s.y - s.target.y) > h + 4) return true
    this.damage(s.target, 3, s)
    return false
  }

  private fire(held: boolean, dt: number) {
    this.gun -= dt
    const surging = this.surgeLeft > 0
    if (surging && this.time + 1e-10 >= this.surgePulse) {
      this.fireLaser('tracker')
      this.fireLaser('laser')
      this.surgePulse = this.time + laserInterval
    }
    if (!surging && this.loadout === 'drones') this.fireDrones(held)
    if (!surging && held && this.loadout === 'swarm') this.advanceSwarm(dt)
    else if (this.swarmTime) this.resetSwarm()
    if (!held) return
    const { x, y } = this.player
    if (this.gun <= 1e-10) {
      this.gun = .1
      this.emit('shoot', this.player)
      const mount = this.cannonMount === 'inner' ? innerCannon : wingCannon
      for (const side of [-1, 1]) {
        this.shots.push({ kind: 'slug', x: x + side * mount.x, y: y + mount.y, vx: this.cannonSpeed * cannonCarry, vy: -690 })
      }
    }
    // Laser locks must not wait for the next cannon volley.
    if (surging || this.time + 1e-10 < (this.nextPulse[this.loadout] ?? 0)) return
    switch (this.loadout) {
      case 'spread':
        for (const side of [-1, 1]) {
          this.shots.push({ kind: 'spread', x: x + side * spreadMount.x, y: y + spreadMount.y, vx: side * 176, vy: -585 })
        }
        this.emit('spread', this.player)
        this.nextPulse.spread = this.time + .2
        break
      case 'salvo':
        for (const side of [-1, 1]) {
          this.shots.push({ kind: 'salvo', x: x + side * salvoMount.x, y: y + salvoMount.y, vx: 0, vy: -560 })
        }
        this.emit('salvo', this.player)
        this.nextPulse.salvo = this.time + 1.1
        break
      case 'laser':
      case 'tracker':
        if (this.fireLaser(this.loadout)) {
          this.nextPulse[this.loadout] = this.time + (this.loadout === 'tracker' ? trackerInterval : laserInterval)
        }
        break
    }
  }

  private fireLaser(kind: 'laser' | 'tracker') {
    const tracking = kind === 'tracker'
    const from = { x: this.player.x, y: this.player.y + (tracking ? noseLaser.y : wingLaser.y) }
    const targets = this.enemies.filter(e => e.hp > 0 && e.y >= 0 && e.y < from.y)
    if (tracking) {
      const visible = targets.filter(e => !this.screened(from, e))
      if (!visible.length) return
      targets.splice(0, targets.length, ...visible)
      const distance = (e: Enemy) => Math.hypot(e.x - from.x, e.y - from.y)
      const nearest = targets.reduce((a, b) => distance(a) < distance(b) ? a : b)
      const to = { x: nearest.x, y: nearest.y }
      this.beams.push({ offset: noseLaser.x, to, life: .14 })
      this.damage(nearest, 2, to)
    } else {
      const stops = [-wingLaser.x, wingLaser.x].map(offset => this.beamStop(from.x + offset, from.y))
      for (const [i, offset] of [-wingLaser.x, wingLaser.x].entries()) {
        this.beams.push({ offset, stop: stops[i], life: .15 })
      }
      for (const enemy of targets) {
        const near = enemy.x < from.x ? 0 : 1
        // One hit per pulse, from the nearer beam unless a barrier cuts it short.
        for (const side of [near, 1 - near]) {
          const x = from.x + (side ? wingLaser.x : -wingLaser.x)
          if (enemy.y <= (stops[side] ?? -Infinity) || Math.abs(enemy.x - x) > fleet[enemy.kind].w + 1) continue
          this.damage(enemy, 3, { x, y: enemy.y })
          break
        }
      }
    }
    this.emit(kind, from)
    return true
  }

  private advance(e: Enemy, dt: number) {
    e.age += dt
    e.flash = Math.max(0, e.flash - dt)
    const t = e.age
    const side = e.origin < 240 ? 1 : -1
    const origin = e.origin
    if (this.well && e.kind !== 'boss' && e.y >= 0 && e.y < 640) {
      e.windup = 0
      if (this.attract(this.well, e, dt, false)) this.damage(e, e.hp, e, true)
      return
    }
    switch (e.kind) {
      case 'scout':
        e.y += dt * 154
        e.x = origin + Math.sin(t * 2.2) * 32
        break
      case 'wing':
        e.y += dt * (t < 1 ? 156 : t < 3.2 ? 40 : 196)
        e.x = origin + side * (1 - Math.cos(t * 1.65)) * 55
        break
      case 'heli':
        e.y += dt * (t < 1.4 ? 157 : t < 4.4 ? 20 : 188)
        e.x = origin + side * (1 - Math.cos(t * 1.32)) * 43
        break
      case 'interceptor': {
        e.y += dt * (t < 2.15 ? 125 : 295)
        const lead = this.player.x + this.playerVx * .35
        if (t >= 2.15) e.diveX ??= clamp(lead, 26, 454)
        const target = e.diveX ?? clamp(lead - side * 115, 36, 444)
        const step = (e.diveX ? 220 : 125) * dt
        e.x += clamp(target - e.x, -step, step)
        break
      }
      case 'skimmer':
        e.y += dt * (t < 1 ? 165 : t < 4.5 ? 35 : 200)
        if (!e.sidestep && e.y > 0 && this.shots.some(s => s.kind === 'slug'
          && s.y > e.y && s.y < e.y + 175 && Math.abs(s.x - e.x) < 26)) {
          const away = e.x < this.player.x ? -1 : 1
          e.sidestep = e.x + 82 * (e.x < 110 || e.x > 370 ? side : away)
          if (e.nextVolley < 9 && e.volleys < 3) e.nextVolley = Math.min(e.nextVolley, t + .3)
        }
        if (e.sidestep) e.x += clamp(e.sidestep - e.x, -230 * dt, 230 * dt)
        break
      case 'hunter':
        e.y += dt * (t < 1.4 ? 155 : t < 5 ? 17 : 190)
        if (t < 5) e.x += clamp(clamp(this.player.x - side * 115, 36, 444) - e.x, -95 * dt, 95 * dt)
        break
      case 'lancer':
        e.y += dt * (t < 1.45 ? 153 : t < 6.4 ? 0 : 185)
        e.windup = e.nextVolley - t <= lanceWarning ? Math.max(0, e.nextVolley - t) : 0
        if (t >= e.nextVolley && t - dt < e.nextVolley) this.emit('lance', e)
        if (t >= e.nextVolley + lanceDuration) {
          if (this.player.y > e.y + 60) {
            const aim = Math.atan2(this.player.x - e.x, this.player.y - e.y)
            const speed = 205 + this.tier * 8
            this.hostileShot('plasma', e.x, e.y + 18, aim, speed)
            this.emit('plasma', e)
          }
          e.nextVolley = e.volleys === 0 ? 4.4 : (this.tier >= 2 && e.volleys === 1 ? 5.95 : Infinity)
          e.volleys++
        }
        return
      case 'heavy':
        e.y += dt * (t < 1.2 ? 125 : t < 6.4 ? 24 : 165)
        e.x = origin + side * Math.sin(t * 1.6) * 48
        break
      case 'turret':
        e.y += dt * scrollSpeed
        break
      case 'boss':
        this.advanceBoss(e, dt)
        break
      case 'tug': {
        // Toll boats plug the lane Gatekeeper sits over, soaking up the shots meant for him.
        const gate = this.tollGate
        const goal = gate ? laneX(gate.open[0]) : e.origin
        e.x += clamp(goal - e.x, -120 * dt, 120 * dt)
        e.y = Math.min(gateRow + 22, e.y + dt * 140)
        return
      }
    }
    if (e.burstLeft && t >= (e.nextBurst ?? 0)) {
      this.fireEnemyBurst(e)
    }
    e.windup = e.nextVolley - t <= volleyWarning ? Math.max(0, e.nextVolley - t) : 0
    if (t < e.nextVolley) return
    if (e.kind === 'boss') {
      this.bossVolley(e)
    } else {
      const pace = 1 + this.tier * .055
      const count = {
        scout: this.tier >= 2 ? 2 : 1,
        wing: 3,
        heli: 2,
        heavy: 3,
        turret: 3,
        interceptor: 2,
        skimmer: 3,
        hunter: 3,
      }[e.kind]
      const reload = e.kind === 'interceptor' ? 1.15 : e.kind === 'wing' ? 1.25 : e.kind === 'skimmer' ? 1.32
        : e.kind === 'hunter' ? 1.58 : e.kind === 'heli' ? 1.9 : e.kind === 'heavy' ? 1.65 : e.kind === 'turret' ? 1.8
        : Math.max(1.26, 1.7 - this.tier * .09)
      e.nextVolley = e.volleys + 1 >= count ? Infinity : t + reload / this.openingFireRate
      if (this.player.y > e.y + 75) {
        const aim = Math.atan2(this.player.x - e.x, this.player.y - e.y)
        if (e.kind === 'interceptor') {
          // High-velocity predictive HVAP sabot needles
          const lead = clamp(this.player.x + this.playerVx * .45, 26, 454)
          const leadAim = Math.atan2(lead - e.x, this.player.y - e.y)
          this.fan(e.x, e.y + 14, leadAim, e.volleys ? 2 : 3, .17, Math.round(268 * pace), 'sabot')
        } else if (e.kind === 'skimmer') {
          // RX1 Tsunami directional pulse spread (straight, clean trajectories)
          this.fan(e.x, e.y + 10, aim, 3, .24, Math.round(220 * pace), 'pulse')
          this.emit('blaster', e)
        } else if (e.kind === 'hunter') {
          // Dedicated AIM air-to-air guided homing missile platform
          this.missile(e.x, e.y + 16, side)
          if (this.tier >= 3 && e.volleys > 0) {
            this.missile(e.x - side * 12, e.y + 14, -side)
          }
        } else if (e.kind === 'heli') {
          // Stub-wing Hydra rocket pod ripple salvo (left-right-left-right)
          const rockets = this.tier >= 2 ? 4 : 3
          e.burstAim = aim
          e.burstLeft = rockets
          e.nextBurst = t
          this.fireEnemyBurst(e)
        } else if (e.kind === 'heavy') {
          // Heavy Red Plasma Fireball 3-way salvo
          this.fan(e.x, e.y + 20, aim, e.volleys % 2 || this.tier >= 2 ? 3 : 2, .25, Math.round(188 * pace), 'plasma')
          this.emit('plasma', e)
        } else if (e.kind === 'turret') {
          // Surface Laser Defense Battery (active right from Mission 1) + heavy plasma backup
          if (!this.well && e.volleys % 2 === 0 && e.y > 18 && e.y < 340) {
            const warn = this.tier < 2 ? .95 : .82
            this.rails.push({
              boss: e,
              target: { x: this.player.x, y: this.player.y },
              gun: 0,
              muzzleY: 14,
              halfWidth: 8,
              damage: 14,
              warning: warn,
              countdown: warn,
              tint: 'cyan',
            })
          } else {
            this.fan(e.x, e.y + 14, aim, this.tier >= 2 ? 2 : 1, .22, Math.round(178 * pace), 'plasma')
            this.emit('plasma', e)
          }
        } else if (e.kind === 'wing') {
          // Futuristic Spaceship: twin violet ion-blaster bolts from both wings
          for (const wingSide of [-1, 1]) {
            const wx = e.x + wingSide * 13
            const wAim = Math.atan2(this.player.x - wx, this.player.y - (e.y + 10))
            this.hostileShot('energy', wx, e.y + 10, wAim, Math.round(234 * pace))
          }
          if (this.tier >= 2 && e.volleys % 2) {
            this.hostileShot('energy', e.x, e.y + 12, aim, Math.round(244 * pace))
          }
          this.emit('blaster', e)
        } else {
          // Scout: twin parallel 20mm wing-root machine-gun burst
          for (const gunSide of [-1, 1]) {
            this.hostileShot('bullet', e.x + gunSide * 6, e.y + 10, aim, Math.round(212 * pace))
          }
          e.burstAim = aim
          e.burstLeft = 1
          e.nextBurst = t + .14
        }
      }
    }
    e.volleys++
  }

  private fireEnemyBurst(e: Enemy) {
    if (!e.burstLeft || e.y < -10 || e.y > 560) {
      e.burstLeft = 0
      return
    }
    const pace = 1 + this.tier * .055
    if (e.kind === 'scout') {
      const aim = this.player.y > e.y + 60
        ? Math.atan2(this.player.x - e.x, this.player.y - e.y)
        : (e.burstAim ?? 0)
      for (const gunSide of [-1, 1]) {
        this.hostileShot('bullet', e.x + gunSide * 6, e.y + 11, aim, Math.round(224 * pace))
      }
      e.burstLeft--
      return
    }
    if (e.kind === 'heli') {
      const total = this.tier >= 2 ? 4 : 3
      const index = total - e.burstLeft
      const pod = index % 2 ? 16 : -16
      const dir = e.origin < 240 ? 1 : -1
      const spread = (index - (total - 1) / 2) * .12 * dir
      const podAim = Math.atan2(this.player.x - (e.x + pod), Math.max(85, this.player.y - (e.y + 13)))
      this.dumbfire(e.x + pod, e.y + 13, podAim * .85 + spread, pace)
      this.emit('pod', { x: e.x + pod, y: e.y + 13 })
      e.burstLeft--
      if (e.burstLeft > 0) e.nextBurst = e.age + .17
    }
  }

  private advanceBoss(e: Enemy, dt: number) {
    const t = e.age
    const enraged = e.hp <= e.maxHp / 2
    const level = e.hp <= e.maxHp / 4 ? 2 : enraged ? 1 : 0
    if (level > (e.level ?? 0)) this.emit('enrage', e, level)
    e.level = level
    // Paths are functions of phase, so a phase-change speed-up must change the phase rate, not rescale
    // elapsed time, and the extra reach must ease in; otherwise the boss jumps when hull crosses 1/2 or 1/4.
    const rage = e.rage = (e.rage ?? 0) + clamp(level - (e.rage ?? 0), -dt * 1.5, dt * 1.5)
    const fury = Math.max(0, rage - 1)
    const pace = 1 + this.tier * .07 + rage * .12
    const lunge = rage * 10
    const entry = Math.min(1, (t * 88) / 167)
    const sweep = Math.max(0, t - 2)
    const paced = e.phase = sweep > 0 ? (e.phase ?? 0) + dt * pace * (this.tape?.rewinding ? -rewindRate : 1) : 0
    const terrain = this.stage?.terrain
    if (terrain === 'strait') {
      // Gatekeeper parks over the open gate and moves with the warning lamps, so he arrives as it opens.
      const gate = this.advanceTollGate(e, dt, level)
      if (gate) {
        const goal = laneX((gate.next ?? gate.open)[0])
        const step = (235 + rage * 40) * dt
        e.x += clamp(goal - e.x, -step, step)
      }
      e.y = -59 + entry * (150 + lunge) + Math.sin(t * 1.5) * 6
    } else if (terrain === 'valley') {
      this.advanceKestrel(e, dt, level)
    } else if (terrain === 'reef') {
      // Riptide: fluid tidal surge and ebb across reef currents.
      const u = paced * .68
      e.x = 240 + 132 * Math.sin(u + Math.sin(u * 2) * .32)
      const swell = sweep > 0 ? (1 - Math.cos(paced * 1.45)) * 17 : 0
      e.y = -59 + entry * (154 + lunge) + swell
      this.advanceTide(e, dt, level)
      if (t >= bossIntro) this.advanceCounter(e, dt, level)
    } else if (terrain === 'hills') {
      // Sandstorm: heavy stalking siege platform that leans toward the player's sector.
      const u = paced * .58
      const stalk = sweep > 0 ? clamp((this.player.x - 240) * .22, -32, 32) * Math.min(1, sweep * .5) : 0
      e.x = clamp(240 + 114 * Math.sin(u + Math.sin(u * 1.7) * .38) + stalk, 96, 384)
      e.y = -59 + entry * (150 + lunge + fury * 34) + Math.sin(t * 1.3) * 8
      this.advanceCitadel(e)
      if (!enraged && !this.well && t >= 12 && t - dt < 12) this.fireMortar(e, 1.15)
    } else if (terrain === 'lake') {
      const u = paced * .71
      // A rewind ends where its tape began, so he meets the centre there and records the next tape on the other side.
      // The tape advances after this move, so read it one step ahead or the rewind drifts off the recorded path.
      const clock = this.tape ? this.tape.t + (this.tape.rewinding ? -rewindRate : 1) * dt : 0
      const lead = clamp(clock / 1.2, 0, 1)
      const reach = (this.tape?.side ?? 1) * lead * lead * (3 - 2 * lead)
      e.x = 240 + reach * 140 * Math.sin(u) ** 3
      e.y = -59 + entry * (158 + lunge) + 35 * Math.sin(u) ** 2
      this.advanceTape(e, dt)
    } else if (terrain === 'city') {
      // Nightfall: crisp autonomous vector-slides between tactical overwatch nodes.
      const u = paced * .78
      const vector = Math.sin(u) + .32 * Math.sin(2 * u)
      e.x = clamp(240 + 118 * vector, 96, 384)
      const hover = sweep > 0 ? Math.cos(u * 2) * 14 : 0
      e.y = -59 + entry * (165 + lunge) + hover
      this.advanceUplink(e, level)
    } else {
      // Dreadnought (Arcade): heavy multi-engine warship sweep.
      const feint = Math.sin(sweep * 1.5) * .35
      const span = Math.min(150, 134 + fury * 8)
      e.x = 240 + span * Math.sin(paced * .68 + feint)
      e.y = Math.min(108 + lunge, -59 + t * 88) + Math.sin(t * 1.8) * 12
    }
    if (this.well) {
      const tug = horizonScale(this.well.age) * .36
      e.x += (this.well.x - e.x) * tug
      e.y += (this.well.y - e.y) * tug
    } else {
      if (enraged && t >= (e.nextSpecial ?? 0)) this.bossSpecial(e, this.stage)
      if (this.wave >= this.waves.length) this.bossEscort(e)
    }
  }

  private advanceTape(e: Enemy, dt: number) {
    if (e.age < 2.4) return
    const tape = this.tape ??= { side: 1, t: 0, rewinding: false, cues: [] }
    if (!tape.rewinding) {
      e.armored = true
      tape.t += dt
      if (tape.t < tapeLength) return
      tape.rewinding = true
      e.armored = false
      for (const s of this.shots) {
        if (s.kind !== 'orb' || s.tape === undefined) continue
        s.vx *= -rewindRate
        s.vy *= -rewindRate
      }
      this.emit('rewind', e)
      return
    }
    tape.t -= dt * rewindRate
    // Echo retraces his own path, so the same gun and target put each rail back on the line it first burned.
    if (!this.well) tape.cues = tape.cues.filter(({ at, target, gun, warning }) => {
      if (tape.t > at + warning * rewindRate) return true
      this.rails.push({ boss: e, target, gun, warning, countdown: warning, tint: 'violet' })
      return false
    })
    if (tape.t > 0) return
    this.shots = this.shots.filter(s => s.kind !== 'orb' || s.tape === undefined)
    this.tape = { side: -tape.side, t: 0, rewinding: false, cues: [] }
    e.armored = true
  }

  // Nukes and the Horizon cancel pending strikes, including a column that was about to be brought down and Echo's recorded rails.
  private cancelRails() {
    this.rails.length = 0
    if (this.tape) this.tape.cues.length = 0
    for (const b of this.barriers) b.doomed = undefined
  }

  // Kestrel perches to be shot, marks a run, then rips through it too fast to hit, leaving a burning fuse behind.
  private advanceKestrel(e: Enemy, dt: number, level: number) {
    const t = e.age
    if (this.well) {
      // The Horizon breaks off the run. He holds a steady base to be tugged from while he climbs back to the perch.
      e.run = e.trail = undefined
      e.armored = false
      const home = e.home ??= { x: e.x, y: e.y }
      home.y += clamp(perchY - home.y, -240 * dt, 240 * dt)
      e.x = home.x
      e.y = home.y
      e.perch = t + 1.2
      return
    }
    e.home = undefined
    if (t < 2) {
      e.y = -59 + Math.min(1, (t * 88) / 177) * (perchY + 59)
      return
    }
    e.perch ??= t + 1.2
    const run = e.run
    if (!run) {
      e.y += clamp(perchY + Math.sin(t * 2.2) * 5 - e.y, -240 * dt, 240 * dt)
      if (t < e.perch) return
      const runs = e.runs ?? 0
      const kind = level === 2 ? (runs % 2 ? 'weave' : 'lasso') : level === 1 ? 'weave' : 'stoop'
      const far = e.x < 240 ? 370 : 110
      const to = { x: far, y: perchY }
      const via = kind === 'stoop' ? { x: this.player.x, y: clamp(this.player.y, 420, 560) }
        : kind === 'weave' ? { x: 240, y: clamp(this.player.y, 420, 540) }
        : { x: clamp(this.player.x, 130, 350), y: clamp(this.player.y, 380, 480) }
      e.run = { kind, at: t + runAim, time: kind === 'lasso' ? 2.4 : kind === 'weave' ? 2.1 : 1.4, from: { x: e.x, y: e.y }, to, via }
      // Hold fire until he lands, so the guns never glow for a volley that cannot come.
      e.nextVolley = Math.max(e.nextVolley, e.run.at + e.run.time + volleyWarning + .1)
      return
    }
    if (t < run.at) return
    const u = Math.min(1, (t - run.at) / run.time)
    // Ease out of and into the perch so the stoop accelerates instead of snapping to full speed.
    const { x, y } = runPoint(run, u * u * (3 - 2 * u))
    e.x = x
    e.y = y
    e.armored = u < 1
    const fuse = [1.25, 1.05, .9][level]
    if (!e.trail) e.trail = { ...run.from }
    if (Math.hypot(x - e.trail.x, y - e.trail.y) >= 34 || u === 1) {
      this.rails.push({ boss: e, from: e.trail, target: { x, y }, segment: true, contrail: true, gun: 0, halfWidth: 9, damage: 14,
        warning: fuse, countdown: fuse, tint: 'amber' })
      e.trail = { x, y }
    }
    if (u < 1) return
    e.run = e.trail = undefined
    e.runs = (e.runs ?? 0) + 1
    e.perch = t + [2.4, 2.0, 1.7][level]
  }

  // How the water moves at a point: one band, two opposed bands, or in overdrive a rip that feeds a channel toward the boss.
  drift(x: number, y: number, tide = this.tide) {
    if (!tide || y < waterline) return { x: 0, y: 0 }
    const rise = Math.min(1, tide.age / .8)
    const band = y >= bandSplit ? 1 : 0
    const at = (dirs: number[]) => dirs[Math.min(band, dirs.length - 1)] * currentSpeed
    const off = x - 240
    const channel = Math.abs(off) < channelWidth
    const flow = !tide.rip ? at(tide.dirs) : channel ? -off * 1.4 : -Math.sign(off) * 88
    // Ease through a flip so the jet is nudged into the new direction, not yanked.
    const mix = Math.min(1, (tide.age - tide.shifted) / .5)
    return { x: (flow * mix + at(tide.prev) * (1 - mix)) * rise, y: tide.rip && channel ? -70 * mix * rise : 0 }
  }

  private nextTide(tide: Tide, level: number) {
    const d = -tide.dirs[0]
    return level === 2 ? [] : level ? [d, -d] : [d]
  }

  // Which way to fire a round so the water, including a turn on the way, lands it at (x, y).
  private aimThroughTide(from: Point, x: number, y: number, speed: number, level: number) {
    const tide = this.tide
    let aim = x
    if (!tide) return Math.atan2(aim - from.x, y - from.y)
    const turned: Tide | undefined = tide.rip ? undefined : { ...tide, dirs: tide.next ?? this.nextTide(tide, level), prev: tide.dirs, shifted: tide.flip }
    if (turned) turned.rip = !turned.dirs.length
    const step = 1 / 30
    for (let pass = 0; pass < 6; pass++) {
      const angle = Math.atan2(aim - from.x, y - from.y)
      const at = { ...from }
      for (let age = tide.age; at.y < y; age += step) {
        const water = turned && age >= tide.flip ? turned : tide
        at.x += (Math.sin(angle) * speed + this.drift(at.x, at.y, { ...water, age }).x) * step
        at.y += Math.cos(angle) * speed * step
      }
      aim += clamp(x - at.x, -200, 200)
    }
    return Math.atan2(aim - from.x, y - from.y)
  }

  private advanceCounter(e: Enemy, dt: number, level: number) {
    const aligned = Math.abs(this.player.x - e.x) < 38 && this.player.y > e.y + 100
    e.aligned = aligned && !this.well ? (e.aligned ?? 0) + dt : 0
    if (e.aligned < alignmentTime + counterWarning) return
    const y = e.y + 55
    const aim = this.aimThroughTide({ x: e.x, y }, this.player.x, this.player.y, 265, level)
    this.fan(e.x, y, aim, 3, .16, 265, 'plasma')
    this.emit('plasma', e)
    e.aligned = 0
  }

  private advanceTide(e: Enemy, dt: number, level: number) {
    if (e.age < 1.4) return
    const tide = this.tide ??= { dirs: [1], prev: [1], flip: 3.2, shifted: -1, rip: false, age: 0 }
    tide.age += dt
    if (tide.rip) return
    if (!tide.next && tide.age >= tide.flip - .8) {
      tide.next = this.nextTide(tide, level)
    }
    if (tide.next && tide.age >= tide.flip) {
      tide.prev = tide.dirs
      tide.rip = !tide.next.length
      tide.dirs = tide.next
      tide.next = undefined
      tide.shifted = tide.age
      tide.flip = tide.age + (level ? 3.6 : 3.2)
    }
  }

  linkArmed(link: Link) { return !!link.rail && this.rails.includes(link.rail) }

  private advanceUplink(e: Enemy, level: number) {
    if (e.age < 2.4) return
    const net = this.uplink ??= { links: [], raised: 0, restore: 0, nextLive: 0, turn: 0 }
    if (net.links.every(link => link.cut)) {
      if (e.age < net.restore) return
      net.links = linkAnchors[level].map(x => ({ anchor: { x, y: 612 }, head: { x: e.x, y: e.y } }))
      net.raised = e.age
      net.nextLive = e.age + linkRise + 1.4
      e.armored = true
    }
    // Armed rails share these points, so a live wire stays on his hull while he slides.
    for (const { head } of net.links) {
      head.x = e.x
      head.y = e.y + 48
    }
    if (e.age < net.raised + linkRise) return
    const p = this.player
    for (const link of net.links) {
      if (link.cut || this.linkArmed(link)) continue
      const { head, anchor } = link
      const dx = (anchor.x - head.x) * horizontal, dy = (anchor.y - head.y) * vertical
      const px = (p.x - head.x) * horizontal, py = (p.y - head.y) * vertical
      const length = Math.hypot(dx, dy)
      if (Math.abs(px * dy - py * dx) / length > 14 || (px * dx + py * dy) / length > length + 14 || px * dx + py * dy < 0) continue
      link.cut = true
      this.emit('cut', p)
    }
    const standing = net.links.filter(link => !link.cut)
    if (!standing.length) {
      e.armored = false
      net.restore = e.age + [10, 8.5, 8][level]
      this.emit('shatter', e)
      return
    }
    if (this.well || e.age < net.nextLive) return
    // Always leave one link safe to cut, unless it is the last one and has to be timed.
    const live = Math.min(level === 2 ? 2 : 1, Math.max(1, standing.length - 1))
    const warning = [1.15, 1, .95][level]
    for (let i = 0; i < live; i++) {
      const link = standing[net.turn++ % standing.length]
      link.rail = { boss: e, from: link.head, target: link.anchor, segment: true, gun: 0, halfWidth: 10, damage: 16,
        warning, countdown: warning, tint: 'crimson' }
      this.rails.push(link.rail)
    }
    net.nextLive = e.age + [2.8, 2.5, 2.6][level]
  }

  private advanceCitadel(e: Enemy) {
    if (e.age < 1.4) return
    if (!this.barriers.length && !this.rubble.length) {
      this.barriers = columnSites.map(x => ({ x, y: columnRow, w: 17, h: 30, style: 'column' as const }))
    }
    for (const column of this.barriers) {
      if (column.doomed === undefined || e.age < column.doomed) continue
      this.barriers = this.barriers.filter(b => b !== column)
      this.rubble.push({ x: column.x, y: columnRow })
      this.emit('topple', column)
    }
  }

  private fireMortar(e: Enemy, flight: number) {
    const lead = { x: this.player.x + this.playerVx * .5, y: this.player.y }
    this.lob(e.x, e.y + 35, lead, flight)
    this.emit('plasma', e)
  }

  private lob(x: number, y: number, target: Point, flight: number) {
    const land = { x: clamp(target.x, 26, 454), y: clamp(target.y, 60, 598) }
    this.shots.push({ kind: 'orb', weapon: 'plasma', x, y, vx: (land.x - x) / flight, vy: (land.y - y) / flight,
      lobbed: true, fuse: flight, flight, land })
  }

  private advanceTollGate(e: Enemy, dt: number, level: number) {
    if (e.age < 1.4) return
    const gate = this.tollGate ??= { open: [2], shift: e.age + 6.5, warn: 1.3, shifts: 0, age: 0 }
    gate.age += dt
    if (!gate.next && e.age >= gate.shift - gate.warn) {
      // Never reopen a lane next to the old one, so every move is a real relocation.
      const from = gate.open[0]
      const lane = (from + [3, 2, 4][gate.shifts % 3]) % gateLanes
      const spare = (lane + 3) % gateLanes
      gate.next = level >= 2 ? [lane, spare === from ? (lane + 2) % gateLanes : spare] : [lane]
    }
    if (gate.next && e.age >= gate.shift) {
      gate.open = gate.next
      gate.next = undefined
      gate.shifts++
      gate.shift = e.age + [6.5, 3.2, 3.6][level]
      gate.warn = level ? 1.05 : 1.3
    }
    if (this.barriers.length !== gateLanes - gate.open.length || this.barriers.some(b => gate.open.includes(Math.floor(b.x / laneWidth)))) {
      this.barriers = Array.from({ length: gateLanes }, (_, lane) => lane)
        .filter(lane => !gate.open.includes(lane))
        .map(lane => ({ x: laneX(lane), y: gateRow, w: laneWidth / 2, h: 12, style: 'shutter' as const }))
    }
    return gate
  }

  private bossEscort(boss: Enemy) {
    const threshold = this.tier < 2 ? .68 : .84
    if (boss.hp > boss.maxHp * threshold) return
    boss.nextEscort ??= Math.max(boss.age + 4.8, 6)
    if (boss.age < boss.nextEscort) return
    const overdrive = boss.hp <= boss.maxHp / 4
    const interval = this.tier === 0 ? (overdrive ? 9.5 : 11)
      : this.tier === 1 ? (overdrive ? 8.8 : 10.2)
      : Math.max(7.2, 9.6 - this.tier * .45 - (overdrive ? 1.1 : 0))
    boss.nextEscort = boss.age + interval
    if (this.enemies.length >= 4) return
    const roster: [Kind, Kind] = (() => {
      switch (this.stage?.terrain) {
        case 'strait': return overdrive ? ['interceptor', 'scout'] : ['scout', 'scout']
        case 'valley': return overdrive ? ['skimmer', 'skimmer'] : ['skimmer', 'scout']
        case 'reef': return overdrive ? ['hunter', 'interceptor'] : ['skimmer', 'interceptor']
        case 'hills': return overdrive ? ['hunter', 'interceptor'] : ['interceptor', 'skimmer']
        case 'city': return overdrive ? ['hunter', 'interceptor'] : ['skimmer', 'interceptor']
        case 'lake': return overdrive ? ['skimmer', 'hunter'] : ['wing', 'interceptor']
        default: return overdrive ? ['hunter', 'interceptor'] : ['skimmer', 'interceptor']
      }
    })()
    const flankX = this.tier === 1 ? [132, 348] : [84, 396]
    for (const [i, kind] of roster.entries()) {
      const x = flankX[i]
      const { h, hp, delay } = fleet[kind]
      this.enemies.push({ kind, x, y: -h - 18, hp, maxHp: hp, origin: x, age: 0,
        flash: 0, windup: 0, nextVolley: delay, volleys: 0 })
    }
  }

  private missile(x: number, y: number, direction: number) {
    this.shots.push({ kind: 'orb', weapon: 'missile', x, y, vx: direction * 75, vy: 178, guidance: 1.25 })
    this.emit('rocket', { x, y })
  }

  private dumbfire(x: number, y: number, angle: number, pace = 1) {
    this.hostileShot('dumbfire', x, y, angle, Math.round(138 * pace), {
      accel: Math.round(240 * pace),
      maxSpeed: Math.round(288 * pace),
    })
  }

  private hostileShot(
    weapon: HostileWeapon,
    x: number,
    y: number,
    angle: number,
    speed: number,
    extra: Partial<Round> = {},
  ) {
    const vx = Math.sin(angle) * speed
    const vy = Math.cos(angle) * speed
    this.shots.push({ kind: 'orb', weapon, x, y, vx, vy, ...extra })
  }

  private bossSpecial(e: Enemy, stage?: Stage) {
    const overdrive = e.hp <= e.maxHp / 4
    const count = e.specialCount ?? 0
    e.specialCount = count + 1
    const terrain = stage?.terrain
    const tint: RailTint = terrain === 'reef' ? 'cyan'
      : terrain === 'hills' ? 'amber'
      : terrain === 'lake' ? 'jade'
      : 'crimson'
    const margin = terrain === 'lake' ? 90 : 0
    const x = clamp(this.player.x, 26 + margin, 454 - margin)
    const pair = () => {
      for (const side of [-1, 1]) this.missile(e.x + side * 60, e.y + 35, side)
    }
    const rail = (offset: number, warning: number, delay = 0, gun = Math.sign(offset) * 59) => {
      const target = { x: clamp(x + offset, 26, 454), y: this.player.y }
      this.rails.push({ boss: e, target, gun, warning, countdown: warning + delay, tint })
    }
    switch (terrain) {
      case 'strait': {
        // Closed shutters fire down the lane you hide in, never down an open one.
        const gate = this.tollGate
        const lane = Math.floor(clamp(this.player.x, 0, 479) / laneWidth)
        if (gate && !gate.open.includes(lane) && !gate.next?.includes(lane)) {
          this.rails.push({ boss: e, from: { x: laneX(lane), y: gateRow + 12 }, target: { x: laneX(lane), y: 640 },
            gun: 0, halfWidth: 30, damage: 18, warning: .95, countdown: .95, tint })
        }
        if (overdrive && !this.enemies.some(t => t.kind === 'tug')) {
          const x = laneX(gate?.open[1] ?? gate?.open[0] ?? 2)
          const { hp } = fleet.tug
          this.enemies.push({ kind: 'tug', x, y: -20, hp, maxHp: hp, origin: x, age: 0, flash: 0, windup: 0, nextVolley: Infinity, volleys: 0 })
        }
        e.nextSpecial = e.age + (overdrive ? 2.1 : 2.6)
        break
      }
      case 'valley':
        // Kestrel's runs escalate on hull alone; this only marks the phase for the HUD.
        e.nextSpecial = e.age + (overdrive ? 2 : 2.4)
        break
      case 'reef':
        // In the rip, a beam fires down the channel. It starts above the water, where the lift leaves a drifting jet.
        if (this.tide?.rip) {
          this.rails.push({ boss: e, from: { x: 240, y: waterline - 60 }, target: { x: 240, y: 640 }, gun: 0,
            halfWidth: (channelWidth - 14) * horizontal, damage: 18, warning: .95, countdown: .95, tint })
        }
        e.nextSpecial = e.age + (overdrive ? 2.8 : 3.2)
        break
      case 'hills': {
        // Demolition: the column sheltering the jet glows, then the beam brings it down and carries on behind it.
        const standing = this.barriers.filter(b => b.doomed === undefined)
        if (standing.length > (overdrive ? 1 : 2)) {
          const column = standing.reduce((a, b) => Math.abs(a.x - this.player.x) < Math.abs(b.x - this.player.x) ? a : b)
          const warning = overdrive ? .95 : 1.15
          column.doomed = e.age + warning
          this.rails.push({ boss: e, target: { x: column.x, y: column.y }, gun: 0, halfWidth: 13, damage: 18,
            warning, countdown: warning, tint: 'amber' })
        }
        e.nextSpecial = e.age + (overdrive ? 3.4 : 4.4)
        break
      }
      case 'lake': {
        // Leave room to telegraph each reflected strike before Echo reaches its recorded position.
        const tape = this.tape
        const cueWarning = overdrive ? 1.01 : .86
        const lag = overdrive ? .55 : 0
        const latest = tapeLength - cueWarning * (1 + rewindRate)
        if (!tape || tape.rewinding || tape.t >= latest) {
          e.nextSpecial = e.age + .15
          break
        }
        for (const [offset, delay] of overdrive ? [[0, 0], [count % 2 ? 88 : -88, lag]] : [[0, 0]]) {
          if (tape.t + delay >= latest) continue
          rail(offset, cueWarning, delay)
          const { target, gun } = this.rails[this.rails.length - 1]
          tape.cues.push({ at: tape.t + cueWarning + delay, target, gun, warning: cueWarning })
        }
        e.nextSpecial = e.age + (overdrive ? 1.15 : 3)
        break
      }
      case 'city':
        // Nightfall's shield does the work; the seekers just keep the jet moving through his wires.
        pair()
        e.nextSpecial = e.age + (overdrive ? 3.4 : 4.2)
        break
      default:
        if (overdrive) {
          const direction = x < 240 ? 1 : -1
          for (let i = 0; i < 3; i++) rail(i * 66 * direction, .78, i * .32, (i - 1) * 59 * direction)
          pair()
          e.nextSpecial = e.age + 1.95
        } else {
          rail(-52, .88)
          rail(52, .88)
          this.missile(e.x, e.y + 35, 0)
          e.nextSpecial = e.age + 2.4
        }
        break
    }
  }

  private bossVolley(e: Enemy) {
    const overdrive = e.hp <= e.maxHp / 4
    const enraged = e.hp <= e.maxHp / 2
    const phase = e.volleys % 8
    const y = e.y + 35
    e.nextVolley = e.age + (overdrive ? .56 : enraged ? .68 : .84)
    const aim = Math.atan2(this.player.x - e.x, this.player.y - y)
    switch (this.stage?.terrain) {
      case 'strait': {
        // Gatekeeper fires through his own gate: the shutters swallow whatever misses the open lane.
        e.nextVolley = e.age + (overdrive ? .62 : enraged ? .72 : .86)
        const gate = this.tollGate
        const settled = gate && !gate.next && gate.open.some(lane => Math.abs(laneX(lane) - e.x) < 4)
        // The red nose still means move: the spinal rail fires straight down the open lane.
        const clear = gate && e.age + 1.05 + railDuration < gate.shift - gate.warn
        if (settled && clear && phase === 5 && !this.well && !this.rails.length) {
          this.rails.push({ boss: e, target: { x: e.x, y: 640 }, gun: 0, warning: 1.05, countdown: 1.05, tint: 'crimson' })
        }
        if (phase % 3 === 2) {
          this.fan(e.x, y + 10, aim, overdrive ? 5 : 3, .2, overdrive ? 212 : 194, 'plasma')
          this.emit('plasma', e)
        } else {
          this.fan(e.x, y + 8, clamp(aim, -.3, .3), overdrive ? 4 : 3, .12, overdrive ? 242 : 224, 'sabot')
        }
        return
      }
      case 'valley': {
        // Kestrel only shoots from the perch: sparse pellets, so the run is the threat.
        e.nextVolley = e.age + (overdrive ? .62 : enraged ? .72 : .86)
        if (e.run || e.age < 2) return
        this.fan(e.x, y + 6, aim, overdrive ? 5 : 3, .24, overdrive ? 214 : 200, 'bullet')
        return
      }
      case 'reef': {
        // Riptide: slow curtains with one gap. The gap is led through the water so it arrives beside the jet: hold your ground and slip in.
        e.nextVolley = e.age + (overdrive ? .8 : enraged ? .9 : 1)
        if (e.volleys % 3 === 2) {
          for (const side of [-1, 1]) {
            const prong = e.x + side * 59
            this.fan(prong, y, Math.atan2(this.player.x - prong, this.player.y - y), 2, .2, 220, 'energy')
          }
          this.emit('blaster', e)
          return
        }
        const speed = overdrive ? 162 : 150
        const gapX = clamp(this.player.x + (e.volleys % 2 ? 46 : -46), 60, 420)
        const gap = this.aimThroughTide({ x: e.x, y: y + 6 }, gapX, Math.max(this.player.y, y + 80), speed, e.level ?? 0)
        for (let i = 0; i < 15; i++) {
          const angle = (i - 7) * .1
          if (Math.abs(angle - gap) < .11) continue
          this.hostileShot('pulse', e.x, y + 6, angle, speed)
        }
        return
      }
      case 'hills': {
        // Sandstorm: a wingspan curtain the columns cast shadows in, and mortars that land behind cover.
        e.nextVolley = e.age + (overdrive ? .72 : enraged ? .8 : .9)
        const offset = e.volleys % 2 ? .5 : 0
        const sweep = overdrive ? Math.sin(e.age * 1.4) * .32 : 0
        for (let i = 0; i < 10; i++) {
          const k = (i + offset) / 9.5 * 2 - 1
          this.hostileShot('bullet', e.x + k * 84, y + 6, sweep + k * .62, overdrive ? 206 : 190)
        }
        if (e.volleys % (overdrive ? 1 : enraged ? 2 : 3) === 0) {
          this.fireMortar(e, overdrive ? 1 : 1.15)
        }
        return
      }
      case 'lake': {
        const tape = this.tape
        if (!tape) {
          e.nextVolley = Math.max(e.age + .1, 2.5)
          return
        }
        if (tape.rewinding) {
          // Overdrive adds a live shot over the replay; it carries no tape, so it flies on.
          if (overdrive) this.fan(e.x, y + 9, aim, 2, .19, 236, 'sabot')
          e.nextVolley = e.age + Math.min(overdrive ? 1.2 : Infinity, tape.t / rewindRate + .2)
          return
        }
        e.nextVolley = e.age + (overdrive ? .56 : enraged ? .64 : .74)
        const recorded = this.shots.length
        const side = phase % 2 ? 1 : -1
        // Aimed from the gun itself with an odd count, so a parked jet is always in the way of one round.
        const gun = e.x + side * 59
        this.fan(gun, y, Math.atan2(this.player.x - gun, this.player.y - y), overdrive ? 5 : 3, .21, 220, 'energy')
        this.fan(e.x - side * 59, y, side * .34, 3, .26, 176, 'pulse')
        if (phase % 4 === 2) this.fan(e.x, y + 9, aim, 2, .19, 256, 'sabot')
        for (const s of this.shots.slice(recorded)) if (s.kind === 'orb') s.tape = 0
        return
      }
      case 'city': {
        // Nightfall: aimed bursts while his links hold, the full arsenal once the shield is down and he can be hurt.
        if (e.armored) {
          e.nextVolley = e.age + (overdrive ? .7 : .72)
          if (e.volleys % 3 === 2) {
            this.fan(e.x, y + 12, (phase % 2 ? 1 : -1) * .1, overdrive ? 8 : 6, .26, 180, 'pulse')
          } else {
            const bay = e.x + (e.volleys % 2 ? 60 : -60)
            this.fan(bay, y, Math.atan2(this.player.x - bay, this.player.y - y), 3, .2, 224, 'energy')
            this.emit('blaster', e)
          }
          return
        }
        e.nextVolley = e.age + (overdrive ? .62 : enraged ? .7 : .8)
        if (phase % 4 === 0) this.missile(e.x, y, 0)
        if (phase % 2 === 0) {
          for (const side of [-1, 1]) {
            const bay = e.x + side * 60
            const bayAim = Math.atan2(this.player.x - bay, this.player.y - y)
            this.dumbfire(bay, y, bayAim * .8, overdrive ? 1.12 : 1.04)
          }
          this.emit('pod', e)
          this.fan(e.x, y + 10, aim, 3, .22, 232, 'energy')
        } else {
          this.fan(e.x, y + 12, (phase - 4) * .06, overdrive ? 9 : 7, .22, 188, 'pulse')
        }
        return
      }
    }
    // Arcade Dreadnought: multi-battery heavy warship arsenal
    if (phase < 3) {
      for (const side of [-1, 1]) {
        const gun = e.x + side * 60
        const wingAim = Math.atan2(this.player.x - gun, this.player.y - y)
        this.fan(gun, y, wingAim, overdrive ? 3 : 2, .24, 226, 'bullet')
        if (phase === 1) this.dumbfire(gun, y, wingAim * .75, 1.05)
      }
    } else if (phase < 6) {
      this.fan(e.x, y + 14, (phase - 4) * .11, overdrive ? 11 : 9, .21, 184, 'pulse')
    } else {
      for (const side of [-1, 1]) {
        this.fan(e.x + 60 * side, y, side * (phase === 6 ? -.44 : .24), overdrive ? 5 : 4, .22, 206, 'plasma')
      }
    }
  }

  private fan(x: number, y: number, angle: number, count: number, gap: number, speed: number, weapon: HostileWeapon = 'orb') {
    for (let i = 0; i < count; i++) {
      const a = angle + (i - (count - 1) / 2) * gap
      this.hostileShot(weapon, x, y, a, speed)
    }
  }

  private moveShot(s: Shot, dt: number) {
    if (this.status !== 'playing') return false
    if (s.kind === 'swarm') return this.guideMissile(s, dt)
    if (s.kind === 'orb' && this.well) return !this.attract(this.well, s, dt, true)
    if (s.kind === 'orb' && s.tape !== undefined && this.tape) {
      s.tape += this.tape.rewinding ? -dt * rewindRate : dt
      if (s.tape <= 0) return false
    }
    if (s.kind === 'orb' && s.fuse !== undefined) {
      s.x += dt * s.vx
      s.y += dt * s.vy
      s.fuse -= dt
      if (s.fuse > 0) return true
      this.emit('mortar', s)
      if (Math.hypot(this.player.x - s.x, this.player.y - s.y) < mortarRadius) this.hurt(16)
      return false
    }
    if (s.guidance) {
      // Commit to the last heading before reaching the jet so a late turn evades the missile.
      s.guidance = this.player.y - s.y < 115 ? 0 : Math.max(0, s.guidance - dt)
      const desired = clamp((this.player.x - s.x) * 2.2, -175, 175)
      s.vx += clamp(desired - s.vx, -300 * dt, 300 * dt)
    }
    if (s.accel) {
      const speed = Math.hypot(s.vx, s.vy)
      if (speed > 0 && speed < (s.maxSpeed ?? 320)) {
        const next = Math.min(s.maxSpeed ?? 320, speed + s.accel * dt)
        const ratio = next / speed
        s.vx *= ratio
        s.vy *= ratio
      }
    }
    if (s.kind === 'orb' && this.tide && !s.guidance) s.x += this.drift(s.x, s.y).x * dt
    if (s.kind === 'slug') {
      // Integrate sideways drag without coupling airborne rounds to later steering.
      const nextVx = s.vx * Math.exp(-lateralDrag * dt)
      s.x += (s.vx - nextVx) / lateralDrag
      s.vx = nextVx
    } else {
      s.x += dt * s.vx
    }
    s.y += dt * s.vy
    if (s.x < -15 || s.x > 495 || s.y < -20 || s.y > 658) return s.kind === 'orb' && s.tape !== undefined
    if ((s.kind !== 'orb' || !s.lobbed) && this.barrierAt(s.x, s.y)) {
      if (s.kind !== 'orb') this.emit('deflect', s)
      return false
    }
    if (s.kind === 'orb') {
      if (this.eclipse.charge && this.eclipse.captured < 8 &&
        Math.hypot((s.x - this.player.x) * horizontal, (s.y - this.player.y) * vertical) <= eclipseRadius) {
        this.emit('capture', s, ++this.eclipse.captured)
        return false
      }
      if (Math.hypot(this.player.x - s.x, this.player.y - s.y) >= 13) return true
      const hitDamage = s.guidance !== undefined || s.weapon === 'plasma' ? 16
        : s.weapon === 'dumbfire' ? 14
        : 12
      this.hurt(hitDamage)
      return false
    }
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.y < 0) continue
      const { w, h } = fleet[e.kind]
      if (Math.abs(s.x - e.x) <= w + 2 && Math.abs(s.y - e.y) <= h + 7) {
        this.damage(e, s.kind === 'salvo' ? 3 : 1, s)
        return false
      }
    }
    return true
  }

  // Nukes and the Horizon collapse breach boss armor, so saving one stays a real answer to a shielded phase.
  private damage(e: Enemy, amount: number, at: Point, implosion = false, breach = false) {
    if (e.armored && !breach) {
      this.emit('deflect', at)
      return
    }
    e.hp -= amount
    e.flash = 0.055
    if (e.hp > 0) {
      this.emit('hit', at)
      return
    }
    const value = this.reward(fleet[e.kind].reward)
    this.credits += value
    this.events.push({ kind: 'explode', target: e.kind, x: e.x, y: e.y, value, implosion })
    if (e.kind === 'boss') this.status = 'won'
    else if (++this.kills % (this.stage ? 13 + this.tier : 8) === 0) this.repairs.push({ x: e.x, y: e.y })
  }

  private hurt(amount: number) {
    if (this.invincible > 0 || this.status !== 'playing') return
    const absorbed = Math.min(this.reserve, amount)
    this.reserve -= absorbed
    this.hp = Math.max(0, this.hp - (amount - absorbed))
    if (this.repair && this.hp > 0 && this.hp <= 100 - packSize) {
      this.repair = false
      this.hp += packSize
      this.emit('repair', this.player, packSize)
    }
    if (!this.hp && this.lives > 0) {
      this.lives--
      this.hp = 100
      this.invincible = 3
      this.emit('revive', this.player)
      return
    }
    this.invincible = 1.25
    this.emit('hurt', this.player)
    if (this.hp === 0) this.status = 'lost'
  }
}
