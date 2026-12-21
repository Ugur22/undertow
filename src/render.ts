import { drawJetAirframe, drawJetShadow, sprite, spriteScale, type Sprite } from './art'
import { sound } from './audio'
import {
  type Combat, firingLances, lanceOffset, lanceWarning, volleyWarning, runHeading, linkRise, tapeLength, rewindWarning,
  bossIntro, alignmentTime, counterWarning, horizontal, vertical, scrollSpeed, viewWidth as WIDTH, viewHeight as VIEW,
} from './combat'
import { JetAttitude, jetBodyPoint, jetWingPoint, type JetPose } from './jetMotion'
import { drawLandscape } from './ocean'
import { bombCapacity, stages, type Stage } from './campaign'
import { phasePanel } from './hud'
import {
  beamLine, swarmReticles, collapseRing, converge, eclipseArc, eclipseField, fireball, glow, gravityWell, hyperDuration, nuclearBlast,
  nukeDuration, nukeFlash, plume, railBeam, rotor, smokePuff, tollGate, citadel, mortarShell, contrail, runMark, ripCurrent, uplinks, bossShield, openCore, rewindOverlay,
} from './effects'

export const rail = 16
export const screenWidth = WIDTH + rail * 2
export const screenHeight = VIEW
// Project the original flight envelope into a landscape viewport, keeping sprites square.
function project({ x, y }: { x: number; y: number }) {
  return { x: x * horizontal, y: y * vertical }
}

const masks = new Map<string, HTMLCanvasElement>()
function mask(kind: Sprite, color: string, terrain?: Stage['terrain']) {
  const key = kind + (terrain ?? '') + color
  let image = masks.get(key)
  if (!image) {
    const source = sprite(kind, terrain)
    image = document.createElement('canvas')
    image.width = source.width
    image.height = source.height
    const ctx = image.getContext('2d')!
    ctx.drawImage(source, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = color
    ctx.fillRect(0, 0, image.width, image.height)
    masks.set(key, image)
  }
  return image
}

// Secondary charges walk across the hull before the fuel and magazine go up together.
const pops = Array.from({ length: 11 }, (_, i) => ({
  at: .02 + i * .15 + (i % 3) * .03,
  x: Math.sin(i * 2.7 + 1) * (38 + i % 3 * 27),
  y: Math.cos(i * 1.9) * 28 - 6,
  size: 44 + (i % 4) * 12,
}))
const coreAt = 1.75
const wreckDuration = 3.9
const coreBlasts = [[0, 0, 0, 150], [-72, -6, .06, 118], [74, 4, .1, 122], [-30, 22, .17, 104], [34, -24, .22, 110], [0, 30, .3, 96], [-96, 14, .36, 84], [98, -12, .42, 88]]
type Shard = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; age: number; life: number; size: number; hot: boolean }
type Soot = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; variant: number; tint: string }

type Effect = { x: number; y: number; life: number; duration: number; size: number; label?: string; repair?: boolean; collapse?: boolean }
const white = '#faffff'
const cyan = '#65edff'
const orange = '#ff9749'
const gold = '#ffdd6e'
const portrait = document.querySelector<HTMLImageElement>('img.portrait')!
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

