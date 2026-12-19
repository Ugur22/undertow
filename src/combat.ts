import type { Pilot, Stage } from './campaign'

type Point = { x: number; y: number }
export type Loadout = 'slug' | 'salvo' | 'laser' | 'spread' | 'rocket' | 'tracker' | 'eclipse' | 'broadside'
type Input = { dx: number; dy: number; fire: boolean; bomb: boolean; horizon?: boolean }
type Shot = Point & { kind: 'slug' | 'salvo' | 'spread' | 'rocket' | 'orb'; vx: number; vy: number; payload?: 'broadside'; guidance?: number }
type Core = Point & { age: number; strikes?: Point[] }
export type Well = Point & { age: number }
type Beam = { offset: number; to?: Point; life: number }
type Rail = { boss: Enemy; target: Point; gun: number; countdown: number; warning: number }
type CombatEvent = Point & {
  kind: 'shoot' | 'hit' | 'explode' | 'hurt' | 'release' | 'link' | 'ignite' | 'bomb' | 'hyper' | 'repair' | 'armor' | 'rocket' | 'boss' | 'laser' | 'tracker' | 'lance' | 'charge' | 'rail' | 'credit' | 'life' | 'revive' | 'capture' | 'eclipse' | 'broadside' | 'horizon' | 'collapse'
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
  boss:   { w: 95, h: 59, hp: 1150, reward: 500, delay: 2.2 },
}
const terrainTier: Record<Stage['terrain'], number> = { strait: 0, valley: 1, reef: 2, dunes: 3, city: 4 }
type Kind = keyof typeof fleet
export const viewWidth = 600
export const viewHeight = 480
export const horizontal = viewWidth / 480
export const vertical = viewHeight / 640
const flightSpeed = 330
export const lanceOffset = 19.2
export const lanceDuration = .58
export const lanceWarning = .85
export const railHalfWidth = 15
export const railDuration = .32
export const railCharge = .3
export const surgeDuration = 10
export const eclipseDuration = 1.75
const eclipseCooldown = 1.5
export const eclipseRadius = 74
export const broadsideDelay = .2
export const strikeDuration = .18
const broadsideRange = 150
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
const rocketMount = { x: 0, y: -24 }
const salvoMount = { x: 19, y: -14 }
const spreadMount = { x: 20, y: -6 }
const cannonCarry = .52
const lateralDrag = 6

export function cannonPlacement(loadout: Loadout, surging = false): CannonPlacement {
  if (surging || loadout === 'laser' || loadout === 'salvo' || loadout === 'spread') return 'inner'
  return 'wing'
}
type Enemy = Point & {
  sidestep?: number
  diveX?: number
  nextSpecial?: number
  specialCount?: number
  nextEscort?: number
  kind: Kind; origin: number; age: number; hp: number; maxHp: number
  flash: number; windup: number; nextVolley: number; volleys: number
}
export function firingLances(enemy: Enemy) {
  return enemy.kind === 'lancer' && enemy.age >= enemy.nextVolley && enemy.age < enemy.nextVolley + lanceDuration
}

