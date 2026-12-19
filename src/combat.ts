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
  scout:  { w: 16, h: 15, hp: 3, reward: 10, delay: 1.65 },
  wing:   { w: 23, h: 18, hp: 6, reward: 25, delay: 1.45 },
  heli:   { w: 20, h: 30, hp: 9, reward: 35, delay: 1.7 },
  lancer: { w: 29, h: 33, hp: 22, reward: 60, delay: 2.45 },
  heavy:  { w: 31, h: 27, hp: 23, reward: 60, delay: 1.9 },
  turret: { w: 20, h: 20, hp: 13, reward: 40, delay: 2.2 },
  interceptor: { w: 17, h: 20, hp: 7, reward: 30, delay: 1.15 },
  skimmer: { w: 22, h: 16, hp: 9, reward: 40, delay: 1.5 },
  hunter: { w: 24, h: 25, hp: 15, reward: 50, delay: 2 },
  boss:   { w: 95, h: 59, hp: 380, reward: 500, delay: 2.8 },
}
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

  if (stage) {
    switch (stage.terrain) {
      case 'strait':
        line(7, 'interceptor', [400])
        line(15, 'interceptor', [80, 400], .65)
        line(24, 'interceptor', [100])
        line(32, 'interceptor', [380, 100], .5)
        line(38, 'interceptor', [240])
        arrow(0, 240)
        line(5, 'scout', [80, 160, 240, 320, 400], .48)
        line(10, 'wing', [125, 355])
        arrow(14, 175)
        line(18, 'heli', [240])
        line(21, 'scout', [410, 325, 240, 155, 70], .4)
        line(26, 'wing', [70, 410])
        arrow(30, 305)
        line(34, 'heli', [135, 345])
        line(36, 'scout', [180, 240, 300])
        line(43, 'boss', [240])
        break
      case 'valley':
        line(4, 'skimmer', [240])
        line(9, 'interceptor', [60, 420], .5)
        line(15, 'skimmer', [120, 360])
        line(22, 'interceptor', [240])
        line(29, 'skimmer', [350])
        line(35, 'interceptor', [90, 390], .5)
        line(44, 'skimmer', [135, 345])
        line(50, 'interceptor', [400, 80], .5)
        line(0, 'heli', [85, 395], .75)
        arrow(2, 175)
        line(6, 'wing', [190, 290, 75, 405], .55)
        line(10, 'heli', [240])
        line(12, 'scout', [60, 420, 120, 360, 180, 300], .35)
        line(18, 'heli', [100, 240, 380], .6)
        arrow(20, 305)
        line(24, 'wing', [100, 380])
        line(27, 'heavy', [240])
        line(30, 'scout', [390, 330, 270, 210, 150, 90], .36)
        line(32, 'heli', [110, 370])
        arrow(36, 240)
        line(39, 'heli', [65, 415, 180, 300], .7)
        line(42, 'wing', [180, 300])
        line(46, 'heavy', [135, 345], .8)
        line(49, 'heli', [240])
        arrow(51, 175)
        line(58, 'boss', [240])
        break
      case 'reef':
        line(4, 'hunter', [240])
        line(10, 'interceptor', [70, 410], .55)
        line(20, 'skimmer', [140, 340])
        line(28, 'hunter', [90, 390], .9)
        line(39, 'interceptor', [240])
        line(46, 'skimmer', [110, 370])
        line(54, 'hunter', [240])
        line(0, 'turret', [160, 320], .65)
        line(2, 'scout', [420, 348, 276, 204, 132, 60], .36)
        line(5, 'heavy', [345])
        line(8, 'wing', [70, 410])
        arrow(11, 175)
        line(16, 'turret', [95, 240, 385], .65)
        arrow(18, 305)
        line(21, 'heli', [90, 390])
        line(24, 'wing', [130, 350, 240], .4)
        line(27, 'scout', [60, 420, 120, 360, 180, 300], .28)
        line(32, 'turret', [80, 400, 160, 320], .55)
        line(35, 'lancer', [240])
        line(37, 'heavy', [130])
        arrow(40, 305)
        line(43, 'wing', [90, 390, 170, 310], .45)
        line(48, 'turret', [390, 290, 190, 90], .8)
        line(50, 'scout', [60, 132, 204, 276, 348, 420], .32)
        line(53, 'heavy', [135, 345], 1)
        line(57, 'lancer', [240])
        arrow(59, 175)
        arrow(61, 305)
        line(68, 'boss', [240])
        break
      case 'dunes':
        line(4, 'skimmer', [240])
        line(15, 'hunter', [240])
        line(26, 'interceptor', [90, 390], .6)
        line(34, 'hunter', [240])
        line(56, 'interceptor', [60, 420], .6)
        line(72, 'skimmer', [240])
        line(0, 'lancer', [165, 315], .55)
        arrow(1, 240)
        line(5, 'heli', [70, 410])
        line(7, 'wing', [170, 310], .45)
        line(10, 'heavy', [115, 365], .8)
        line(12, 'lancer', [240])
        arrow(14, 305)
        line(19, 'lancer', [95, 240, 385], .55)
        line(21, 'scout', [430, 360, 290, 220, 150, 80], .3)
        line(24, 'wing', [75, 405, 180, 300], .5)
        line(27, 'heavy', [240])
        line(29, 'heli', [110, 370])
        line(31, 'lancer', [130, 350], .8)
        arrow(33, 175)
        arrow(36, 305)
        line(39, 'lancer', [365, 115], .75)
        line(42, 'heli', [170, 310])
        line(45, 'wing', [90, 390])
        line(48, 'heavy', [145, 335])
        line(50, 'scout', [55, 130, 205, 280, 355, 430], .29)
        line(52, 'lancer', [240])
        line(54, 'wing', [80, 400])
        line(57, 'lancer', [100, 380])
        arrow(58, 240)
        line(62, 'heli', [70, 410])
        line(64, 'wing', [170, 310], .45)
        line(67, 'heavy', [115, 365], .8)
        line(69, 'lancer', [240])
        arrow(71, 240)
        line(73, 'wing', [80, 400])
        line(81, 'boss', [240])
        break
      case 'city':
        line(6, 'interceptor', [240])
        line(15, 'hunter', [60, 420], .8)
        line(21, 'skimmer', [140, 340])
        line(31, 'hunter', [240])
        line(40, 'interceptor', [100, 380], .6)
        line(49, 'skimmer', [240])
        line(55, 'hunter', [130, 350], .8)
        line(67, 'interceptor', [240])
        line(76, 'skimmer', [110, 370])
        line(86, 'hunter', [240])
        arrow(0, 175)
        arrow(1, 305)
        line(3, 'turret', [70, 240, 410], .6)
        line(5, 'heavy', [130, 350], .5)
        line(8, 'wing', [70, 410, 170, 310], .4)
        line(12, 'lancer', [120, 360])
        line(13, 'heli', [190, 290])
        line(16, 'scout', [55, 130, 205, 280, 355, 430], .29)
        line(18, 'heavy', [240])
        line(23, 'wing', [70, 410, 170, 310], .3)
        line(25, 'turret', [110, 370])
        line(27, 'heli', [180, 300])
        line(29, 'heavy', [240])
        line(32, 'scout', [420, 360, 300, 240, 180, 120, 60], .35)
        line(35, 'lancer', [90, 240, 390], .5)
        arrow(37, 175)
        arrow(39, 305)
        line(41, 'heavy', [140, 340], .6)
        line(43, 'wing', [75, 405])
        line(46, 'turret', [405, 295, 185, 75], .65)
        line(48, 'heli', [90, 390, 240], .45)
        line(51, 'lancer', [165, 315])
        line(54, 'wing', [65, 415, 130, 350], .4)
        arrow(56, 240)
        line(58, 'heavy', [140, 340])
        line(60, 'heli', [240])
        line(62, 'scout', [55, 425, 135, 345, 215, 265], .29)
        line(64, 'lancer', [120, 360])
        line(65, 'wing', [90, 390])
        arrow(69, 175)
        arrow(70, 305)
        line(72, 'turret', [70, 240, 410], .6)
        line(74, 'heavy', [130, 350], .5)
        line(77, 'wing', [70, 410, 170, 310], .4)
        line(81, 'lancer', [120, 360])
        line(82, 'heli', [190, 290])
        line(85, 'scout', [55, 130, 205, 280, 355, 430], .29)
        line(87, 'heavy', [240])
        line(88, 'wing', [75, 405])
        line(97, 'boss', [240])
        break
    }
    return waves.sort((a, b) => a.at - b.at)
  }

  arrow(0, 240)
  line(4, 'scout', [60, 150, 240, 330, 420], 0.35)
  line(8, 'heli', [90, 390])
  arrow(11, 175)
  line(15, 'turret', [240])
  line(16, 'scout', [430, 360, 290, 220, 150, 80], 0.36)
  line(20, 'wing', [180, 300])
  line(24, 'lancer', [240])
  line(26, 'scout', [60, 420, 120, 360], 0.42)

  line(31, 'turret', [80, 400])
  arrow(32, 240)
  line(36, 'wing', [60, 420], 0.6)
  line(36.6, 'heli', [240])
  arrow(40, 305)
  line(44, 'heavy', [120, 360], 1.5)
  line(47, 'scout', [290, 190, 290, 190, 290], 0.45)
  line(51, 'turret', [165, 315])
  line(53, 'heli', [415, 65, 240], 0.7)
  arrow(57, 175)
  arrow(59, 305)

  line(63, 'heavy', [240])
  line(64, 'wing', [80, 400])
  line(67, 'scout', [55, 130, 205, 280, 355, 430], 0.28)
  line(70, 'turret', [405, 240, 75], 0.75)
  line(73, 'wing', [125, 355])
  arrow(76, 240)
  line(80, 'lancer', [120, 360])
  line(82, 'scout', [400, 320, 240, 160, 80], 0.45)
  line(86, 'wing', [90, 190, 290, 390], 0.5)
  line(89, 'turret', [100, 380])
  line(91, 'heavy', [240])
  arrow(93, 175)
  arrow(95, 305)
  line(98, 'heli', [120, 360])
  line(106, 'boss', [240])
  return waves.sort((a, b) => a.at - b.at)
}
const approach = 2.4

