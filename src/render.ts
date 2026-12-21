import { drawJetAirframe, drawJetShadow, sprite, spriteScale, type Sprite } from './art'
import { sound } from './audio'
import {
  type Combat, firingLances, lanceOffset, lanceWarning, volleyWarning,
  horizontal, vertical, scrollSpeed, viewWidth as WIDTH, viewHeight as VIEW,
} from './combat'
import { JetAttitude, jetBodyPoint, jetWingPoint, type JetPose } from './jetMotion'
import { drawLandscape } from './ocean'
import { bombCapacity, stages, type Stage } from './campaign'
import {
  beamLine, swarmReticles, collapseRing, converge, eclipseArc, eclipseField, fireball, glow, gravityWell, hyperBlast, hyperDuration, plume, railBeam, rotor, shockwave,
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
  get resultDelay() { return this.wreck && !reducedMotion.matches ? 2.2 : .85 }
  private muzzle = 0
  private droneFlash = 0
  private damage = 0
  private pickupNotice?: { text: string; life: number }
  private attitude = new JetAttitude()
  private wingTrails: { x: number; y: number; age: number; strength: number; cut: boolean }[][] = [[], []]
  private smoke: { x: number; y: number; vx: number; vy: number; age: number }[] = []
  private lastPuff = 0
  private detonations: { x: number; y: number; age: number; hyper: boolean }[] = []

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
          this.burst(x, y, 42, .38)
          if (!reducedMotion.matches) {
            for (const side of [-1, 1]) {
              for (let i = 0; i < 5; i++) {
                this.burst(x + side * (78 - 13 * i), y + 10 * Math.sin(i * 3.8), 25 + i * 4, .45, undefined, .08 * i + (side > 0 ? .18 : .04))
              }
            }
          }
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
      if (blast.hyper) {
        hyperBlast(ctx, blast.age)
        if (blast.age < .2 && blast.age + dt >= .2) this.shake = 10
      } else shockwave(ctx, blast.age)
      ctx.restore()
      blast.age += dt
    }
    if (this.detonations.length) {
      this.detonations = this.detonations.filter(b => b.age < (b.hyper ? hyperDuration : 1))
    }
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
    const heat = Math.max(0, (bomb.age - .38) / .62)
    const size = 1.06 - bomb.age * .35
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    this.image('bomb', -12 * size, 25 * size, '#01142888')
    if (heat > 0) {
      ctx.globalAlpha = heat
      glow(ctx, '#ff6516', 0, 0, 70 + heat * 95)
      ctx.strokeStyle = '#ffdc7e'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, 58 - heat * 49, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.scale(size, size)
    ctx.rotate(Math.atan2((240 - bomb.origin.x) * horizontal, (bomb.origin.y - bomb.y) * vertical))
    this.image('bomb', 0, 0)
    glow(ctx, '#ffb326', 0, -4, 9 + heat * 33)
    if (heat > .5) glow(ctx, '#fffada', 0, -4, (heat - .5) * 105)
    ctx.restore()
  }

  private arrival(boss: Combat['enemies'][number], stage?: Stage) {
    const { age, x, y } = boss
    const ctx = this.ctx
    const reduced = reducedMotion.matches
    const reveal = reduced ? 1 : 1 - Math.max(0, 1 - age / .55) ** 4
    const fade = Math.min(1, (2.35 - age) * 3)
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

  private breakup(dt: number, stage?: Stage) {
    const wreck = this.wreck!
    const { x, y, age } = wreck
    wreck.age += dt
    if (reducedMotion.matches) return
    const ctx = this.ctx
    const hull = sprite('boss', stage?.terrain)
    const blast = age - .62
    if (blast < 0 && wreck.age >= .62) {
      this.shake = 9
      sound('breakup', (x - WIDTH / 2) / WIDTH)
    }
    ctx.save()
    ctx.translate(x, y)
    // Keep the wing roots attached until their respective charges go off.
    for (const side of [-1, 0, 1]) {
      if (!side && blast >= 0) continue
      const t = Math.max(0, age - (side < 0 ? .16 : .3))
      if (t >= 1.4) continue
      const width = side ? 58 : 74
      const left = side < 0 ? 0 : side ? 132 : 58
      const offset = side * (66 * horizontal + t * 100)
      ctx.save()
      ctx.translate(offset, side ? 128 * t ** 2 - t * 23 : age * 28)
      ctx.rotate(side * t * 2.45)
      ctx.globalAlpha = Math.min(1, (1.4 - t) * 2)
      ctx.drawImage(hull, left * spriteScale, 0, width * spriteScale, hull.height,
        -width * horizontal / 2, -59, width * horizontal, 118)
      if (side && t > 0) {
        glow(ctx, '#ff5d13', -side * 31, 0, 54)
        ctx.drawImage(fireball((t * 1.8) % 1), -side * 31 - 25, -25, 50, 50)
      }
      ctx.restore()
    }
    if (blast < 0) glow(ctx, '#ffab46', 0, 12, 30 + 340 * age ** 2)
    else if (blast < 1) {
      ctx.translate(0, 18)
      shockwave(ctx, blast)
      for (let i = 0; i < 46; i++) {
        const a = i * 2.4
        const r = (90 + (i * 43) % 230) * blast
        ctx.globalAlpha = 1 - blast
        const dx = Math.cos(a) * r, dy = Math.sin(a) * r + 112 * blast ** 2
        ctx.fillStyle = i % 2 ? '#f09841' : '#ffe5ae'
        ctx.fillRect(dx, dy, 3, 2)
        if (!(i % 3)) glow(ctx, '#ff6817', dx, dy, 13)
      }
    }
    ctx.restore()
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
    const entering = enemies.find(e => e.kind === 'boss' && e.age < 2.35)
    if (entering) this.arrival(entering, game.stage)
    ctx.globalAlpha = .38
    for (const e of enemies) {
      if (e.kind !== 'turret') this.image(e.kind, e.x - 16, e.y + 43, '#010c22', game.stage?.terrain)
    }
    ctx.globalAlpha = 1
    if (game.hp > 0) drawJetShadow(ctx, pose, player.x, player.y)
    this.drawDetonations(dt)
    if (this.wreck) this.breakup(dt, game.stage)
    if (game.well) gravityWell(ctx, game.well, reducedMotion.matches)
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
    for (const rail of game.rails) railBeam(ctx, rail, reducedMotion.matches)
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
      const end = beam.to ? project(beam.to) : { x: origin.x, y: 0 }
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
      const { x, y } = project(shot)
      const heading = Math.atan2(-shot.vx * horizontal, shot.vy * vertical)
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
        glow(ctx, '#ff9e2c', 0, 0, 9, 13)
        ctx.fillStyle = '#ffd06880'
        ctx.beginPath()
        ctx.moveTo(-1, 0)
        ctx.lineTo(0, -9)
        ctx.lineTo(1, 0)
        ctx.fill()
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
        this.image('pulse', 0, 0)
        ctx.restore()
      } else {
        glow(ctx, '#ff2e24', x, y, 20)
        this.image('orb', x, y)
      }
    }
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
    if (game.lives) {
      this.image('life', 148, 15)
      this.text('×' + game.lives, 173, 20, gold, 14)
    }
    const score = String(game.credits).padStart(7, '0') + ' CR'
    this.text(score, 62, 19, '#ff962e', 18)
    ctx.fillStyle = '#041124df'
    ctx.fillRect(WIDTH - 98, 3, 94, 22 + 18 * (Number(!!game.reserve) + Number(game.repair)))
    this.text('HULL ' + game.hp, WIDTH - 51, 19, game.hp <= 30 ? orange : '#6fffc2', 14)
    if (game.reserve) this.text('ARMOR ' + game.reserve, WIDTH - 51, 37, cyan, 14)
    if (game.repair) this.text('KIT +25', WIDTH - 51, game.reserve ? 55 : 37, '#6fffc2', 14)
    if (this.pickupNotice) {
      const player = project(game.player)
      const x = Math.max(50, Math.min(WIDTH - 50, Math.round(player.x)))
      const y = Math.round(player.y) + (player.y < 115 ? 62 : -52)
      ctx.fillStyle = '#041124df'
      ctx.fillRect(x - 48, y - 15, 96, 21)
      this.text(this.pickupNotice.text, x, y, cyan, 14)
    }
    if (boss?.nextSpecial && game.stage) {
      const overdrive = boss.hp <= boss.maxHp / 4
      ctx.fillStyle = overdrive ? '#330816eb' : '#20091bdf'
      ctx.fillRect(WIDTH / 2 - 112, 4, 224, 21)
      const phaseLabel = (overdrive ? 'III · ' : 'II · ') + game.stage.special.toUpperCase() + (overdrive ? ' · OVERDRIVE' : '')
      this.text(phaseLabel, WIDTH / 2, 19, overdrive ? gold : '#ffac90', 13)
    }
    if (this.wreck) {
      const t = this.wreck.age
      const bar = reducedMotion.matches ? 0 : Math.min(1, t * 3) * 26
      ctx.fillStyle = '#020912'
      ctx.fillRect(0, 0, WIDTH, bar)
      ctx.fillRect(0, VIEW - bar, WIDTH, bar)
      if (t > 1.08 || reducedMotion.matches) {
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