// The airframe stretches horizontally, so the gun heights stay in sprite pixels.
export function railPath({ boss, gun, target, countdown }: Rail) {
  const x = (boss.x + gun) * horizontal
  const y = boss.y * vertical + (gun ? 31 : 54)
  const dx = target.x * horizontal - x
  // Limit inward shots so a close pass can't turn a wing gun through the nose.
  const dy = Math.max(1, Math.abs(dx) * .5, target.y * vertical - y)
  const distance = Math.hypot(dx, dy)
  const ux = dx / distance, uy = dy / distance
  const side = ux < 0 ? -x / ux : (viewWidth - x) / ux
  const reach = Math.min(side, (viewHeight - y) / uy) + railHalfWidth
  const length = countdown > 0 ? reach : reach * Math.min(1, -countdown / .06)
  return { x, y, ux, uy, length }
}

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
        // Act I: Bosphorus Patrol & Maiden's Tower (0–28s)
        arrow(0, 240)
        echelon(3.2, 'scout', 80, 75, 5, .34)
        line(6, 'interceptor', [395, 95], .65)
        pincer(9, 'wing', 75, 165, .45)
        arrow(12.2, 175)
        corridor(14.5, 'turret', [140, 340], 'interceptor', [85, 395], .75)
        escort(18, 'heli', 240, 'wing', 110, .4)
        echelon(21, 'scout', 410, -76, 5, .32)
        corridor(23.5, 'turret', [95, 240, 385], 'interceptor', [240], .9)
        line(26.8, 'heli', [105, 375], .5)

        // Act II: Tanker Channel Blockade (29–58s)
        escort(30, 'heavy', 240, 'wing', 120, .45)
        line(33.2, 'interceptor', [390, 90, 240], .46)
        arrow(36, 305)
        corridor(38.8, 'turret', [85, 240, 395], 'skimmer', [155, 325], .85)
        echelon(42.8, 'scout', 70, 68, 6, .28)
        line(45.2, 'interceptor', [105, 375], .42)
        escort(48, 'heavy', 150, 'heli', 85, .45)
        escort(51.2, 'heavy', 330, 'wing', 85, .42)
        line(54.8, 'interceptor', [240, 80, 400], .46)

        // Act III: Bridge Narrows Gauntlet (59–84s)
        corridor(58.5, 'lancer', [160, 320], 'interceptor', [240, 95], .95)
        echelon(62.8, 'wing', 95, 96, 4, .35)
        escort(66.2, 'heavy', 330, 'heli', 95, .42)
        arrow(69.5, 180)
        corridor(71.5, 'turret', [105, 240, 375], 'interceptor', [75, 405, 240], .8)
        line(76.5, 'heavy', [145, 335], .65)
        corridor(79.8, 'lancer', [240], 'wing', [85, 395], .85)
        line(83.2, 'heli', [135, 345], .45)
        line(90, 'boss', [240])
        break

      case 'valley':
        // Act I: Balloon Slalom & Uçhisar Approach (0–36s)
        line(0, 'heli', [85, 395], .65)
        arrow(2.2, 175)
        line(4.5, 'skimmer', [240, 360], .55)
        pincer(7.5, 'wing', 75, 185, .45)
        line(10.5, 'interceptor', [65, 415], .5)
        echelon(13, 'scout', 65, 70, 6, .3)
        escort(16, 'heli', 240, 'skimmer', 120, .45)
        arrow(19.5, 305)
        line(22, 'interceptor', [385, 95], .5)
        pincer(25, 'skimmer', 95, 190, .48)
        escort(28.5, 'heavy', 240, 'heli', 130, .55)
        corridor(32.5, 'turret', [120, 360], 'interceptor', [240], 1)

        // Act II: Canyon Crosswinds (37–74s)
        echelon(37, 'wing', 395, -78, 5, .35)
        line(40.5, 'skimmer', [130, 240, 350], .42)
        corridor(44, 'lancer', [240], 'interceptor', [90, 390], 1.1)
        escort(48, 'heavy', 155, 'wing', 82, .4)
        echelon(51.5, 'scout', 415, -68, 6, .28)
        escort(54.5, 'heavy', 325, 'skimmer', 86, .4)
        line(58, 'heli', [75, 240, 405], .55)
        line(61.5, 'interceptor', [405, 75, 240], .48)
        corridor(65, 'turret', [95, 240, 385], 'skimmer', [165, 315], .95)
        pincer(69.5, 'wing', 70, 170, .4)

        // Act III: Hidden Cargo Convoy (75–105s)
        corridor(74.5, 'lancer', [145, 335], 'skimmer', [240], 1.1)
        line(78.5, 'heavy', [135, 345], .7)
        line(81, 'interceptor', [80, 400], .45)
        arrow(83.5, 175)
        arrow(85, 305)
        escort(88, 'heavy', 240, 'skimmer', 115, .4)
        line(91.5, 'heli', [95, 385, 185, 295], .5)
        corridor(95.5, 'lancer', [240], 'interceptor', [110, 370], .95)
        pincer(99, 'skimmer', 85, 180, .42)
        escort(102.5, 'heavy', 240, 'wing', 125, .4)
        line(112, 'boss', [240])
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
        line(130, 'boss', [240])
        break

      case 'dunes':
        // Act I: Red Canyon Laser Gates (0–48s)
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
        line(148, 'boss', [240])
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
        line(54, 'turret', [405, 295, 185, 75], .52)
        escort(57.5, 'heavy', 240, 'lancer', 120, .45)
        line(61.5, 'heli', [90, 240, 390], .42)
        line(64.5, 'hunter', [80, 400], .55)
        line(67.5, 'interceptor', [395, 85, 295, 185], .36)
        echelon(71, 'skimmer', 90, 100, 4, .32)
        corridor(74.5, 'lancer', [155, 325], 'hunter', [240], .85)
        line(78.5, 'heavy', [135, 345], .55)
        echelon(81.5, 'scout', 425, -74, 6, .25)
        corridor(84.5, 'turret', [75, 185, 295, 405], 'interceptor', [135, 345], .9)
        pincer(89, 'skimmer', 75, 175, .36)
        line(92.5, 'lancer', [85, 240, 395], .44)
        escort(96.5, 'heavy', 150, 'hunter', 90, .4)
        escort(100, 'heavy', 330, 'heli', 90, .4)
        pincer(104, 'wing', 65, 155, .32)
        line(107.5, 'interceptor', [70, 410, 240], .4)

        // Act III: Nightfall Autonomous Squadron (113–160s)
        corridor(112, 'lancer', [120, 240, 360], 'hunter', [85, 395], .9)
        line(116.5, 'heavy', [135, 345], .5)
        pincer(119.5, 'skimmer', 80, 180, .35)
        line(123, 'turret', [70, 240, 410], .48)
        line(126, 'hunter', [115, 240, 365], .52)
        line(129.5, 'interceptor', [65, 415, 165, 315], .35)
        escort(133.5, 'heavy', 240, 'lancer', 130, .45)
        line(137.5, 'heli', [85, 190, 290, 395], .38)
        echelon(141, 'wing', 70, 85, 5, .28)
        corridor(144.5, 'turret', [95, 200, 280, 385], 'hunter', [140, 340], .85)
        line(149, 'lancer', [100, 240, 380], .42)
        line(152.5, 'heavy', [140, 340], .5)
        line(155.5, 'interceptor', [80, 400, 240], .38)
        pincer(158.5, 'skimmer', 90, 190, .35)
        line(168, 'boss', [240])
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
const approach = 2.4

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
  lives = 0
  pickups: Bonus[] = []
  bomb?: Point & { origin: Point; age: number; link?: Point & { at: number } }
  credits = 0
  invincible = 0
  status: 'playing' | 'won' | 'lost' = 'playing'
  player = { x: 240, y: 536 }
  enemies: Enemy[] = []
  shots: Shot[] = []
  rails: Rail[] = []
  private playerVx = 0
  beams: Beam[] = []
  eclipse = { charge: 0, captured: 0, cooldown: 0, rechargeTime: eclipseCooldown }
  arcs: { from: Point; to: Point; bend: number; life: number }[] = []
  cores: Core[] = []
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
  private weaponCooldown = 0
  private surgePulse = 0
  private surgeEnd?: number
  private kills = 0

  readonly stage?: Stage
  readonly hasSurge: boolean
  private readonly tier: number
  private readonly bonusSchedule: Bonus[]
  private readonly waves: ReturnType<typeof mission>

  constructor(loadout: Loadout, stage?: Stage, gear?: Pick<Pilot, 'owned' | 'bombs' | 'horizon'>) {
    this.stage = stage
    this.tier = stage ? terrainTier[stage.terrain] : 3
    this.bonusSchedule = stage ? campaignBonuses : arcadeBonuses
    this.waves = mission(stage)
    this.bombs = gear?.bombs ?? 0
    this.hasHorizon = gear?.horizon ?? false
    this.hasSurge = !stage || !!(gear?.owned.includes('laser') && gear.owned.includes('tracker'))
    this.loadout = loadout
  }

  private reward(value: number) { return this.stage ? Math.floor(value / campaignRewardDivisor) : value }
  get pickupValue() { return this.stage ? campaignPortraitReward : portraitReward }
  get repairAmount() {
    if (this.hp < 100) return Math.min(25, 100 - this.hp)
    return this.stage ? Math.max(0, 25 - this.reserve) : 25
  }
  get eclipseArcs() { return Math.min(3, 1 + Math.floor(3 * this.eclipse.charge / eclipseDuration)) }
  get surgeReady() { return this.hasSurge && this.surgeEnd === undefined }
  get surgeLeft() { return Math.max(0, (this.surgeEnd ?? 0) - this.time) }
  get cannonMount() { return cannonPlacement(this.loadout, this.surgeLeft > 0) }

  activateSurge() {
    if (!this.surgeReady || this.status !== 'playing') return false
    this.surgeEnd = this.time + surgeDuration
    this.weaponCooldown = 0
    return true
  }

  step(dt: number, input: Input) {
    this.events.length = 0
    if (this.status !== 'playing') return
    this.time += dt
    this.scroll = this.time * 55
    this.invincible = Math.max(0, this.invincible - dt)
    const p = this.player
    const previousX = p.x
    p.x = clamp(p.x + input.dx * flightSpeed * dt / horizontal, 26, 454)
    p.y = clamp(p.y + input.dy * flightSpeed * dt / vertical, 42, 598)
    if (dt > 0) this.playerVx += ((p.x - previousX) / dt - this.playerVx) * (1 - Math.exp(-dt * 8))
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
    const waves = this.waves
    while (this.wave < waves.length && waves[this.wave].at + approach <= this.time) {
      const { kind, x } = waves[this.wave++]
      const { h, delay } = fleet[kind]
      const hp = kind === 'boss' && this.stage ? this.stage.hp : fleet[kind].hp
      this.enemies.push({ kind, x, y: -h - 28, hp, maxHp: hp, origin: x, age: 0,
        flash: 0, windup: 0, nextVolley: this.stage && kind === 'scout' ? .98 : delay, volleys: 0 })
      if (kind === 'boss') {
        // Later drops would reward stalling a short mission's boss fight.
        if (this.stage) this.nextBonus = bonuses.length
        this.emit('boss', { x, y: 0 })
      }
    }
    if (input.horizon && this.horizonReady) {
      this.horizonUsed = true
      this.well = { x: 240, y: 280, age: 0 }
      this.rails.length = 0
      this.invincible = Math.max(this.invincible, horizonDuration + .35)
      this.emit('horizon', this.well)
    }
    for (const e of this.enemies) this.advance(e, dt)
    if (this.well) this.advanceWell(this.well, dt)
    if (this.cores.length) this.cores = this.cores.filter(core => this.advanceCore(core, dt))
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
      const before = rail.countdown
      rail.countdown -= dt
      if (rail.countdown <= -railDuration) return false
      if (rail.countdown > railCharge) return true
      const { x, y, ux, uy, length } = railPath(rail)
      if (before > railCharge) this.emit('charge', { x: x / horizontal, y: y / vertical })
      if (rail.countdown > 0) return true
      if (before > 0) this.emit('rail', { x: x / horizontal, y: y / vertical })
      const dx = p.x * horizontal - x, dy = p.y * vertical - y
      const along = dx * ux + dy * uy
      const across = dx * uy - dy * ux
      if (along >= 0 && along <= length && Math.abs(across) < railHalfWidth) this.hurt(18)
      return true
    })
    this.shots = this.shots.filter(s => this.moveShot(s, dt))
    this.enemies = this.enemies.filter(e => {
      if (e.hp <= 0 || e.y > 680) return false
      if (!this.well && firingLances(e)
        && p.y > e.y + 21 && Math.abs(Math.abs(p.x - e.x) - lanceOffset) < 9) this.hurt(14)
      const { w, h } = fleet[e.kind]
      if (Math.abs(e.x - p.x) < w && Math.abs(e.y - p.y) < h) this.hurt(20)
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
      this.shots.length = 0
      this.beams.length = 0
      this.arcs.length = 0
      this.repairs.length = 0
      this.pickups.length = 0
      this.rails.length = 0
      this.cores.length = 0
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
    this.rails.length = 0
    this.shots = this.shots.filter(s => s.kind !== 'orb')
    for (const e of this.enemies) if (e.y >= 0 && e.hp > 0) this.damage(e, bomb.link ? 64 : 32, e)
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
      this.damage(e, e.kind === 'boss' ? horizonBossDamage : e.hp, e, e.kind !== 'boss')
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

  private advanceCore(core: Core, dt: number) {
    core.age += dt
    if (core.strikes) return core.age < broadsideDelay + strikeDuration
    // At 120 Hz, 24 ticks sum to just under 200 ms.
    if (core.age + Number.EPSILON < broadsideDelay) return true
    core.strikes = []
    for (const side of [-1, 1]) {
      let nearest: Enemy | undefined
      let best = broadsideRange
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.y < 0 || e.y >= 640) continue
        // Keep the 45° flanks symmetric in the projected flight area.
        const dx = (e.x - core.x) * horizontal * side
        const dy = (e.y - core.y) * vertical
        if (dx <= 0 || Math.abs(dy) > dx) continue
        const distance = Math.hypot(dx, dy)
        if (distance > best) continue
        best = distance
        nearest = e
      }
      if (nearest) {
        core.strikes.push({ x: nearest.x, y: nearest.y })
        this.damage(nearest, 3, nearest)
      }
    }
    if (!core.strikes.length) return false
    this.emit('broadside', core, core.strikes.length)
    return true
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

  private fire(held: boolean, dt: number) {
    this.gun -= dt
    this.weaponCooldown -= dt
    const surging = this.surgeLeft > 0
    if (surging) {
      this.surgePulse -= dt
      if (this.surgePulse <= 0) {
        this.fireLaser('tracker')
        this.fireLaser('laser')
        this.surgePulse += .4
      }
    }
    if (!held || this.gun > 0) return
    const { x, y } = this.player
    this.gun = 0.095
    this.emit('shoot', this.player)
    const mount = this.cannonMount === 'inner' ? innerCannon : wingCannon
    const payload = !surging && this.loadout === 'broadside' ? this.loadout : undefined
    for (const side of [-1, 1]) {
      this.shots.push({ kind: 'slug', payload, x: x + side * mount.x, y: y + mount.y, vx: this.cannonSpeed * cannonCarry, vy: -690 })
      if (!surging && this.weaponCooldown <= 0 && this.loadout === 'spread') {
        this.shots.push({ kind: 'spread', x: x + side * spreadMount.x, y: y + spreadMount.y, vx: side * 176, vy: -585 })
      }
    }
    if (surging || this.weaponCooldown > 0) return
    switch (this.loadout) {
      case 'spread':
        this.weaponCooldown = .18
        break
      case 'rocket':
        this.shots.push({ kind: 'rocket', x: x + rocketMount.x, y: y + rocketMount.y, vx: 0, vy: -470 })
        this.emit('rocket', this.player)
        this.weaponCooldown = .76
        break
      case 'salvo':
        for (const side of [-1, 1]) {
          this.shots.push({ kind: 'salvo', x: x + side * salvoMount.x, y: y + salvoMount.y, vx: 0, vy: -560 })
        }
        this.emit('rocket', this.player)
        this.weaponCooldown = 1.08
        break
      case 'laser':
      case 'tracker':
        if (this.fireLaser(this.loadout)) this.weaponCooldown = this.loadout === 'tracker' ? .38 : .4
        break
    }
  }

  private fireLaser(kind: 'laser' | 'tracker') {
    const tracking = kind === 'tracker'
    const from = { x: this.player.x, y: this.player.y + (tracking ? noseLaser.y : wingLaser.y) }
    const targets = this.enemies.filter(e => e.hp > 0 && e.y >= 0 && e.y < from.y)
    if (tracking) {
      if (!targets.length) return
      const distance = (e: Enemy) => Math.hypot(e.x - from.x, e.y - from.y)
      const nearest = targets.reduce((a, b) => distance(a) < distance(b) ? a : b)
      const to = { x: nearest.x, y: nearest.y }
      this.beams.push({ offset: noseLaser.x, to, life: .14 })
      this.damage(nearest, 2, to)
    } else {
      for (const offset of [-wingLaser.x, wingLaser.x]) {
        this.beams.push({ offset, life: .15 })
      }
      for (const enemy of targets) {
        const x = from.x + (enemy.x < from.x ? -wingLaser.x : wingLaser.x)
        if (Math.abs(enemy.x - x) <= fleet[enemy.kind].w + 1) {
          this.damage(enemy, 3, { x, y: enemy.y })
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
            this.fan(e.x, e.y + 18, aim, this.tier >= 3 ? 3 : 1, .22, 198 + this.tier * 8)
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
        e.y += dt * 55
        break
      case 'boss': {
        const overdrive = e.hp <= e.maxHp / 4
        const enraged = e.hp <= e.maxHp / 2
        const pace = 1 + this.tier * .07 + (overdrive ? .24 : enraged ? .12 : 0)
        const lunge = overdrive ? 22 + Math.sin(t * 2.6) * 14 : enraged ? 10 + Math.sin(t * 2.2) * 10 : 0
        e.y = Math.min(108 + lunge, -59 + t * 88) + Math.sin(t * 1.8) * 12
        const sweep = Math.max(0, t - 2)
        const feint = this.stage ? Math.sin(sweep * (1.65 + this.tier * .12)) * (.44 + this.tier * .04) : Math.sin(sweep * 1.5) * .35
        const span = Math.min(150, 127 + this.tier * 5 + (overdrive ? 8 : 0))
        e.x = 240 + span * Math.sin(sweep * .68 * pace + feint)
        if (this.well) {
          const tug = horizonScale(this.well.age) * .36
          e.x += (this.well.x - e.x) * tug
          e.y += (this.well.y - e.y) * tug
        } else {
          if (enraged && t >= (e.nextSpecial ?? 0)) this.bossSpecial(e, this.stage)
          if (this.wave >= this.waves.length) this.bossEscort(e)
        }
        break
      }
    }
    e.windup = e.nextVolley - t <= 0.4 ? Math.max(0, e.nextVolley - t) : 0
    if (t < e.nextVolley) return
    if (e.kind === 'boss') {
      this.bossVolley(e)
    } else {
      const pace = 1 + this.tier * .055
      const count = {
        scout: this.tier >= 2 ? 2 : 1,
        wing: 3,
        heli: 3,
        heavy: 4,
        turret: 5,
        interceptor: 2,
        skimmer: 3,
        hunter: 3,
      }[e.kind]
      const reload = e.kind === 'interceptor' ? 1.15 : e.kind === 'wing' ? 1.18 : e.kind === 'skimmer' ? 1.32
        : e.kind === 'hunter' ? 1.58 : Math.max(1.22, 1.68 - this.tier * .09)
      e.nextVolley = e.volleys + 1 >= count ? Infinity : t + reload
      if (this.player.y > e.y + 75) {
        const aim = Math.atan2(this.player.x - e.x, this.player.y - e.y)
        if (e.kind === 'interceptor') {
          const lead = clamp(this.player.x + this.playerVx * .45, 26, 454)
          this.fan(e.x, e.y + 14, Math.atan2(lead - e.x, this.player.y - e.y), e.volleys ? 2 : 3, .19, Math.round(255 * pace))
        } else if (e.kind === 'skimmer') {
          this.fan(e.x, e.y + 10, aim, 3, .23, Math.round(224 * pace))
        } else if (e.kind === 'hunter') {
          this.missile(e.x, e.y + 16, side)
          if (e.volleys > 0 && this.tier >= 3) this.fan(e.x, e.y + 16, aim, 2, .34, Math.round(205 * pace))
        } else if (e.kind === 'heli') {
          for (const offset of [-16, 16]) this.fan(e.x + offset, e.y + 12, aim, 1, 0, Math.round(192 * pace))
          if (e.volleys > 0 && this.tier >= 1) this.fan(e.x, e.y + 14, aim, 1, 0, Math.round(212 * pace))
        } else if (e.kind === 'heavy') {
          const count = e.volleys % 2 ? 6 : 5
          this.fan(e.x, e.y + 19, aim, count, count === 6 ? .25 : .29, Math.round(178 * pace))
        } else if (e.kind === 'turret') {
          const count = e.volleys % 2 && this.tier >= 2 ? 4 : 3
          this.fan(e.x, e.y + 10, aim, count, .3, Math.round(162 * pace))
        } else if (e.kind === 'wing') {
          this.fan(e.x, e.y + 10, aim, this.tier >= 1 ? 2 : 1, .2, Math.round(224 * pace))
        } else {
          this.fan(e.x, e.y + 10, aim, this.tier >= 4 && e.volleys > 0 ? 2 : 1, .22, Math.round(186 * pace))
        }
      }
    }
    e.volleys++
  }

  private bossEscort(boss: Enemy) {
    const threshold = .84
    if (boss.hp > boss.maxHp * threshold) return
    boss.nextEscort ??= Math.max(boss.age + 4.2, 6)
    if (boss.age < boss.nextEscort) return
    const overdrive = boss.hp <= boss.maxHp / 4
    const interval = Math.max(7.2, 9.6 - this.tier * .45 - (overdrive ? 1.1 : 0))
    boss.nextEscort = boss.age + interval
    if (this.enemies.length >= 4) return
    const roster: [Kind, Kind] = (() => {
      switch (this.stage?.terrain) {
        case 'strait': return overdrive ? ['interceptor', 'interceptor'] : ['interceptor', 'wing']
        case 'valley': return overdrive ? ['hunter', 'skimmer'] : ['skimmer', 'interceptor']
        case 'reef': return overdrive ? ['hunter', 'interceptor'] : ['skimmer', 'interceptor']
        case 'dunes': return overdrive ? ['hunter', 'interceptor'] : ['interceptor', 'skimmer']
        case 'city': return overdrive ? ['hunter', 'interceptor'] : ['skimmer', 'interceptor']
        default: return overdrive ? ['hunter', 'interceptor'] : ['skimmer', 'interceptor']
      }
    })()
    for (const [i, kind] of roster.entries()) {
      const x = i === 0 ? 84 : 396
      const { h, hp, delay } = fleet[kind]
      this.enemies.push({ kind, x, y: -h - 18, hp, maxHp: hp, origin: x, age: 0,
        flash: 0, windup: 0, nextVolley: delay, volleys: 0 })
    }
  }

  private missile(x: number, y: number, direction: number) {
    this.shots.push({ kind: 'orb', x, y, vx: direction * 75, vy: 178, guidance: 1.25 })
    this.emit('rocket', { x, y })
  }

  private bossSpecial(e: Enemy, stage?: Stage) {
    const overdrive = e.hp <= e.maxHp / 4
    const count = e.specialCount ?? 0
    e.specialCount = count + 1
    const terrain = stage?.terrain
    const margin = terrain === 'city' ? 90 : terrain === 'reef' ? 48 : 0
    const x = clamp(this.player.x, 26 + margin, 454 - margin)
    const pair = () => {
      for (const side of [-1, 1]) this.missile(e.x + side * 60, e.y + 35, side)
    }
    const rail = (offset: number, warning: number, delay = 0, gun = Math.sign(offset) * 59) => {
      const target = { x: clamp(x + offset, 26, 454), y: this.player.y }
      this.rails.push({ boss: e, target, gun, warning, countdown: warning + delay })
    }
    switch (terrain) {
      case 'strait':
        if (overdrive) {
          const flank = x < 240 ? 1 : -1
          rail(0, .85)
          rail(flank * 66, .85, .38, flank * 59)
          e.nextSpecial = e.age + 1.9
        } else {
          rail(0, 1.05)
          e.nextSpecial = e.age + 2.45
        }
        break
      case 'valley':
        pair()
        if (overdrive) {
          this.missile(e.x, e.y + 35, 0)
          rail(0, .92)
          e.nextSpecial = e.age + 1.85
        } else {
          e.nextSpecial = e.age + 2.15
        }
        break
      case 'reef':
        if (overdrive) {
          if (count % 2) {
            for (const offset of [-78, 78]) rail(offset, .84)
            rail(0, .84, .36, 0)
            this.missile(e.x, e.y + 35, 0)
          } else {
            rail(-46, .84)
            rail(46, .84)
            pair()
          }
          e.nextSpecial = e.age + 2.1
        } else {
          rail(-48, .9)
          rail(48, .9)
          this.missile(e.x, e.y + 35, 0)
          e.nextSpecial = e.age + 2.5
        }
        break
      case 'dunes': {
        const direction = x < 240 ? 1 : -1
        const warning = overdrive ? .74 : .8
        const step = overdrive ? .31 : .38
        for (let i = 0; i < 3; i++) rail(i * 68 * direction, warning, i * step, (i - 1) * 59 * direction)
        if (overdrive) this.missile(e.x, e.y + 35, 0)
        e.nextSpecial = e.age + (overdrive ? 1.95 : 2.25)
        break
      }
      case 'city':
        pair()
        if (overdrive) {
          for (const offset of [-90, 0, 90]) rail(offset, .82)
          rail(count % 2 ? -45 : 45, .82, .42, count % 2 ? -59 : 59)
          e.nextSpecial = e.age + 2.05
        } else {
          for (const offset of [-90, 0, 90]) rail(offset, .85)
          e.nextSpecial = e.age + 2.3
        }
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
    e.nextVolley = e.age + (overdrive ? .54 : enraged ? .68 : .86)
    const aim = Math.atan2(this.player.x - e.x, this.player.y - y)
    switch (this.stage?.terrain) {
      case 'strait':
        e.nextVolley = e.age + (overdrive ? .5 : enraged ? .62 : .78)
        this.fan(e.x, y, aim, overdrive ? 7 : enraged ? 5 : 5, .23, overdrive ? 244 : 228)
        if (phase % 2 === 0) this.fan(e.x, y + 10, phase % 4 ? .11 : -.11, overdrive ? 11 : 9, .21, 198)
        if (enraged || phase % 2) {
          const lead = clamp(this.player.x + this.playerVx * .38, 26, 454)
          for (const side of [-1, 1]) {
            const gun = e.x + side * 60
            this.fan(gun, y, Math.atan2(lead - gun, this.player.y - y), overdrive ? 2 : 1, .16, 268)
          }
        }
        return
      case 'valley': {
        e.nextVolley = e.age + (overdrive ? .48 : enraged ? .58 : .74)
        const swing = .19 + .17 * Math.sin(e.volleys * .85)
        for (const side of [-1, 1]) {
          this.fan(e.x + side * 60, y, -side * swing, overdrive ? 5 : 4, .21, overdrive ? 216 : 202)
        }
        this.fan(e.x, y, aim, overdrive ? 5 : 3, .24, 234)
        if (!enraged && phase % 3 === 2) this.missile(e.x, y, phase % 2 ? -1 : 1)
        return
      }
      case 'reef':
        e.nextVolley = e.age + (overdrive ? .54 : enraged ? .66 : .82)
        this.fan(e.x, y, (phase % 3 - 1) * .11, overdrive ? 15 : 13, .21, overdrive ? 192 : 178)
        if (enraged || phase % 2) {
          this.fan(e.x, y, aim, overdrive ? 5 : 3, .25, 240)
        } else {
          for (const side of [-1, 1]) {
            const gun = e.x + side * 60
            this.fan(gun, y, Math.atan2(this.player.x - gun, this.player.y - y), 2, .22, 218)
          }
        }
        return
      case 'dunes': {
        e.nextVolley = e.age + (overdrive ? .38 : enraged ? .45 : .56)
        this.fan(e.x, y, Math.sin(phase * Math.PI / 4) * .72, overdrive ? 9 : phase % 2 ? 7 : 9, .21, overdrive ? 220 : 206)
        const gun = e.x + (phase % 2 ? (phase % 4 === 1 ? -60 : 60) : 0)
        this.fan(gun, y, Math.atan2(this.player.x - gun, this.player.y - y), overdrive ? 3 : enraged ? 2 : 1, .22, 240)
        return
      }
      case 'city':
        e.nextVolley = e.age + (overdrive ? .54 : enraged ? .64 : .76)
        if (phase % (enraged ? 4 : 3) === 0) this.missile(e.x, y, 0)
        this.fan(e.x, y, aim, overdrive ? 7 : enraged ? 5 : 3, .24, overdrive ? 202 : 186)
        break
    }
    if (phase < 3) {
      for (const x of [e.x - 60, e.x + 60]) {
        const wingAim = Math.atan2(this.player.x - x, this.player.y - y)
        this.fan(x, y, wingAim, overdrive ? 4 : enraged ? 3 : 2, 0.26, 228)
      }
    } else if (phase < 6) {
      this.fan(e.x, y + 14, (phase - 4) * 0.11, overdrive ? 15 : 13, 0.21, 178)
    } else {
      for (const side of [-1, 1]) {
        this.fan(e.x + 60 * side, y, side * (phase === 6 ? -0.46 : 0.24), overdrive ? 7 : 6, 0.19, 212)
      }
    }
  }

  private fan(x: number, y: number, angle: number, count: number, gap: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const a = angle + (i - (count - 1) / 2) * gap
      this.shots.push({ kind: 'orb', x, y, vx: Math.sin(a) * speed, vy: Math.cos(a) * speed })
    }
  }

  private moveShot(s: Shot, dt: number) {
    if (this.status !== 'playing') return false
    if (s.kind === 'orb' && this.well) return !this.attract(this.well, s, dt, true)
    if (s.guidance) {
      // Commit to the last heading before reaching the jet so a late turn evades the missile.
      s.guidance = this.player.y - s.y < 115 ? 0 : Math.max(0, s.guidance - dt)
      const desired = clamp((this.player.x - s.x) * 2.2, -175, 175)
      s.vx += clamp(desired - s.vx, -300 * dt, 300 * dt)
    }
    if (s.kind === 'rocket') {
      let best = Infinity
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.y >= s.y || e.y < 0) continue
        const dx = e.x - s.x
        const dy = s.y - e.y
        const distance = Math.hypot(dx, dy)
        if (distance + Math.abs(dx) >= best) continue
        best = distance + Math.abs(dx)
        s.vx = 470 * dx / distance
        s.vy = -470 * dy / distance
      }
    }
    if (s.kind === 'slug') {
      // Integrate sideways drag without coupling airborne rounds to later steering.
      const nextVx = s.vx * Math.exp(-lateralDrag * dt)
      s.x += (s.vx - nextVx) / lateralDrag
      s.vx = nextVx
    } else {
      s.x += dt * s.vx
    }
    s.y += dt * s.vy
    if (s.x < -15 || s.x > 495 || s.y < -20 || s.y > 658) return false
    if (s.kind === 'orb') {
      if (this.eclipse.charge && this.eclipse.captured < 8 &&
        Math.hypot((s.x - this.player.x) * horizontal, (s.y - this.player.y) * vertical) <= eclipseRadius) {
        this.emit('capture', s, ++this.eclipse.captured)
        return false
      }
      if (Math.hypot(this.player.x - s.x, this.player.y - s.y) >= 13) return true
      this.hurt(s.guidance === undefined ? 12 : 16)
      return false
    }
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.y < 0) continue
      const { w, h } = fleet[e.kind]
      if (Math.abs(s.x - e.x) <= w + 2 && Math.abs(s.y - e.y) <= h + 7) {
        const damage = s.kind === 'salvo' || s.kind === 'rocket' ? 3 : 1
        this.damage(e, damage, s)
        if (e.hp <= 0 && e.y < 640 && e.kind !== 'boss') {
          if (s.payload === 'broadside') this.cores.push({ x: e.x, y: e.y, age: 0 })
        }
        return false
      }
    }
    return true
  }

  private damage(e: Enemy, amount: number, at: Point, implosion = false) {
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
    else if (++this.kills % (this.stage ? 16 : 8) === 0) this.repairs.push({ x: e.x, y: e.y })
  }

  private hurt(amount: number) {
    if (this.invincible > 0 || this.status !== 'playing') return
    const absorbed = Math.min(this.reserve, amount)
    this.reserve -= absorbed
    this.hp = Math.max(0, this.hp - (amount - absorbed))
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