const bonuses: (Point & { at: number; kind: 'credit' | 'life' })[] = [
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
  pickups: typeof bonuses = []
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
  private readonly waves: ReturnType<typeof mission>

  constructor(loadout: Loadout, stage?: Stage, gear?: Pick<Pilot, 'owned' | 'bombs' | 'horizon'>) {
    this.stage = stage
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
        flash: 0, windup: 0, nextVolley: this.stage && kind === 'scout' ? 1.15 : delay, volleys: 0 })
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
        e.y += dt * (t < 1.45 ? 153 : t < 5.9 ? 0 : 185)
        e.windup = e.nextVolley - t <= lanceWarning ? Math.max(0, e.nextVolley - t) : 0
        if (t >= e.nextVolley && t - dt < e.nextVolley) this.emit('lance', e)
        if (t >= e.nextVolley + lanceDuration) {
          e.nextVolley = e.volleys === 0 ? 5.1 : Infinity
          e.volleys++
        }
        return
      case 'heavy':
        e.y += dt * (t < 1.2 ? 125 : t < 6 ? 26 : 165)
        e.x = origin + side * Math.sin(t * 1.6) * 48
        break
      case 'turret':
        e.y += dt * 55
        break
      case 'boss': {
        e.y = Math.min(108, -59 + t * 88) + Math.sin(t * 1.8) * 12
        const sweep = Math.max(0, t - 2)
        const feint = this.stage ? Math.sin(sweep * 1.65) * .44 : 0
        e.x = 240 + 127 * Math.sin(sweep * .68 + feint)
        if (this.well) {
          const tug = horizonScale(this.well.age) * .36
          e.x += (this.well.x - e.x) * tug
          e.y += (this.well.y - e.y) * tug
        } else if (this.stage && e.hp <= e.maxHp / 2 && t >= (e.nextSpecial ?? 0)) this.bossSpecial(e, this.stage)
        break
      }
    }
    e.windup = e.nextVolley - t <= 0.4 ? Math.max(0, e.nextVolley - t) : 0
    if (t < e.nextVolley) return
    if (e.kind === 'boss') {
      this.bossVolley(e)
    } else {
      const count = { scout: 1, wing: 2, heli: 2, heavy: 3, turret: 4, interceptor: 1, skimmer: 2, hunter: 2 }[e.kind]
      e.nextVolley = e.volleys + 1 >= count ? Infinity : t + (e.kind === 'wing' ? 1.35 : 1.9)
      if (this.player.y > e.y + 75) {
        const aim = Math.atan2(this.player.x - e.x, this.player.y - e.y)
        if (e.kind === 'interceptor') {
          const lead = clamp(this.player.x + this.playerVx * .45, 26, 454)
          this.fan(e.x, e.y + 14, Math.atan2(lead - e.x, this.player.y - e.y), 3, .19, 255)
        } else if (e.kind === 'skimmer') this.fan(e.x, e.y + 10, aim, 3, .25, 218)
        else if (e.kind === 'hunter') this.missile(e.x, e.y + 16, side)
        else if (e.kind === 'heli') {
          for (const offset of [-16, 16]) this.fan(e.x + offset, e.y + 12, aim, 1, 0, 186)
        } else if (e.kind === 'heavy') this.fan(e.x, e.y + 19, aim, 5, 0.31, 169)
        else if (e.kind === 'turret') this.fan(e.x, e.y + 10, aim, 3, 0.33, 150)
        else this.fan(e.x, e.y + 10, aim, 1, 0, e.kind === 'wing' ? 220 : 181)
      }
    }
    e.volleys++
  }

  private missile(x: number, y: number, direction: number) {
    this.shots.push({ kind: 'orb', x, y, vx: direction * 75, vy: 178, guidance: 1.25 })
    this.emit('rocket', { x, y })
  }

  private bossSpecial(e: Enemy, stage: Stage) {
    const margin = stage.terrain === 'city' ? 90 : stage.terrain === 'reef' ? 48 : 0
    const x = clamp(this.player.x, 26 + margin, 454 - margin)
    const pair = () => {
      for (const side of [-1, 1]) this.missile(e.x + side * 60, e.y + 35, side)
    }
    const rail = (offset: number, warning: number, delay = 0, gun = Math.sign(offset) * 59) => {
      const target = { x: clamp(x + offset, 26, 454), y: this.player.y }
      this.rails.push({ boss: e, target, gun, warning, countdown: warning + delay })
    }
    switch (stage.terrain) {
      case 'strait':
        rail(0, 1.05)
        e.nextSpecial = e.age + 3.6
        break
      case 'valley':
        pair()
        e.nextSpecial = e.age + 3
        break
      case 'reef':
        rail(-48, .9)
        rail(48, .9)
        this.missile(e.x, e.y + 35, 0)
        e.nextSpecial = e.age + 3
        break
      case 'dunes': {
        const direction = x < 240 ? 1 : -1
        for (let i = 0; i < 3; i++) rail(i * 68 * direction, .8, i * .38, (i - 1) * 59 * direction)
        e.nextSpecial = e.age + 2.75
        break
      }
      case 'city':
        pair()
        for (const offset of [-90, 0, 90]) rail(offset, .85)
        e.nextSpecial = e.age + 2.5
        break
    }
  }

  private bossVolley(e: Enemy) {
    const enraged = e.hp <= e.maxHp / 2
    const phase = e.volleys % 8
    const y = e.y + 35
    e.nextVolley = e.age + (enraged ? 0.83 : 1.04)
    const aim = Math.atan2(this.player.x - e.x, this.player.y - y)
    switch (this.stage?.terrain) {
      case 'strait':
        e.nextVolley = e.age + (enraged ? .75 : 1)
        this.fan(e.x, y, aim, enraged ? 5 : 3, .27, 214)
        if (enraged || phase % 2) {
          const lead = clamp(this.player.x + this.playerVx * .35, 26, 454)
          for (const side of [-1, 1]) {
            const gun = e.x + side * 60
            this.fan(gun, y, Math.atan2(lead - gun, this.player.y - y), 1, 0, 255)
          }
        }
        return
      case 'valley':
        e.nextVolley = e.age + (enraged ? .7 : .95)
        for (const side of [-1, 1]) this.fan(e.x + side * 60, y, -side * .26, 4, .24, 178)
        if (enraged || phase % 2) this.fan(e.x, y, aim, enraged ? 3 : 1, .27, 214)
        return
      case 'reef':
        this.fan(e.x, y, phase % 2 ? .11 : 0, 11, .22, 169)
        if (phase % 2) this.fan(e.x, y, aim, 3, .28, 230)
        return
      case 'dunes':
        e.nextVolley = e.age + (enraged ? .48 : .65)
        this.fan(e.x, y, Math.sin(phase * Math.PI / 4) * .68, phase % 2 ? 5 : 7, .23, 194)
        return
      case 'city':
        e.nextVolley = e.age + (enraged ? .74 : .92)
        if (!enraged && phase % 2 === 0) this.missile(e.x, y, 0)
        this.fan(e.x, y, aim, enraged ? 5 : 3, .25, 153)
        break
    }
    if (phase < 3) {
      for (const x of [e.x - 60, e.x + 60]) {
        const aim = Math.atan2(this.player.x - x, this.player.y - y)
        this.fan(x, y, aim, enraged ? 3 : 1, 0.32, 213)
      }
    } else if (phase < 6) {
      this.fan(e.x, y + 14, phase === 4 ? 0.12 : 0, 11, 0.24, 158)
    } else {
      for (const side of [-1, 1]) {
        this.fan(e.x + 60 * side, y, side * (phase === 6 ? -0.5 : 0.25), 5, 0.2, 194)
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
    else if (++this.kills % (this.stage ? 9 : 8) === 0) this.repairs.push({ x: e.x, y: e.y })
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
