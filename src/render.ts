import { sprite, spriteScale, type Sprite } from './art'
import { sound } from './audio'
import {
  type Combat, firingLances, lanceOffset, lanceWarning, volleyWarning,
  horizontal, vertical, viewWidth as WIDTH, viewHeight as VIEW,
} from './combat'
import { drawLandscape, landmarkPosition } from './ocean'
import { bombCapacity, stages, type Stage } from './campaign'
import {
  beamLine, broadsideCore, collapseRing, converge, eclipseArc, eclipseField, fireball, glow, gravityWell, hyperBlast, hyperDuration, plume, railBeam, rotor, shockwave,
} from './effects'

export const rail = 16
export const screenWidth = WIDTH + rail * 2
export const screenHeight = VIEW
// Project the original flight envelope into a landscape viewport, keeping sprites square.
function project({ x, y }: { x: number; y: number }) {
  return { x: x * horizontal, y: y * vertical }
}

const masks = new Map<string, HTMLCanvasElement>()
function mask(kind: Sprite, color: string) {
  const key = kind + color
  let image = masks.get(key)
  if (!image) {
    const source = sprite(kind)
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
  private damage = 0
  private pickupNotice?: { text: string; life: number }
  private bank = 0
  private smoke: { x: number; y: number; age: number }[] = []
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
      case 'broadside':
        if (value === 2) this.shake = Math.max(this.shake, 3.5)
        break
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
    const img = tint ? mask(kind, tint) : sprite(kind, terrain)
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
    if (!reduced) {
      ctx.fillStyle = '#01091566'
      ctx.fillRect(0, 0, WIDTH, VIEW)
      for (const side of [-1, 1]) {
        const edge = x + side * (125 + 72 * (1 - reveal))
        ctx.fillStyle = '#ff934d'
        for (const dy of [-1, 1]) {
          ctx.fillRect(edge, y + dy * 61, -side * 20, 2)
          ctx.fillRect(edge, y + dy * 61, -side * 2, -dy * 14)
        }
        for (const [dx, dy] of [[74, 44], [45, 54], [15, 56]]) {
          glow(ctx, '#ff6121', x + side * dx, y - dy, 25, 52)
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
    ctx.fillStyle = '#ff8043'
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
    this.text('HOSTILE INBOUND', 0, -23, orange, 11)
    this.text((stage?.boss ?? 'Dreadnought').toUpperCase(), 0, 9, white, 28)
    this.text((stage?.special ?? 'Cannon barrage').toUpperCase(), 0, 31, orange, 12)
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

  draw(game: Combat, dt: number, steer: number) {
    const ctx = this.ctx
    const time = game.time + (reducedMotion.matches ? 0 : this.wreck?.age ?? 0)
    const player = project(game.player)
    const enemies = game.enemies.map(enemy => ({ ...enemy, ...project(enemy) }))
    ctx.save()
    const scale = ctx.canvas.width / screenWidth
    ctx.setTransform(scale, 0, 0, scale, rail * scale, 0)
    ctx.save()
    if (this.shake > .5 && !reducedMotion.matches) {
      ctx.translate(Math.round(Math.sin(time * 154) * this.shake), Math.round(Math.cos(time * 95) * this.shake))
      this.shake *= Math.exp(-13 * dt)
    }
    drawLandscape(ctx, game.scroll * vertical + (time - game.time) * 30, time, game.stage?.terrain)
    const entering = enemies.find(e => e.kind === 'boss' && e.age < 2.35)
    if (entering) this.arrival(entering, game.stage)
    ctx.globalAlpha = .38
    for (const e of enemies) {
      if (e.kind !== 'turret') this.image(e.kind, e.x - 16, e.y + 43, '#010c22')
    }
    if (game.hp > 0) this.image('jet', player.x - 24, player.y - 33, '#010c22')
    ctx.globalAlpha = 1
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
        this.image(e.kind, e.x, e.y, white)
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
      } else if (e.windup > 0) {
        const charge = 1 - e.windup / volleyWarning
        const seeker = e.kind === 'hunter'
        const snap = seeker || e.kind === 'interceptor' || e.kind === 'heavy' || e.kind === 'boss'
        const halo = seeker ? '#ff2480' : '#ff3d24'
        const size = 12 + Math.floor(16 * charge)
        const guns = e.kind === 'boss' ? [-60, 0, 60] : e.kind === 'heli' ? [-16, 16] : [0]
        for (const gun of guns) {
          const gx = e.x + gun * horizontal
          const gy = e.y + (e.kind === 'boss' ? 36 : 10)
          glow(ctx, halo, gx, gy, size)
          if (snap && !reducedMotion.matches) {
            ctx.strokeStyle = seeker ? '#ff82c4cc' : '#ffab66bf'
            ctx.lineWidth = 1.4
            ctx.beginPath()
            ctx.arc(gx, gy, 3.5 + 10 * (1 - charge), 0, Math.PI * 2)
            ctx.stroke()
          }
          const reach = 4 + 5 * charge
          ctx.fillStyle = seeker ? '#ffe6f4' : '#ffffd4'
          ctx.fillRect(gx - reach, gy - .9, reach * 2, 1.8)
          ctx.fillRect(gx - .9, gy - reach, 1.8, reach * 2)
          ctx.fillRect(gx - 2, gy - 2, 4, 4)
        }
      }
    }
    for (const rail of game.rails) railBeam(ctx, rail, reducedMotion.matches)
    if (time - this.lastPuff >= .035) {
      for (const shot of game.shots) {
        if (shot.kind === 'rocket' || shot.kind === 'salvo') this.smoke.push({ ...project(shot), age: 0 })
      }
      this.lastPuff = time
    }
    for (const puff of this.smoke) {
      puff.age += dt
      ctx.globalAlpha = Math.max(0, .45 - puff.age * 1.3)
      glow(ctx, '#bdebf4', puff.x, puff.y + 8 + puff.age * 32, 11 + puff.age * 50)
    }
    this.smoke = this.smoke.filter(puff => puff.age < .35)
    ctx.globalAlpha = 1
    this.drawBomb(game.bomb)
    eclipseField(ctx, game, player.x, player.y)
    for (const arc of game.arcs) {
      const start = project(arc.from), end = project(arc.to)
      eclipseArc(ctx, start.x, start.y, end.x, end.y, arc.bend, arc.life)
    }
    this.bank += (steer - this.bank) * (1 - Math.exp(-14 * dt))
    const jetScaleX = 1.13 - Math.abs(this.bank) * .25
    const jetTilt = this.bank * .09
    const cos = Math.cos(jetTilt), sin = Math.sin(jetTilt)
    for (const beam of game.beams) {
      const sx = beam.offset * jetScaleX
      const sy = (beam.to ? -23.5 : -11.5) * 1.12
      const x = player.x + sx * cos - sy * sin
      const y = player.y + sx * sin + sy * cos
      const end = beam.to ? project(beam.to) : { x, y: 0 }
      ctx.save()
      ctx.globalAlpha = Math.min(1, beam.life * 12)
      beamLine(ctx, x, y, end.x, end.y, beam.to ? '#da76ff' : '#48aaff')
      ctx.restore()
    }
    if (game.hp > 0) {
      const inner = game.cannonMount === 'inner'
      const surging = game.surgeLeft > 0
      const muzzleX = inner ? 7.1 : 15.5
      const muzzleY = inner ? -16 : -13
      ctx.save()
      ctx.translate(player.x, player.y)
      ctx.rotate(jetTilt)
      ctx.scale(jetScaleX, 1.12)
      if (!game.well && game.invincible > 0 && Math.floor(time * 12) % 2) ctx.globalAlpha = .55
      for (const side of [-1, 1]) {
        plume(ctx, side * 7.5, 23, 12 + Math.round(3 * Math.sin(time * 79)))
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
      }
      this.image('jet', 0, 0)
      if (surging || game.loadout === 'laser') {
        for (const side of [-1, 1]) {
          glow(ctx, '#48aaff', side * 15.5, -11.5, 8)
          ctx.fillStyle = '#dff8ff'
          ctx.fillRect(side * 15.5 - .8, -12.3, 1.6, 1.6)
        }
      }
      if (surging || game.loadout === 'tracker') {
        glow(ctx, '#da76ff', 0, -26.5, 8)
        ctx.fillStyle = '#fff2ff'
        ctx.fillRect(-.8, -27.3, 1.6, 1.6)
      }
      ctx.restore()
    }
    for (const effect of this.effects) {
      if (effect.life <= effect.duration) this.drawBurst(effect)
      effect.life -= dt
    }
    this.effects = this.effects.filter(effect => effect.life > 0)
    for (const core of game.cores) broadsideCore(ctx, core, reducedMotion.matches)
    for (const shot of game.shots) {
      if (shot.kind === 'orb') continue
      ctx.save()
      ctx.translate(shot.x * horizontal, shot.y * vertical)
      ctx.rotate(Math.atan2(shot.vx * horizontal, -shot.vy * vertical))
      if (shot.kind === 'slug') {
        glow(ctx, shot.payload === 'broadside' ? '#ffb01c' : '#9deaff', 0, 0, 10, 13)
        const tail = 13 + Math.abs(shot.vx) * .025
        ctx.fillStyle = shot.payload === 'broadside' ? '#ffcc61ce' : '#b6f6ff99'
        ctx.beginPath()
        ctx.moveTo(-1.25, 1)
        ctx.lineTo(0, tail)
        ctx.lineTo(1.25, 1)
        ctx.fill()
      }
      if (shot.kind === 'rocket') plume(ctx, 0, 8, 13)
      if (shot.kind === 'salvo') glow(ctx, '#ff7514', 0, 9, 12, 21)
      this.image(shot.kind, 0, 0)
      ctx.restore()
    }
    for (const shot of game.shots) {
      if (shot.kind !== 'orb') continue
      const { x, y } = project(shot)
      if (shot.guidance !== undefined) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(Math.atan2(-shot.vx * horizontal, shot.vy * vertical))
        glow(ctx, '#ff2081', 0, 0, 21)
        ctx.fillStyle = '#ff3b82'
        ctx.beginPath()
        ctx.moveTo(0, 10)
        ctx.lineTo(-7, -7)
        ctx.lineTo(0, -4)
        ctx.lineTo(7, -7)
        ctx.fill()
        ctx.fillStyle = '#fff5ee'
        ctx.fillRect(-2, -4, 4, 9)
        ctx.fillStyle = shot.guidance ? '#ffb4db' : '#ff547a'
        ctx.fillRect(-1, -14, 2, 9)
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
    this.hud(game)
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
      ctx.drawImage(portrait, 39, 3, 620, 620, -21, -21, 42, 42)
      ctx.restore()
    }
    ctx.fillStyle = '#100f1e'
    ctx.fillRect(-22, 20, 44, 13)
    this.text('+' + value + ' CR', 0, 30, gold, 11)
    ctx.restore()
  }

  private hud(game: Combat) {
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
    ctx.fillRect(WIDTH - 98, 3, 94, game.reserve ? 40 : 22)
    this.text('HULL ' + game.hp, WIDTH - 51, 19, game.hp <= 30 ? orange : '#6fffc2', 14)
    if (game.reserve) this.text('ARMOR ' + game.reserve, WIDTH - 51, 37, cyan, 14)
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
      const tip = game.stage?.loan === game.loadout ? {
        broadside: 'Broadside · Aim for the middle of a formation',
        eclipse: 'Eclipse · Hold to catch shots, release at three arcs',
        tracker: 'Tracking laser · Keep enemies ahead to lock on',
      }[game.loadout] : undefined
      ctx.fillStyle = '#041124c9'
      ctx.fillRect(0, 172, WIDTH, tip ? 90 : 65)
      const index = game.stage ? stages.indexOf(game.stage) + 1 : 1
      this.text('MISSION 0' + index, WIDTH / 2, 194, orange, 13)
      this.text((game.stage?.place ?? 'Breakwater').toUpperCase(), WIDTH / 2, 223, white, 24)
      if (tip) this.text(tip, WIDTH / 2, 247, cyan, 14)
    } else if (game.stage && !boss) {
      const row = landmarkPosition(game.stage, game.scroll * vertical)
      if (row > 90 && row < 285) {
        ctx.fillStyle = '#041124df'
        ctx.fillRect(WIDTH / 2 - 99, 4, 198, 21)
        this.text(game.stage.landmark.toUpperCase(), WIDTH / 2, 19, cyan, 13)
      }
    }
  }
}