export class FlightView {
  private ctx: CanvasRenderingContext2D
  private effects: Effect[] = []
  private shake = 0
  private wreck?: { x: number; y: number; age: number; credits: number }
  get resultDelay() { return this.wreck && !reducedMotion.matches ? wreckDuration : .85 }
  private muzzle = 0
  private droneFlash = 0
  private damage = 0
  private pickupNotice?: { text: string; life: number }
  private attitude = new JetAttitude()
  private wingTrails: { x: number; y: number; age: number; strength: number; cut: boolean }[][] = [[], []]
  private smoke: { x: number; y: number; vx: number; vy: number; age: number }[] = []
  private lastPuff = 0
  private detonations: { x: number; y: number; age: number; hyper: boolean }[] = []
  private shards: Shard[] = []
  private soot: Soot[] = []
  private sootClock = 0

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
    ctx.imageSmoothingEnabled = true
  }

  event({ kind, x, y, value, target, implosion }: Combat['events'][number]) {
    const armored = target === 'hunter' || target === 'heavy' || target === 'lancer' || target === 'boss'
    if (!implosion) sound(kind, (x - 240) / 400, armored)
    switch (kind) {
      case 'shoot': this.muzzle = .05; break
      case 'collapse':
        this.shake = Math.max(this.shake, 8)
        this.effects.push({ ...project({ x, y }), size: value!, life: .85, duration: .85, collapse: true })
        break
      case 'drones': this.droneFlash = .055; break
      case 'intercept': this.burst(x, y, 18, .24); break
      case 'capture':
        this.effects.push({ ...project({ x, y }), size: 15, duration: .22, life: .22, repair: true })
        break
      case 'eclipse':
        this.shake = Math.max(this.shake, 2)
        break
      case 'hyper':
      case 'bomb':
        this.shake = 8
        this.detonations.push({ ...project({ x, y }), age: 0, hyper: kind === 'hyper' })
        break
      case 'explode': {
        if (implosion) {
          this.burst(x, y, 14, .14, '+' + value)
          break
        }
        if (target === 'boss') {
          this.wreck = { ...project({ x, y }), age: 0, credits: value! }
          this.shake = 5
          if (reducedMotion.matches) this.burst(x, y, 42, .38)
          break
        }
        this.shake = Math.max(this.shake, 2)
        this.burst(x, y, 32, .62, '+' + value)
        const count = armored ? 8 : 3
        for (let i = 0; i < count; i++) {
          const angle = x + i * 2.4
          const radius = Math.sqrt((i + 1) / count) * (armored ? 28 : 13)
          const size = (armored ? 18 : 10) + i % 4 * 3
          this.burst(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, size, .42, undefined, .02 * (i + 1))
        }
        break
      }
      case 'hurt':
        this.damage = .35
        this.shake = 6
        this.burst(x, y, 20, .21)
        break
      case 'hit': this.burst(x, y, 10, .14); break
      case 'mortar':
        this.shake = Math.max(this.shake, 3)
        this.burst(x, y, 30, .4)
        break
      case 'topple':
        this.shake = Math.max(this.shake, 6)
        for (let i = 0; i < 5; i++) this.burst(x + (i - 2) * 6, y - 30 + i * 15, 22, .5, undefined, i * .06)
        break
      case 'cut':
        this.effects.push({ ...project({ x, y }), size: 42, duration: .35, life: .35, repair: true, label: 'LINK CUT' })
        break
      case 'rewind':
        this.effects.push({ ...project({ x, y }), size: 110, duration: .45, life: .45, repair: true })
        break
      case 'shatter':
        this.shake = Math.max(this.shake, 5)
        this.effects.push({ ...project({ x, y }), size: 130, duration: .5, life: .5, repair: true })
        break
      case 'deflect':
        this.effects.push({ ...project({ x, y }), size: 15, duration: .17, life: .17, repair: true })
        break
      case 'credit':
        this.pickupNotice = { text: '+' + value + ' CR', life: 1.2 }
        break
      case 'life':
      case 'revive':
        this.pickupNotice = { text: kind === 'life' ? '+1 LIFE' : 'REVIVED', life: 1.8 }
        this.effects.push({ ...project({ x, y }), size: 52, duration: .75, life: .75, repair: true })
        break
      case 'armor':
      case 'repair': {
        const text = value === 0 ? 'ARMOR FULL' : '+' + value + (kind === 'repair' ? ' HULL' : ' ARMOR')
        this.pickupNotice = { text, life: 1.4 }
        this.effects.push({ ...project({ x, y }), size: 36, duration: .55, life: .55, repair: true })
        break
      }
    }
  }

  burst(x: number, y: number, size: number, duration: number, label?: string, delay = 0) {
    this.effects.push({ ...project({ x, y }), size, duration, life: duration + delay, label })
  }

  private image(kind: Sprite, x: number, y: number, tint?: string, terrain?: Stage['terrain']) {
    const img = tint ? mask(kind, tint, terrain) : sprite(kind, terrain)
    const aircraft = kind === 'boss' || kind === 'heavy' || kind === 'wing' || kind === 'scout'
      || kind === 'interceptor' || kind === 'skimmer' || kind === 'hunter'
    const width = img.width / spriteScale * (aircraft ? horizontal : 1)
    const height = img.height / spriteScale
    this.ctx.drawImage(img, x - width / 2, y - height / 2, width, height)
  }

  private text(label: string, x: number, y: number, color = white, size = 14) {
    const ctx = this.ctx
    ctx.font = '600 ' + size + 'px "IBM Plex Mono", monospace'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#041226'
    ctx.fillText(label, x + 1, y + 2)
    ctx.fillStyle = color
    ctx.fillText(label, x, y)
  }

  private drawBurst(effect: Effect) {
    const { x, y, size, duration, life, label, repair } = effect
    const ctx = this.ctx
    const t = 1 - life / duration
    const radius = Math.sqrt(t) * size
    const color = repair ? cyan : orange
    ctx.save()
    ctx.translate(Math.floor(x), Math.floor(y))
    if (effect.collapse) {
      collapseRing(ctx, size, t, reducedMotion.matches)
      ctx.restore()
      return
    }
    if (repair) {
      ctx.globalAlpha = 1 - t
      ctx.strokeStyle = color
      ctx.lineWidth = 5 * (1 - t)
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#8aefff50'
      ctx.fill()
    } else {
      ctx.globalAlpha = 1 - t
      glow(ctx, '#ff7514', 0, 0, size * 3)
      ctx.globalAlpha = 1
      ctx.drawImage(fireball(t), -size, -size, size * 2, size * 2)
    }
    ctx.globalAlpha = 1 - t
    const sparks = label || repair ? 12 : 4
    for (let i = 0; i < sparks; i++) {
      const angle = i * 2.4
      const length = radius * (.4 + i * .067)
      ctx.strokeStyle = i % 2 ? color : white
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(Math.cos(angle) * length * .82, Math.sin(angle) * length * .82)
      ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length)
      ctx.stroke()
    }
    ctx.restore()
    if (label && y > 64) this.text(label, x, y - 10 - t * 32, color, 11)
  }

  private drawDetonations(dt: number) {
    const ctx = this.ctx
    for (const blast of this.detonations) {
      ctx.save()
      ctx.translate(blast.x, blast.y)
      nuclearBlast(ctx, blast.age, blast.hyper ? 1.4 : 1)
      ctx.restore()
      // The ground shock arrives a beat after the light.
      const rumble = blast.hyper ? .26 : .3
      if (blast.age < rumble && blast.age + dt >= rumble) this.shake = Math.max(this.shake, blast.hyper ? 11 : 7)
      blast.age += dt
    }
    if (this.detonations.length) {
      this.detonations = this.detonations.filter(b => b.age < (b.hyper ? hyperDuration : nukeDuration))
    }
  }

  private drawFlash() {
    let flash = 0
    for (const blast of this.detonations) flash = Math.max(flash, nukeFlash(blast.age, blast.hyper ? 1.4 : 1))
    if (flash < .01) return
    this.ctx.fillStyle = `rgba(255, 249, 234, ${(flash * (reducedMotion.matches ? .3 : 1)).toFixed(3)})`
    this.ctx.fillRect(0, 0, WIDTH, VIEW)
  }

  private drogue(open: number, age: number) {
    const ctx = this.ctx
    const cy = 22 + 15 * open
    const r = 12.5 * open * (1 + .05 * Math.sin(age * 37))
    ctx.strokeStyle = '#d6d0c4aa'
    ctx.lineWidth = .7
    ctx.beginPath()
    for (const side of [-1, -.35, .35, 1]) {
      ctx.moveTo(0, 21)
      ctx.lineTo(side * r * .92, cy - r * .3)
    }
    ctx.stroke()
    // Ribbon drogue: alternating orange and white gores around a dark vent.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#ebe5d8' : '#d55a26'
      ctx.beginPath()
      ctx.moveTo(0, cy)
      ctx.arc(0, cy, r, i * Math.PI / 5, (i + 1) * Math.PI / 5)
      ctx.fill()
    }
    ctx.strokeStyle = '#2b1d1655'
    ctx.lineWidth = .9
    ctx.beginPath()
    ctx.arc(0, cy, r * .62, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#21160f'
    ctx.beginPath()
    ctx.arc(0, cy, r * .17, 0, Math.PI * 2)
    ctx.fill()
  }

  private drawBomb(bomb: Combat['bomb']) {
    const ctx = this.ctx
    if (!bomb) return
    const { x, y } = project(bomb)
    if (bomb.link) {
      const start = project(bomb.link)
      const t = (bomb.age - bomb.link.at) / (1 - bomb.link.at)
      const dx = (start.x - x) * (1 - t) + 52 * Math.sin(t * Math.PI)
      const dy = (start.y - y) * (1 - t)
      ctx.save()
      ctx.fillStyle = 'rgba(0, 5, 23, ' + .42 * Math.min(1, t * 2) + ')'
      ctx.fillRect(0, 0, WIDTH, VIEW)
      ctx.translate(x, y)
      ctx.save()
      ctx.translate(dx, dy)
      ctx.rotate(Math.atan2(-dx, dy))
      this.image('bomb', 0, 0)
      ctx.restore()
      converge(ctx, bomb.age)
      ctx.restore()
    }
    // Falling away from the camera: the casing shrinks, its shadow closes in, and a
    // drogue chute snaps open to slow the drop so the jet can clear the blast.
    const fall = Math.min(1, bomb.age)
    const size = 1 - .5 * fall ** .85
    const chute = Math.max(0, Math.min(1, (bomb.age - .2) / .14))
    const heading = Math.atan2((240 - bomb.origin.x) * horizontal, (bomb.origin.y - bomb.y) * vertical)
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    ctx.globalAlpha = .4
    ctx.save()
    ctx.translate(-18 * (1 - fall) - 2, 38 * (1 - fall) + 3)
    ctx.scale(.55 + .2 * fall, .55 + .2 * fall)
    ctx.rotate(heading)
    this.image('bomb', 0, 0, '#011428')
    ctx.restore()
    ctx.globalAlpha = 1
    ctx.rotate(heading + Math.sin(bomb.age * 11) * .07 * chute)
    ctx.scale(size, size)
    this.image('bomb', 0, 0)
    if (chute > 0) this.drogue(chute, bomb.age)
    if (bomb.age > .5 && Math.floor(bomb.age * 12) % 2) glow(ctx, '#ff3020', 0, -4, 9)
    ctx.restore()
  }

  private arrival(boss: Combat['enemies'][number], stage?: Stage) {
    const { age, x, y } = boss
    const ctx = this.ctx
    const reduced = reducedMotion.matches
    const reveal = reduced ? 1 : 1 - Math.max(0, 1 - age / .55) ** 4
    const fade = Math.min(1, (bossIntro - age) * 3)
    ctx.save()
    ctx.globalAlpha = fade
    const accent = stage?.terrain === 'reef' ? '#36e8ff'
      : stage?.terrain === 'city' ? '#b96eff'
      : stage?.terrain === 'lake' ? '#67ffcb'
      : stage?.terrain === 'hills' ? '#ffbc4c'
      : stage?.terrain === 'valley' ? '#ff9e3d'
      : '#ff8043'
    if (!reduced) {
      ctx.fillStyle = '#01091566'
      ctx.fillRect(0, 0, WIDTH, VIEW)
      for (const side of [-1, 1]) {
        const edge = x + side * (125 + 72 * (1 - reveal))
        ctx.fillStyle = accent
        for (const dy of [-1, 1]) {
          ctx.fillRect(edge, y + dy * 61, -side * 20, 2)
          ctx.fillRect(edge, y + dy * 61, -side * 2, -dy * 14)
        }
        for (const [dx, dy] of [[74, 44], [45, 54], [15, 56]]) {
          glow(ctx, accent, x + side * dx, y - dy, 25, 52)
        }
      }
    }
    ctx.translate(WIDTH / 2, 208)
    const w = 178 * reveal
    ctx.beginPath()
    ctx.rect(-w, -44, 2 * w, 88)
    ctx.clip()
    ctx.fillStyle = '#140f1cf2'
    ctx.fillRect(-w, -43, 2 * w, 86)
    ctx.fillStyle = accent
    for (const side of [-1, 1]) {
      ctx.fillRect(-w, 42 * side, 2 * w, 1)
      for (let i = 0; i < 4; i++) {
        const offset = side * (118 + i * 13)
        ctx.beginPath()
        ctx.moveTo(offset, 0)
        ctx.lineTo(offset + side * 8, -15)
        ctx.lineTo(offset + side * 14, -15)
        ctx.lineTo(offset + side * 6, 0)
        ctx.lineTo(offset + side * 14, 15)
        ctx.lineTo(offset + side * 8, 15)
        ctx.fill()
      }
    }
    this.text('HOSTILE INBOUND', 0, -23, accent, 11)
    this.text((stage?.boss ?? 'Dreadnought').toUpperCase(), 0, 9, white, 28)
    this.text((stage?.special ?? 'Cannon barrage').toUpperCase(), 0, 31, accent, 12)
    ctx.restore()
  }

  private scatter(x: number, y: number, count: number, speed: number, big: boolean) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = speed * (.35 + Math.random() * .65)
      this.shards.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, angle: a, spin: (Math.random() - .5) * 14,
        age: 0, life: .7 + Math.random() * (big ? 1.4 : .6), size: (big ? 4 : 2.5) + Math.random() * (big ? 7 : 3), hot: Math.random() < .45,
      })
    }
  }

  private puffSoot(x: number, y: number, size: number, life: number, tint = '#2e2926') {
    this.soot.push({ x, y, vx: (Math.random() - .5) * 14, vy: scrollSpeed * vertical * .8, age: 0, life, size, variant: this.soot.length, tint })
  }

  private breakup(dt: number, stage?: Stage) {
    const wreck = this.wreck!
    const before = wreck.age
    const age = wreck.age += dt
    if (reducedMotion.matches) return
    const ctx = this.ctx
    const pan = (wreck.x - WIDTH / 2) / WIDTH
    const hull = sprite('boss', stage?.terrain)
    const char = mask('boss', '#150b07', stage?.terrain)
    // Losing lift: the hull sinks, yaws and shrinks toward the ground until the core goes.
    const sink = Math.min(age, coreAt)
    const hx = wreck.x + Math.sin(sink * 1.4) * 7
    const hy = wreck.y + sink * 16 + sink * sink * 5
    const yaw = Math.sin(sink * 2.1) * .03 + sink * .05
    const shrink = 1 - sink * .07
    const onHull = (px: number, py: number) => ({
      x: hx + (px * Math.cos(yaw) - py * Math.sin(yaw)) * shrink,
      y: hy + (px * Math.sin(yaw) + py * Math.cos(yaw)) * shrink,
    })
    const t = age - coreAt
    const piece = (side: number) => {
      const k = Math.max(0, t)
      return {
        x: hx + side * (66 * horizontal * shrink + k * 62),
        y: hy + k * (34 + side * side * 18) + k * k * 10,
        angle: yaw + side * k * 1.3 + (side ? 0 : k * .35),
        scale: shrink * (1 - .5 * Math.min(1, k / 1.8)),
        alpha: Math.max(0, Math.min(1, (2 - k) * 1.6)),
      }
    }

    for (const pop of pops) {
      if (before >= pop.at || age < pop.at) continue
      const p = onHull(pop.x, pop.y)
      if (pop !== pops[0]) sound('explode', pan + pop.x / 600, true)
      this.shake = Math.max(this.shake, 3 + pop.size / 22)
      this.scatter(p.x, p.y, 6, 130, false)
      this.puffSoot(p.x, p.y, pop.size * 1.3, 1.4, '#35302c')
    }
    if (before < coreAt && age >= coreAt) {
      this.shake = 12
      sound('breakup', pan)
      sound('bomb', pan)
      this.scatter(hx, hy, 34, 280, true)
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4
        this.puffSoot(hx + Math.cos(a) * 50, hy + Math.sin(a) * 30, 90 + i % 3 * 26, 2.2, i % 2 ? '#3a332e' : '#292422')
      }
    }
    // Burning hull and pieces leave a smoke trail that the ground scroll carries away.
    this.sootClock += dt
    while (this.sootClock > .045) {
      this.sootClock -= .045
      if (age < coreAt) {
        for (const pop of pops) {
          if (age < pop.at + .1) continue
          const p = onHull(pop.x, pop.y)
          if (Math.random() < .55) this.puffSoot(p.x, p.y, 20 + pop.size * .35, .9 + Math.random() * .5)
        }
      } else if (t < 1.9) {
        for (const side of [-1, 0, 1]) {
          const p = piece(side)
          this.puffSoot(p.x, p.y, 26 * p.scale + 14, 1.1)
        }
      }
    }
    for (const s of this.soot) {
      s.age += dt
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    this.soot = this.soot.filter(s => s.age < s.life)
    for (const s of this.soot) {
      const k = s.age / s.life
      ctx.globalAlpha = .62 * (1 - k) * Math.min(1, s.age * 8)
      const size = s.size * (.6 + k * 1.3)
      ctx.drawImage(smokePuff(s.variant, s.tint), s.x - size / 2, s.y - size / 2, size, size)
    }
    ctx.globalAlpha = 1

    const width = hull.width / spriteScale
    if (age < coreAt) {
      ctx.save()
      ctx.translate(hx, hy)
      ctx.rotate(yaw)
      ctx.scale(shrink, shrink)
      ctx.drawImage(hull, -width * horizontal / 2, -59, width * horizontal, 118)
      ctx.globalAlpha = Math.min(.62, age / coreAt * .7)
      ctx.drawImage(char, -width * horizontal / 2, -59, width * horizontal, 118)
      ctx.restore()
    } else {
      // Wings shear off at the roots and tumble down away from the camera.
      for (const side of [-1, 0, 1]) {
        const p = piece(side)
        if (!p.alpha) continue
        const span = side ? 58 : 74
        const left = side < 0 ? 0 : side ? 132 : 58
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.scale(p.scale, p.scale)
        ctx.globalAlpha = p.alpha
        const dx = -span * horizontal / 2
        ctx.drawImage(hull, left * spriteScale, 0, span * spriteScale, hull.height, dx, -59, span * horizontal, 118)
        ctx.globalAlpha = p.alpha * .78
        ctx.drawImage(char, left * spriteScale, 0, span * spriteScale, char.height, dx, -59, span * horizontal, 118)
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = p.alpha * (.6 + .4 * Math.sin(age * 23 + side * 2) ** 2) * Math.max(0, 1 - t / 1.6)
        glow(ctx, '#ff5a12', -side * span * .45, 0, 46)
        ctx.restore()
      }
    }

    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    // Fires still burning where charges went off.
    if (age < coreAt) {
      for (const pop of pops) {
        if (age < pop.at) continue
        const p = onHull(pop.x, pop.y)
        ctx.globalAlpha = .45 + .4 * Math.sin(age * 19 + pop.x) ** 2
        glow(ctx, '#ff5d14', p.x, p.y, 22 + pop.size * .3)
      }
      const build = Math.max(0, (age - coreAt + .3) / .3)
      if (build > 0) {
        ctx.globalAlpha = build
        glow(ctx, '#ffd28a', hx, hy, 80 + 160 * build)
      }
    }
    ctx.restore()
    ctx.save()
    for (const pop of pops) {
      const k = (age - pop.at) / .75
      if (k < 0 || k >= 1) continue
      const p = onHull(pop.x, pop.y)
      if (k < .12) {
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = 1 - k / .12
        glow(ctx, '#fff4d0', p.x, p.y, pop.size * 2.2)
        ctx.globalCompositeOperation = 'source-over'
      }
      const size = pop.size * (.8 + .7 * k)
      ctx.globalAlpha = Math.min(1, (1 - k) * 2.5)
      ctx.drawImage(fireball(k * .55), p.x - size / 2, p.y - size / 2, size, size)
    }
    if (t >= 0) {
      const ring = t / .9
      if (ring < 1) {
        ctx.globalAlpha = (1 - ring) ** 1.5
        ctx.strokeStyle = '#eef4f8'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(hx, hy, 30 + 300 * (1 - (1 - ring) ** 2.2), 0, Math.PI * 2)
        ctx.stroke()
      }
      for (const [dx, dy, delay, size] of coreBlasts) {
        const k = (t - delay) / 1.05
        if (k < 0 || k >= 1) continue
        const s = size * (.7 + .8 * k)
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6)
        ctx.drawImage(fireball(k * .55), hx + dx - s / 2, hy + dy - s / 2 - k * 14, s, s)
      }
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.exp(-t * 4.5)
      glow(ctx, '#fff6dc', hx, hy, 420)
    }
    ctx.restore()

    // Torn plating and burning fragments, shrinking as they fall away.
    for (const s of this.shards) {
      s.age += dt
      s.x += s.vx * dt
      s.y += s.vy * dt + scrollSpeed * vertical * .5 * dt
      s.vx *= Math.exp(-1.6 * dt)
      s.vy *= Math.exp(-1.6 * dt)
      s.angle += s.spin * dt
    }
    this.shards = this.shards.filter(s => s.age < s.life)
    for (const s of this.shards) {
      const k = s.age / s.life
      const size = s.size * (1 - k * .7)
      ctx.save()
      ctx.translate(s.x, s.y)
      ctx.rotate(s.angle)
      ctx.globalAlpha = Math.min(1, (1 - k) * 3)
      if (s.hot) glow(ctx, '#ff7a24', 0, 0, size * 3.4)
      ctx.fillStyle = s.hot ? '#ffb14a' : '#2c2b2f'
      ctx.fillRect(-size / 2, -size / 4, size, size / 2)
      ctx.restore()
      if (s.hot && Math.random() < dt * 14) this.puffSoot(s.x, s.y, 9 + size * 2, .6, '#3c3632')
    }
    ctx.globalAlpha = 1
  }

  private updateWingTrails(pose: JetPose, player: { x: number; y: number }, alive: boolean, dt: number) {
    const drift = scrollSpeed * vertical * dt * 2.4
    const maxAge = 0.24
    const active = alive && !reducedMotion.matches && pose.vapor > 0.05
    for (let i = 0; i < 2; i++) {
      const trail = this.wingTrails[i]
      for (const point of trail) {
        point.age += dt
        point.y += drift
      }
      while (trail.length && trail[0].age >= maxAge) trail.shift()
      if (active) {
        const tip = jetWingPoint(pose, player.x, player.y, i === 0 ? -24.5 : 24.5, 13.5)
        const prev = trail[trail.length - 1]
        const cut = !prev || prev.age > 0.045
        trail.push({ x: tip.x, y: tip.y, age: 0, strength: pose.vapor, cut })
      }
    }
    if (!alive || reducedMotion.matches) return
    const ctx = this.ctx
    ctx.save()
    ctx.lineCap = 'round'
    for (const trail of this.wingTrails) {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i]
        if (b.cut) continue
        const fade = Math.max(0, 1 - b.age / maxAge)
        ctx.strokeStyle = `rgba(218, 248, 255, ${(0.36 * b.strength * fade).toFixed(3)})`
        ctx.lineWidth = 0.7 + 1.1 * fade
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  draw(game: Combat, dt: number) {
    const ctx = this.ctx
    const time = game.time + (reducedMotion.matches ? 0 : this.wreck?.age ?? 0)
    const player = project(game.player)
    const enemies = game.enemies.map(enemy => ({ ...enemy, ...project(enemy) }))
    this.attitude.update(game.playerVelocity.x, game.playerVelocity.y, dt, reducedMotion.matches)
    const pose = this.attitude.pose()
    ctx.save()
    const scale = ctx.canvas.width / screenWidth
    ctx.setTransform(scale, 0, 0, scale, rail * scale, 0)
    ctx.save()
    if (this.shake > .5 && !reducedMotion.matches) {
      ctx.translate(Math.round(Math.sin(time * 154) * this.shake), Math.round(Math.cos(time * 95) * this.shake))
      this.shake *= Math.exp(-13 * dt)
    }
    const landmark = drawLandscape(ctx, game.scroll * vertical + (time - game.time) * 30, time, game.stage?.terrain)
    const entering = enemies.find(e => e.kind === 'boss' && e.age < bossIntro)
    if (entering) this.arrival(entering, game.stage)
    ctx.globalAlpha = .38
    for (const e of enemies) {
      if (e.kind === 'turret') continue
      ctx.save()
      ctx.translate(e.x - 16, e.y + 43)
      if (e.run && e.age >= e.run.at) ctx.rotate(runHeading(e.run, e.age))
      this.image(e.kind, 0, 0, '#010c22', game.stage?.terrain)
      ctx.restore()
    }
    ctx.globalAlpha = 1
    if (game.hp > 0) drawJetShadow(ctx, pose, player.x, player.y)
    this.drawDetonations(dt)
    if (this.wreck) this.breakup(dt, game.stage)
    if (game.well) gravityWell(ctx, game.well, reducedMotion.matches)
    if (game.tollGate) tollGate(ctx, game.tollGate, time, reducedMotion.matches)
    if (game.tide) ripCurrent(ctx, game.tide, (x, y) => game.drift(x, y), time, reducedMotion.matches)
    const boss = enemies.find(e => e.kind === 'boss')
    if (game.uplink && boss) uplinks(ctx, game.uplink, link => game.linkArmed(link), boss.age, time, reducedMotion.matches)
    if (game.stage?.terrain === 'hills') citadel(ctx, game.barriers, game.rubble, game.enemies.find(e => e.kind === 'boss')?.age ?? 0, time, reducedMotion.matches)
    for (const item of game.pickups) {
      const { x, y } = project(item)
      if (item.kind === 'life') {
        glow(ctx, '#ffb21c', x, y, 34)
        this.image('life', x, y)
        this.text('+1 LIFE', x, y + 26, gold, 11)
      } else {
        this.drawPortrait(x, y, game.pickupValue)
      }
    }
    for (const r of game.repairs) {
      const { x, y } = project(r)
      glow(ctx, '#18ffa1', x, y, 47 + Math.sin(time * 7) * 5)
      this.image('repair', x, y)
      const gain = game.repairAmount
      this.text(gain ? '+' + gain : 'FULL', x, y + 32, '#82ffbe', 13)
    }
    for (const e of enemies) {
      if (game.well && e.kind !== 'boss' && e.y >= 0) {
        const center = project(game.well)
        const distance = Math.hypot(center.x - e.x, center.y - e.y)
        const size = Math.min(1, distance / 133)
        ctx.save()
        ctx.translate(e.x, e.y)
        if (!reducedMotion.matches) ctx.rotate((1 - size) * 4 + game.well.age * 2)
        ctx.scale(size, size)
        this.image(e.kind, 0, 0)
        ctx.restore()
        continue
      }
      if (e.kind === 'boss' && e.run && e.age >= e.run.at) {
        // Kestrel banks nose-first along its run instead of sliding sideways.
        ctx.save()
        ctx.translate(e.x, e.y)
        ctx.rotate(runHeading(e.run, e.age))
        this.image(e.kind, 0, 0, undefined, game.stage?.terrain)
        ctx.restore()
        continue
      }
      this.image(e.kind, e.x, e.y, undefined, game.stage?.terrain)
      if (e.flash > 0) {
        ctx.globalAlpha = .6
        this.image(e.kind, e.x, e.y, white, game.stage?.terrain)
        ctx.globalAlpha = 1
      }
      if (e.kind === 'heli') rotor(ctx, e.x, e.y, e.age * 20 + e.origin)
      if (e.kind === 'lancer') {
        for (const side of [-1, 1]) {
          const x = e.x + side * lanceOffset * horizontal
          const y = e.y + 17
          if (e.windup > 0) {
            const charge = 1 - e.windup / lanceWarning
            ctx.fillStyle = '#ffb03099'
            for (let row = y; row < VIEW; row += 11) ctx.fillRect(x, row, 1, 6)
            glow(ctx, '#ff9621', x, y, 10 + 22 * charge)
          }
          if (firingLances(e)) beamLine(ctx, x, y, x, VIEW, '#ffab18')
        }
        if (firingLances(e)) {
          glow(ctx, '#21dcff', e.x, e.y + 15, 22)
        }
      } else if (e.windup > 0) {
        const charge = 1 - e.windup / volleyWarning
        const terrain = game.stage?.terrain
        const theme = e.kind === 'hunter' ? { halo: '#ff3b5c', ring: '#ff96adcc', core: '#ffedf2', snap: true }
          : e.kind === 'wing' ? { halo: '#b848ff', ring: '#e8a6ffcc', core: '#fbf0ff', snap: false }
          : e.kind === 'heli' ? { halo: '#ff8e24', ring: '#ffd280cc', core: '#fff8dc', snap: false }
          : e.kind === 'interceptor' ? { halo: '#ff9c1c', ring: '#ffd884cc', core: '#fffbe6', snap: true }
          : e.kind === 'skimmer' ? { halo: '#1fb8ff', ring: '#88e8ffcc', core: '#ebfcff', snap: false }
          : e.kind === 'turret' ? { halo: '#28c4ff', ring: '#8ee8ffcc', core: '#edfcff', snap: true }
          : e.kind === 'heavy' ? { halo: '#ff2638', ring: '#ff8a8acc', core: '#ffecec', snap: true }
          : e.kind === 'boss' && terrain === 'reef' ? { halo: '#10d8ff', ring: '#7ef6ffcc', core: '#e6feff', snap: true }
          : e.kind === 'boss' && terrain === 'city' ? { halo: '#b248ff', ring: '#e49effcc', core: '#f8e8ff', snap: true }
          : e.kind === 'boss' && terrain === 'lake' ? { halo: '#00ae82', ring: '#67ffcbcc', core: '#effff3', snap: true }
          : e.kind === 'boss' && terrain === 'hills' ? { halo: '#ff9d1c', ring: '#ffd87acc', core: '#fff7db', snap: true }
          : { halo: '#ff6a24', ring: '#ffc27abf', core: '#ffffdc', snap: e.kind === 'boss' }
        const size = 12 + Math.floor(16 * charge)
        const guns = e.kind === 'boss' ? [-60, 0, 60]
          : e.kind === 'heli' ? [-16, 16]
          : e.kind === 'wing' ? [-13, 13]
          : e.kind === 'scout' ? [-6, 6]
          : [0]
        for (const gun of guns) {
          const gx = e.x + gun * horizontal
          const gy = e.y + (e.kind === 'boss' ? (gun ? 31 : 48) : 10)
          glow(ctx, theme.halo, gx, gy, size)
          if (theme.snap && !reducedMotion.matches) {
            ctx.strokeStyle = theme.ring
            ctx.lineWidth = 1.4
            ctx.beginPath()
            ctx.arc(gx, gy, 3.5 + 10 * (1 - charge), 0, Math.PI * 2)
            ctx.stroke()
          }
          const reach = 4 + 5 * charge
          ctx.fillStyle = theme.core
          ctx.fillRect(gx - reach, gy - .9, reach * 2, 1.8)
          ctx.fillRect(gx - .9, gy - reach, 1.8, reach * 2)
          ctx.fillRect(gx - 2, gy - 2, 4, 4)
        }
      }
    }
    if (boss?.aligned && boss.aligned >= alignmentTime) {
      const y = boss.y + 55 * vertical
      const radius = 8 + (alignmentTime + counterWarning - boss.aligned) * 32
      glow(ctx, '#ff244c', boss.x, y, 34)
      ctx.strokeStyle = '#ffdbbf'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(boss.x, y, radius, 0, Math.PI * 2)
      ctx.stroke()
      this.text('BREAK AWAY', boss.x, y + 39, '#ffcd9e', 13)
    }
    if (boss?.armored && game.stage?.terrain === 'city') bossShield(ctx, boss.x, boss.y, '#35e6ff', time, reducedMotion.matches)
    if (boss && game.tape) {
      if (game.tape.rewinding) openCore(ctx, boss.x, boss.y, time, reducedMotion.matches)
      else bossShield(ctx, boss.x, boss.y, '#42ffb4', time, reducedMotion.matches)
    }
    const raptor = game.enemies.find(e => e.kind === 'boss' && e.run && e.age < e.run.at)
    if (raptor?.run) runMark(ctx, raptor.run, raptor.age, time, reducedMotion.matches)
    for (const rail of game.rails) {
      if (rail.contrail) contrail(ctx, rail, time, reducedMotion.matches)
      else railBeam(ctx, rail, reducedMotion.matches)
    }
    if (time - this.lastPuff >= .035) {
      for (const shot of game.shots) {
        if (shot.kind === 'salvo') {
          this.smoke.push({ ...project(shot), vx: 0, vy: 32, age: 0 })
        } else if (shot.kind === 'swarm' || (shot.kind === 'orb' && (shot.guidance !== undefined || shot.weapon === 'dumbfire'))) {
          const p = project(shot)
          const speed = Math.hypot(shot.vx * horizontal, shot.vy * vertical) || 1
          const nx = -shot.vx * horizontal / speed
          const ny = -shot.vy * vertical / speed
          this.smoke.push({ x: p.x + nx * 9, y: p.y + ny * 9, vx: nx * 24, vy: ny * 24, age: 0 })
        }
      }
      this.lastPuff = time
    }
    for (const puff of this.smoke) {
      puff.age += dt
      ctx.globalAlpha = Math.max(0, .42 - puff.age * 1.25)
      glow(ctx, '#c8e4ef', puff.x + puff.vx * puff.age, puff.y + 4 + puff.vy * puff.age, 10 + puff.age * 46)
    }
    this.smoke = this.smoke.filter(puff => puff.age < .35)
    ctx.globalAlpha = 1
    this.drawBomb(game.bomb)
    eclipseField(ctx, game, player.x, player.y)
    for (const arc of game.arcs) {
      const start = project(arc.from), end = project(arc.to)
      eclipseArc(ctx, start.x, start.y, end.x, end.y, arc.bend, arc.life)
    }
    this.updateWingTrails(pose, player, game.hp > 0, dt)
    for (const beam of game.beams) {
      const origin = beam.to
        ? jetBodyPoint(pose, player.x, player.y, beam.offset, -23.5)
        : jetWingPoint(pose, player.x, player.y, beam.offset, -11.5)
      const end = beam.to ? project(beam.to) : { x: origin.x, y: (beam.stop ?? 0) * vertical }
      ctx.save()
      ctx.globalAlpha = Math.min(1, beam.life * 12)
      beamLine(ctx, origin.x, origin.y, end.x, end.y, beam.to ? '#da76ff' : '#48aaff')
      ctx.restore()
    }
    if (game.hp > 0) {
      const inner = game.cannonMount === 'inner'
      const surging = game.surgeLeft > 0
      const muzzleX = inner ? 7.1 : 15.5
      const muzzleY = inner ? -16 : -13
      ctx.save()
      ctx.translate(player.x, player.y)
      ctx.rotate(pose.yaw)
      ctx.scale(pose.scaleX, pose.scaleY)
      if (!game.well && game.invincible > 0 && Math.floor(time * 12) % 2) ctx.globalAlpha = .55
      drawJetAirframe(ctx, pose, {
        onWingUnder: side => {
          const flame = (12 + 3 * Math.sin(time * 79 + side)) * pose.throttle * (1 - side * pose.roll * .12)
          ctx.save()
          ctx.translate(side * 7.5, 23)
          ctx.rotate(-pose.roll * .14)
          plume(ctx, 0, 0, Math.max(4, Math.round(flame)))
          if (pose.throttle > 1.32) {
            glow(ctx, '#b8ffff', 0, 4, 10, flame * .9)
          }
          ctx.restore()
          if (inner) {
            ctx.fillStyle = '#090e1b'
            ctx.fillRect(side * 7.1 - 1.3, -19.5, 2.6, 5.5)
            ctx.fillStyle = '#d2e7fb'
            ctx.fillRect(side * 7.1 - .75, -18.8, 1.5, 4.5)
          }
          if (this.muzzle > 0) {
            glow(ctx, '#ffab3a', side * muzzleX, muzzleY, inner ? 10 : 12, inner ? 17 : 19)
            ctx.fillStyle = '#fffccf'
            ctx.fillRect(side * muzzleX - 1, muzzleY - 4, 2, 6)
          }
        },
        onWingOver: side => {
          if (surging || game.loadout === 'laser') {
            glow(ctx, '#48aaff', side * 15.5, -11.5, 8)
            ctx.fillStyle = '#dff8ff'
            ctx.fillRect(side * 15.5 - .8, -12.3, 1.6, 1.6)
          }
        },
        onBodyOver: () => {
          if (surging || game.loadout === 'tracker') {
            glow(ctx, '#da76ff', 0, -26.5, 8)
            ctx.fillStyle = '#fff2ff'
            ctx.fillRect(-.8, -27.3, 1.6, 1.6)
          }
        },
      })
      ctx.restore()
    }
    for (const effect of this.effects) {
      if (effect.life <= effect.duration) this.drawBurst(effect)
      effect.life -= dt
    }
    this.effects = this.effects.filter(effect => effect.life > 0)
    for (const drone of game.drones) {
      ctx.save()
      ctx.translate(drone.x * horizontal, drone.y * vertical)
      ctx.rotate(drone.angle)
      glow(ctx, '#36ffbb', 0, 12, 11, 22)
      this.image('drone', 0, 0)
      if (this.droneFlash > 0) glow(ctx, '#8affde', 0, -12, 13, 19)
      ctx.restore()
    }
    this.droneFlash -= dt
    swarmReticles(ctx, game.swarmLocks)
    for (const shot of game.shots) {
      if (shot.kind === 'orb') continue
      ctx.save()
      ctx.translate(shot.x * horizontal, shot.y * vertical)
      ctx.rotate(Math.atan2(shot.vx * horizontal, -shot.vy * vertical))
      if (shot.kind === 'slug') {
        glow(ctx, '#9deaff', 0, 0, 10, 13)
        const tail = 13 + Math.abs(shot.vx) * .025
        ctx.fillStyle = '#b6f6ff99'
        ctx.beginPath()
        ctx.moveTo(-1.25, 1)
        ctx.lineTo(0, tail)
        ctx.lineTo(1.25, 1)
        ctx.fill()
      }
      if (shot.kind === 'droneBolt') glow(ctx, '#29ffc1', 0, 2, 12, 23)
      if (shot.kind === 'salvo') glow(ctx, '#ff7514', 0, 9, 12, 21)
      if (shot.kind === 'swarm') {
        glow(ctx, '#36dfff', 0, 11, 12, 30)
        glow(ctx, '#f3ffff', 0, 9, 5, 15)
      }
      this.image(shot.kind, 0, 0)
      ctx.restore()
    }
    for (const shot of game.shots) {
      if (shot.kind !== 'orb') continue
      if (shot.fuse !== undefined) {
        mortarShell(ctx, shot, time, reducedMotion.matches)
        continue
      }
      const { x, y } = project(shot)
      const heading = Math.atan2(-shot.vx * horizontal, shot.vy * vertical)
      if (game.tape?.rewinding && shot.tape !== undefined) glow(ctx, '#ff3df0', x, y, 38)
      if (shot.guidance !== undefined || shot.weapon === 'missile') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#ff4d24', 0, -10, 14, 22)
        this.image('seeker', 0, 0)
        ctx.restore()
      } else if (shot.weapon === 'dumbfire') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#ff7b1c', 0, -9, 12, 19)
        this.image('dumbfire', 0, 0)
        ctx.restore()
      } else if (shot.weapon === 'bullet') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#ff9e2c', 0, 0, 14, 18)
        ctx.fillStyle = '#ffd06880'
        ctx.beginPath()
        ctx.moveTo(-1, 0)
        ctx.lineTo(0, -9)
        ctx.lineTo(1, 0)
        ctx.fill()
        ctx.scale(1.65, 1.25)
        this.image('bullet', 0, 0)
        ctx.restore()
      } else if (shot.weapon === 'sabot') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#ff851f', 0, -2, 13, 24)
        ctx.fillStyle = '#ffbc5e99'
        ctx.beginPath()
        ctx.moveTo(-1.4, 2)
        ctx.lineTo(0, -18)
        ctx.lineTo(1.4, 2)
        ctx.fill()
        ctx.scale(1.4, 1)
        this.image('sabot', 0, 0)
        ctx.restore()
      } else if (shot.weapon === 'energy') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#b83dff', 0, 2, 22, 26)
        this.image('energy', 0, 0)
        ctx.restore()
      } else if (shot.weapon === 'plasma') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#ff2638', 0, 2, 26)
        this.image('plasma', 0, 0)
        ctx.restore()
      } else if (shot.weapon === 'pulse') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(heading)
        glow(ctx, '#1cc4ff', 0, 0, 24, 18)
        ctx.scale(1.1, 1.35)
        this.image('pulse', 0, 0)
        ctx.restore()
      } else {
        glow(ctx, '#ff2e24', x, y, 20)
        this.image('orb', x, y)
      }
    }
    if (game.tape) rewindOverlay(ctx, game.tape, game.shots, time, reducedMotion.matches)
    ctx.restore()
    this.muzzle -= dt
    if (this.damage > 0) {
      ctx.strokeStyle = 'rgba(255,60,28,' + this.damage * 2 + ')'
      ctx.lineWidth = 28
      ctx.strokeRect(0, 0, WIDTH, VIEW)
      this.damage -= dt
    }
    if (this.pickupNotice) {
      this.pickupNotice.life -= dt
      if (this.pickupNotice.life <= 0) this.pickupNotice = undefined
    }
    this.drawFlash()
    this.hud(game, landmark)
    ctx.restore()
  }

  private drawPortrait(x: number, y: number, value: number) {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    glow(ctx, '#ffac22', 0, 0, 63)
    const rim = ctx.createLinearGradient(-18, -22, 18, 22)
    for (const [i, color] of ['#ad4809', '#fff3ae', '#e88f26', '#fff7b2', '#9c4a0b'].entries()) {
      rim.addColorStop(i / 4, color)
    }
    ctx.fillStyle = '#160d19'
    ctx.strokeStyle = rim
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.arc(0, 0, 23, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
    if (portrait.naturalWidth) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(0, 0, 21, 0, 2 * Math.PI)
      ctx.clip()
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      const size = portrait.naturalWidth * .66
      ctx.drawImage(portrait, (portrait.naturalWidth - size) / 2, 0, size, size, -21, -21, 42, 42)
      ctx.restore()
    }
    ctx.fillStyle = '#100f1e'
    ctx.fillRect(-22, 20, 44, 13)
    this.text('+' + value + ' CR', 0, 30, gold, 11)
    ctx.restore()
  }

  private hud(game: Combat, landmark?: string) {
    const ctx = this.ctx
    const boss = game.enemies.find(e => e.kind === 'boss')
    ctx.fillStyle = '#030609'
    ctx.fillRect(-rail, 0, rail, VIEW)
    ctx.fillRect(WIDTH, 0, rail, VIEW)
    for (let i = 0; i < 100; i++) {
      const row = VIEW - 4 - Math.round(i * (VIEW - 5) / 99)
      ctx.fillStyle = i >= game.hp ? '#18252e' : game.hp > 30 ? '#ef7e37' : '#f74726'
      ctx.fillRect(-12, row, 8, 3)
      if (boss) {
        ctx.fillStyle = i / 100 < boss.hp / boss.maxHp ? '#fa4925' : '#321820'
        ctx.fillRect(WIDTH + 4, row, 8, 3)
      }
    }
    for (let i = 0; i < bombCapacity; i++) {
      this.image('warhead', 15 + i * 24, VIEW - 15, i < game.bombs ? undefined : '#142434')
    }
    if (game.bomb?.link) {
      this.text('HYPER', 61, VIEW - 34, gold, 13)
    }
    const player = project(game.player)
    ctx.save()
    if (player.y < 60 && player.x < (game.lives ? 220 : 155)) ctx.translate(0, VIEW - 80)
    if (game.lives) {
      this.image('life', 148, 15)
      this.text('×' + game.lives, 173, 20, gold, 14)
    }
    const score = String(game.credits).padStart(7, '0') + ' CR'
    this.text(score, 62, 19, '#ff962e', 18)
    ctx.restore()
    ctx.save()
    if (player.y < 98 && player.x > WIDTH - 130) ctx.translate(0, VIEW - 80)
    ctx.fillStyle = '#041124df'
    ctx.fillRect(WIDTH - 98, 3, 94, 22 + 18 * (Number(!!game.reserve) + Number(game.repair)))
    this.text('HULL ' + game.hp, WIDTH - 51, 19, game.hp <= 30 ? orange : '#6fffc2', 14)
    if (game.reserve) this.text('ARMOR ' + game.reserve, WIDTH - 51, 37, cyan, 14)
    if (game.repair) this.text('KIT +25', WIDTH - 51, game.reserve ? 55 : 37, '#6fffc2', 14)
    ctx.restore()
    if (this.pickupNotice) {
      const x = Math.max(50, Math.min(WIDTH - 50, Math.round(player.x)))
      const y = Math.round(player.y) + (player.y < 115 ? 62 : -52)
      ctx.fillStyle = '#041124df'
      ctx.fillRect(x - 48, y - 15, 96, 21)
      this.text(this.pickupNotice.text, x, y, cyan, 14)
    }
    const phase = ['I', 'II', 'III'][boss?.level ?? 0]
    if (boss && game.uplink) {
      const net = game.uplink
      const cut = net.links.filter(link => link.cut).length
      const open = cut === net.links.length
      const rising = boss.age < net.raised + linkRise
      const dodge = !open && !rising && net.links.every(link => link.cut || game.linkArmed(link))
      let hint = (dodge ? 'DODGE RED' : 'CROSS CYAN') + ' · LINKS ' + cut + '/' + net.links.length
      if (open) hint = 'SHIELD DOWN · FIRE'
      else if (rising) hint = 'LINKS RISING'
      ctx.fillStyle = '#041124ef'
      ctx.fillRect(190, 4, 224, 21)
      this.text(phase + ' · ' + hint, 302, 19, open ? gold : dodge ? orange : cyan, 13)
    } else if (game.tape) {
      const tape = game.tape
      const pending = tape.t > tapeLength - rewindWarning
      ctx.fillStyle = '#041124ef'
      ctx.fillRect(190, 4, 220, 21)
      const hint = tape.rewinding ? 'REWIND · FIRE' : pending ? 'REWIND INCOMING' : 'RECORDING · SHIELDED'
      this.text(phase + ' · ' + hint, 300, 19, tape.rewinding || pending ? '#ff98f6' : '#6fffc2', 13)
    } else if (boss?.nextSpecial && game.stage) {
      const overdrive = boss.hp <= boss.maxHp / 4
      const panel = phasePanel(game.stage, overdrive, game.lives)
      ctx.fillStyle = overdrive ? '#330816eb' : '#20091bdf'
      ctx.fillRect(panel.x - panel.width / 2, 4, panel.width, 21)
      this.text(panel.text, panel.x, 19, overdrive ? gold : '#ffac90', 13)
    }
    if (this.wreck) {
      const t = this.wreck.age
      const bar = reducedMotion.matches ? 0 : Math.min(1, t * 3) * 26
      ctx.fillStyle = '#020912'
      ctx.fillRect(0, 0, WIDTH, bar)
      ctx.fillRect(0, VIEW - bar, WIDTH, bar)
      if (t > coreAt + .55 || reducedMotion.matches) {
        ctx.fillStyle = '#071428ed'
        ctx.fillRect(0, 195, WIDTH, 66)
        this.text((game.stage?.boss ?? 'Dreadnought').toUpperCase() + ' DOWN', 300, 225, white, 23)
        this.text('+' + this.wreck.credits + ' CR', 300, 247, gold, 14)
      }
    } else if (game.time < 2.25 && !game.well) {
      ctx.fillStyle = '#041124c9'
      ctx.fillRect(0, 172, WIDTH, 65)
      const index = game.stage ? stages.indexOf(game.stage) + 1 : 1
      this.text('MISSION 0' + index, WIDTH / 2, 194, orange, 13)
      this.text((game.stage?.place ?? 'Breakwater').toUpperCase(), WIDTH / 2, 223, white, 24)
    } else if (landmark && !boss) {
      const width = Math.max(168, landmark.length * 8 + 26)
      const center = game.lives ? 344 : WIDTH / 2
      ctx.fillStyle = '#041124df'
      ctx.fillRect(center - width / 2, 4, width, 21)
      this.text(landmark.toUpperCase(), center, 19, cyan, 13)
    }
  }
}
