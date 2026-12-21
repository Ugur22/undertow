import {
  horizonCore, horizonScale, type Well, eclipseDuration, eclipseRadius, horizonDuration, horizontal,
  railCharge, railDuration, railHalfWidth, railPath, vertical, type Combat, type RailTint,
  gateLanes, gateRow, laneWidth, type TollGate, type Barrier, type Shot, columnRow, mortarRadius,
  type Run, runPoint, runAim, runContact, type Tide, waterline, bandSplit, channelWidth, currentSpeed,
  type Uplink, type Link, linkRise, type Tape, tapeLength, rewindWarning,
} from './combat'

const fireFrames: HTMLCanvasElement[] = []

const tau = Math.PI * 2

export function gravityWell(ctx: CanvasRenderingContext2D, well: Well, reduced: boolean) {
  const age = well.age
  const size = reduced ? 1 : horizonScale(age)
  const spin = reduced ? 0 : age * 1.7 + age ** 3 * .09
  const x = well.x * horizontal, y = well.y * vertical
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = reduced ? .55 : Math.min(.81, age * 2.8)
  ctx.fillStyle = '#04041a'
  ctx.fillRect(-320, -240, 640, 540)
  ctx.globalAlpha = 1
  glow(ctx, '#361475', 0, 0, 660 * size)
  const rim = horizonCore * size
  for (let i = 0; i < 145; i++) {
    const phase = (i * .618 + (reduced ? 0 : age * (.53 + i % 6 * .045))) % 1
    const a = i * 3.71 + spin * .4 + phase ** 2 * 3.5
    const d = rim + (400 - rim) * (1 - phase)
    const sweep = .026 + phase ** 3 * .42
    ctx.globalAlpha = Math.sin(phase * Math.PI) * .8 * size
    ctx.strokeStyle = i % 4 ? '#bcb1ff' : '#67e6ff'
    ctx.lineWidth = i % 6 === 0 ? 1.6 : .65
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d)
    ctx.quadraticCurveTo(Math.cos(a + sweep / 2) * (d - 4), Math.sin(a + sweep / 2) * (d - 4),
      Math.cos(a + sweep) * (d - 16), Math.sin(a + sweep) * (d - 16))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.rotate(-.22)
  ctx.scale(size, size)
  glow(ctx, '#9256ff', 0, 0, 414, 350)
  glow(ctx, '#a377ff', 0, 0, 650, 104)
  // The far side of the disk bends over the shadow. Its near side crosses in front.
  for (const front of [false, true]) {
    if (front) {
      ctx.fillStyle = '#02010a'
      ctx.beginPath()
      ctx.arc(0, 0, horizonCore, 0, tau)
      ctx.fill()
      for (const [width, color] of [[13, '#8e53ff40'], [6, '#bb87ff88'], [2, '#fff1ff']] as const) {
        ctx.lineWidth = width
        ctx.strokeStyle = color
        ctx.stroke()
      }
    }
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.beginPath()
    ctx.rect(-270, front ? 0 : -165, 540, 165)
    ctx.clip()
    for (let i = 0; i < 96; i++) {
      const f = i / 96
      const r = 82 + f ** 1.65 * 164
      const h = front ? 13 + f * 30 : 73 + f * 44
      const angle = spin * (2.1 - f) + i * 2.4
      ctx.globalAlpha = (.18 + .44 * Math.sin(i * 35) ** 2) * (1 - f * .88)
      ctx.strokeStyle = f < .17 ? '#ffc990' : f < .53 ? '#b564ff' : '#48acff'
      ctx.lineWidth = .75 + (i % 5) * .62
      ctx.beginPath()
      ctx.ellipse(0, 0, r, h, 0, angle, angle + (i % 5 ? .85 : tau))
      ctx.stroke()
    }
    ctx.restore()
  }
  for (const side of [-1, 1]) {
    glow(ctx, '#886aff', side * 115, 0, 208, 38)
    glow(ctx, '#faedff', side * 95, 0, 122, 8)
  }
  ctx.restore()
  if (!reduced && age > horizonDuration - .42) {
    glow(ctx, '#dfdbff', x, y, 560 * (1 - size), 15)
  }
}

export function collapseRing(ctx: CanvasRenderingContext2D, radius: number, t: number, reduced: boolean) {
  ctx.globalAlpha = (1 - t) ** 2
  const reach = reduced ? radius : radius * (1 - (1 - t) ** 3)
  glow(ctx, '#8252ff', 0, 0, reach * 2)
  glow(ctx, '#eccfff', 0, 0, 380 * (1 - t))
  glow(ctx, '#ebffff', 0, 0, radius * 1.6, 18)
  for (const [scale, width, tint] of [[1, 2, '#d7feff'], [.98, 14, '#a673ff99'], [.9, 6, '#688bff99']] as const) {
    ctx.strokeStyle = tint
    ctx.lineWidth = reduced ? 1 : width
    ctx.beginPath()
    ctx.arc(0, 0, reach * scale, 0, tau)
    ctx.stroke()
  }
}

export function swarmReticles(ctx: CanvasRenderingContext2D, locks: Combat['swarmLocks']) {
  if (!locks.length) return
  ctx.save()
  const counts = new Map<Combat['enemies'][number], number>()
  for (const e of locks) if (e.hp > 0) counts.set(e, (counts.get(e) ?? 0) + 1)
  for (const [e, count] of counts) {
    const x = e.x * horizontal, y = e.y * vertical
    const radius = e.kind === 'boss' ? 34 : 18
    ctx.beginPath()
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      ctx.moveTo(x + dx * (radius - 7), y + dy * radius)
      ctx.lineTo(x + dx * radius, y + dy * radius)
      ctx.lineTo(x + dx * radius, y + dy * (radius - 7))
    }
    ctx.lineWidth = 3.5
    ctx.strokeStyle = '#09111ebf'
    ctx.stroke()
    ctx.strokeStyle = '#ffdc69'
    ctx.lineWidth = 1.5
    ctx.stroke()
    for (let i = 0; i < count; i++) {
      const px = x + (i - (count - 1) / 2) * 6
      ctx.fillStyle = '#151627'
      ctx.fillRect(px - 3, y + radius - 2, 6, 6)
      ctx.fillStyle = '#ffdc69'
      ctx.fillRect(px - 2, y + radius - 1, 4, 4)
    }
  }
  ctx.restore()
}

export function eclipseField(ctx: CanvasRenderingContext2D, game: Combat, x: number, y: number) {
  const { charge, captured } = game.eclipse
  if (!charge) return
  const r = eclipseRadius
  const tau = Math.PI * 2
  const progress = charge / eclipseDuration
  ctx.save()
  ctx.translate(x, y)
  const shade = ctx.createRadialGradient(0, 0, 24, 0, 0, r)
  shade.addColorStop(0, '#130a2000')
  shade.addColorStop(.83, '#16082889')
  shade.addColorStop(1, '#ffb53630')
  ctx.fillStyle = shade
  ctx.strokeStyle = '#ffcb5c88'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, tau)
  ctx.fill()
  ctx.stroke()
  ctx.rotate(-Math.PI / 2)
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, tau * progress)
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff4af'
  ctx.stroke()
  ctx.rotate(charge * 2.8)
  for (let i = 0; i < 3; i++) {
    ctx.rotate(tau / 3)
    ctx.beginPath()
    ctx.arc(0, 0, r - 6, -.92, .92)
    ctx.quadraticCurveTo(r + 1, 0, Math.cos(.92) * (r - 6), -Math.sin(.92) * (r - 6))
    ctx.fillStyle = i < game.eclipseArcs ? '#ffd65f' : '#f498333d'
    ctx.fill()
    glow(ctx, '#ff982b', r - 9, 0, 18)
  }
  ctx.rotate(-charge * 7)
  for (let i = 0; i < captured; i++) {
    ctx.rotate(tau / captured)
    glow(ctx, '#52ffff', 48, 0, 24)
    ctx.fillStyle = '#edffff'
    ctx.fillRect(45, -3, 6, 6)
    ctx.fillRect(47, -7, 2, 14)
  }
  ctx.restore()
}

export function eclipseArc(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number, bend: number, life: number) {
  const length = Math.hypot(tx - x, ty - y)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(ty - y, tx - x))
  ctx.globalAlpha = Math.min(1, life * 4)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(length * .46, bend, length, 0)
  for (const [width, color] of [[15, '#ff68102b'], [6, '#ffa728a0'], [2, '#fffac8']] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const t = Math.min(1, (.36 - life) * 5)
  glow(ctx, '#ffca28', length * t * (.92 + .08 * t), 2 * t * (1 - t) * bend, 33)
  glow(ctx, '#ffdb35', length, 0, 39)
  ctx.restore()
}

// Distort the expanding flame front so hot pockets break up into smoke at different rates.
export function fireball(progress: number) {
  const frame = Math.min(23, Math.floor(progress * 24))
  if (fireFrames[frame]) return fireFrames[frame]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 80
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(80, 80)
  const t = frame / 24
  const radius = 6 + 25 * Math.sqrt(t)
  const colors = [0x26171b, 0x421f18, 0x722910, 0xa53c0c, 0xe1560a, 0xff8520, 0xffbc30, 0xffe375, 0xfffce0]
  for (let y = -40; y < 40; y++) {
    for (let x = -40; x < 40; x++) {
      const angle = Math.atan2(y, x)
      const waves = Math.sin(angle * 6 + t * 5) * 2 + Math.cos(angle * 11 - t * 3) * 1.4
      const turbulence = Math.sin(x * .51 + y * .21 + t * 13) + Math.cos(y * .58 - x * .29 + t * 9)
        + Math.cos(x * 1.61 - y * .84 + t * 11) * .5
      const dist = Math.hypot(x, y) + waves * .68 + turbulence * .73
      const edge = Math.abs(dist - radius * Math.min(1, t * 1.8))
      const thickness = 5 + 9 * (1 - t)
      if (edge > thickness + turbulence * .5) continue
      const heat = 1.14 - (edge / thickness) ** 1.45 - t * .85 + turbulence * .09 - y * .004
      const color = colors[Math.max(0, Math.min(8, Math.floor(heat * 9)))]
      const alpha = Math.min(1, (1 - t) * 3, Math.max(.75, heat + .58))
      const offset = ((y + 40) * 80 + x + 40) * 4
      image.data.set([color >> 16, color >> 8 & 255, color & 255, alpha * 255], offset)
    }
  }
  ctx.putImageData(image, 0, 0)
  fireFrames[frame] = canvas
  return canvas
}

export function rotor(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number) {
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.rotate(angle)
  for (let side = 0; side < 2; side++) {
    ctx.fillStyle = '#17233847'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 37, -.58, 0)
    ctx.fill()
    ctx.fillStyle = '#09111c'
    ctx.fillRect(2, -2, 33, 4)
    ctx.fillStyle = '#697380'
    ctx.fillRect(5, -2, 25, 1)
    ctx.fillStyle = '#ffbc30'
    ctx.fillRect(31, -2, 6, 4)
    ctx.rotate(Math.PI)
  }
  ctx.fillStyle = '#ff6927'
  ctx.fillRect(-3, -3, 6, 6)
  ctx.fillStyle = '#262636'
  ctx.fillRect(-2, -2, 4, 4)
  ctx.restore()
}

const railPalettes: Record<RailTint, {
  cold: string; hot: string; guideBg: string; guideCold: string; guideHot: string
  spark: string; coreFill: string; haloEdge: string; haloMid: string; haloCenter: string
  sheath: string; muzzle: string; impact: string
}> = {
  crimson: {
    cold: '#ff244c', hot: '#ff0d3c', guideBg: '#510921', guideCold: '#ff6b86', guideHot: '#ffd0dc',
    spark: '#ff9bb0', coreFill: '#ffdbe3', haloEdge: '#ff154b', haloMid: '#ff104b', haloCenter: '#ff9c6d',
    sheath: '#ff7864', muzzle: '#ff244f', impact: '#ffad60',
  },
  cyan: {
    cold: '#10c8ff', hot: '#00e5ff', guideBg: '#06384f', guideCold: '#5ce4ff', guideHot: '#d4fbff',
    spark: '#8cf4ff', coreFill: '#dcfeff', haloEdge: '#00b8ff', haloMid: '#00d9ff', haloCenter: '#94fbff',
    sheath: '#4ceeff', muzzle: '#00d5ff', impact: '#6cf7ff',
  },
  amber: {
    cold: '#ff8c1a', hot: '#ffb319', guideBg: '#4d2305', guideCold: '#ffb454', guideHot: '#fff0c7',
    spark: '#ffd280', coreFill: '#fff1cc', haloEdge: '#ff6a00', haloMid: '#ff9500', haloCenter: '#ffe082',
    sheath: '#ffb94e', muzzle: '#ff8811', impact: '#ffd066',
  },
  jade: {
    cold: '#14e899', hot: '#42ffb4', guideBg: '#003c3a', guideCold: '#66ffc0', guideHot: '#ecfff4',
    spark: '#aeffdb', coreFill: '#effff3', haloEdge: '#00ae82', haloMid: '#0be39f', haloCenter: '#c4ffde',
    sheath: '#67ffcb', muzzle: '#39ffaf', impact: '#adffdf',
  },
  violet: {
    cold: '#a938ff', hot: '#cf52ff', guideBg: '#2e084f', guideCold: '#cb80ff', guideHot: '#f3dcff',
    spark: '#dfa6ff', coreFill: '#f4e0ff', haloEdge: '#901aff', haloMid: '#b538ff', haloCenter: '#f3a6ff',
    sheath: '#d875ff', muzzle: '#b833ff', impact: '#e89eff',
  },
}

export function railBeam(ctx: CanvasRenderingContext2D, rail: Combat['rails'][number], reduced: boolean) {
  const { countdown, warning } = rail
  if (countdown > warning) return
  const theme = railPalettes[rail.tint ?? 'crimson']
  const { x, y, ux, uy, length } = railPath(rail)
  const width = rail.halfWidth ?? railHalfWidth
  const scale = width / railHalfWidth
  ctx.save()
  ctx.transform(uy, -ux, ux, uy, x, y)
  if (countdown > 0) {
    const charge = 1 - countdown / warning
    const hot = Math.max(0, 1 - countdown / railCharge)
    const color = hot > 0 ? theme.hot : theme.cold
    const guide = length * (reduced ? 1 : Math.min(1, (warning - countdown) / .12))
    ctx.globalAlpha = .65 + .35 * charge
    ctx.fillStyle = theme.guideBg
    ctx.fillRect(-1.7 * scale, 0, 3.4 * scale, guide)
    ctx.fillStyle = hot > 0 ? theme.guideHot : theme.guideCold
    ctx.fillRect(-.8 * scale, 0, 1.6 * scale, guide)
    ctx.globalAlpha = 1
    glow(ctx, color, 0, 0, (34 + charge * 46) * scale)
    if (!reduced) {
      ctx.fillStyle = theme.spark
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5 + charge
        const radius = (6 + 23 * ((i * .37 + 2 * (1 - charge)) % 1)) * scale
        ctx.fillRect(Math.cos(angle) * radius - 1, Math.sin(angle) * radius - 1, 2, 2)
      }
    }
    ctx.lineWidth = 2
    ctx.strokeStyle = color
    ctx.fillStyle = hot > 0 ? '#ffffff' : theme.coreFill
    ctx.beginPath()
    ctx.arc(0, 0, (2.5 + charge * 5) * scale, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    glow(ctx, theme.guideHot, 0, 0, (14 + hot * 68) * scale, 7)
  } else {
    const remaining = 1 + countdown / railDuration
    const flare = reduced ? 0 : Math.max(0, 1 + countdown / .1)
    const core = (3 + 3 * remaining + 5 * flare) * scale
    const halo = ctx.createLinearGradient(-width * 2, 0, width * 2, 0)
    halo.addColorStop(0, theme.haloEdge + '00')
    halo.addColorStop(.25, theme.haloEdge + '66')
    halo.addColorStop(.3, theme.haloMid + 'df')
    halo.addColorStop(.5, theme.haloCenter)
    halo.addColorStop(.7, theme.haloMid + 'df')
    halo.addColorStop(.75, theme.haloEdge + '66')
    halo.addColorStop(1, theme.haloEdge + '00')
    ctx.fillStyle = halo
    ctx.fillRect(-width * 2, 0, width * 4, length)
    ctx.fillStyle = theme.sheath
    ctx.fillRect(-core - 3 * scale, 0, core * 2 + 6 * scale, length)
    ctx.fillStyle = '#fffde8'
    ctx.fillRect(-core, 0, core * 2, length)
    ctx.beginPath()
    ctx.arc(0, 0, core, 0, Math.PI * 2)
    ctx.fill()
    glow(ctx, theme.muzzle, 0, 0, 94 * scale, 72 * scale)
    glow(ctx, '#fffbdd', 0, 0, (42 + flare * 74) * scale, 26 * scale)
    glow(ctx, theme.impact, 0, length, 52 * scale, 48 * scale)
    glow(ctx, '#fffae7', 0, length, 34 * scale, 24 * scale)
  }
  ctx.restore()
}

export function beamLine(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number, color: string) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(endX, endY)
  ctx.lineWidth = 12
  ctx.strokeStyle = color + '47'
  ctx.stroke()
  ctx.lineWidth = 5
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#ffffed'
  ctx.stroke()
  glow(ctx, color, x, y, 24, 38)
  glow(ctx, '#fffce3', x, y, 10, 23)
  glow(ctx, color, endX, endY, 24)
}

const halos = new Map<string, HTMLCanvasElement>()
export function glow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height = width) {
  let halo = halos.get(color)
  if (!halo) {
    halo = document.createElement('canvas')
    halo.width = halo.height = 48
    const light = halo.getContext('2d')!
    const fade = light.createRadialGradient(24, 24, 0, 24, 24, 24)
    fade.addColorStop(0, color)
    fade.addColorStop(.24, color + '88')
    fade.addColorStop(1, color + '00')
    light.fillStyle = fade
    light.fillRect(0, 0, 48, 48)
    halos.set(color, halo)
  }
  ctx.drawImage(halo, x - width / 2, y - height / 2, width, height)
}

export function plume(ctx: CanvasRenderingContext2D, x: number, y: number, length: number) {
  glow(ctx, '#18bfff', x, y + 3, 18, length * 2)
  ctx.fillStyle = '#50eaff9c'
  ctx.beginPath()
  ctx.moveTo(x - 3, y)
  ctx.lineTo(x + 3, y)
  ctx.lineTo(x, y + length)
  ctx.fill()
  ctx.fillStyle = '#eaffff'
  ctx.fillRect(x - 1, y, 2, Math.ceil(length * .51))
}

export function converge(ctx: CanvasRenderingContext2D, age: number) {
  const closing = Math.max(0, 1 - age)
  const radius = 16 + 97 * Math.min(1, closing * 2)
  ctx.strokeStyle = '#ffdb84'
  ctx.lineWidth = 1.6
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3 + age * 6
    ctx.beginPath()
    ctx.arc(0, 0, radius, a, a + 1.35)
    ctx.stroke()
  }
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 28; i++) {
    const angle = 2.4 * i + age * 1.8
    const r = radius * (.22 + (i * .37 + closing * 2) % 1)
    glow(ctx, '#ff9621', Math.cos(angle) * r, Math.sin(angle) * r, 9)
  }
  glow(ctx, '#ff721c', 0, 0, 160, 38)
}

const puffs = new Map<string, HTMLCanvasElement>()
// Lumpy, top-lit smoke blob, baked once per tint so a cloud is only drawImage calls.
export function smokePuff(variant: number, tint: string) {
  const key = (variant % 4) + tint
  let puff = puffs.get(key)
  if (puff) return puff
  const v = variant % 4
  const [r, g, b] = [1, 3, 5].map(i => parseInt(tint.slice(i, i + 2), 16))
  puff = document.createElement('canvas')
  puff.width = puff.height = 64
  const ctx = puff.getContext('2d')!
  const image = ctx.createImageData(64, 64)
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = x - 32, dy = y - 32
      const angle = Math.atan2(dy, dx)
      const lumps = Math.sin(angle * 5 + v * 1.9) * .07 + Math.sin(angle * 9 - v * 2.7) * .04
      const grain = Math.sin(x * .23 + v * 3.1) * Math.cos(y * .21 - v) * .05 + Math.sin((x - y) * .13 + v) * .03
      const d = Math.hypot(dx, dy) / 30 + lumps + grain
      if (d >= 1) continue
      const light = .68 + .32 * Math.max(-1, Math.min(1, (-dx - dy) / 40)) + grain
      const alpha = Math.min(1, (1 - d) * 2.2) ** 1.3
      image.data.set([r * light, g * light, b * light, alpha * 255], (y * 64 + x) * 4)
    }
  }
  ctx.putImageData(image, 0, 0)
  puffs.set(key, puff)
  return puff
}

function puffAt(ctx: CanvasRenderingContext2D, variant: number, tint: string, x: number, y: number, size: number) {
  ctx.drawImage(smokePuff(variant, tint), x - size / 2, y - size / 2, size, size)
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const hex = (c: number[]) => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
// Blackbody-ish cooling: white → yellow → orange → deep red → soot.
const heatRamp = [[255, 255, 246], [255, 228, 140], [255, 150, 50], [196, 62, 22], [70, 34, 28]]
function heatColor(t: number) {
  const s = Math.max(0, Math.min(.999, t)) * (heatRamp.length - 1)
  return hex(mix(heatRamp[Math.floor(s)], heatRamp[Math.floor(s) + 1], s % 1))
}

export const nukeDuration = 2.8
export const hyperDuration = 3.3

// Seen from above: flash, a fireball that cools as it grows, a pressure ring racing
// across the ground, a dust skirt behind it, and the mushroom cap rolling outward.
export function nuclearBlast(ctx: CanvasRenderingContext2D, age: number, scale: number) {
  const duration = scale > 1 ? hyperDuration : nukeDuration
  const fade = Math.min(1, (duration - age) / (duration * .38))
  if (fade <= 0) return
  ctx.save()
  // Dust skirt kicked up by the blast wave.
  for (let i = 0; i < 44; i++) {
    const a = i * 2.4 + scale
    const reach = scale * (40 + (110 + i % 5 * 22) * (1 - Math.exp(-age * (1.6 + i % 3 * .3))))
    const size = scale * (60 + i % 4 * 18 + age * 30)
    ctx.globalAlpha = fade * Math.min(1, age * 3) * .42
    puffAt(ctx, i, i % 3 ? '#8c7a66' : '#a89782', Math.cos(a) * reach, Math.sin(a) * reach * .92, size)
  }
  for (const delay of scale > 1 ? [0, .24] : [0]) {
    const p = (age - delay) / 1.15
    if (p <= 0 || p >= 1) continue
    const radius = scale * 470 * (1 - (1 - p) ** 2.4)
    ctx.globalAlpha = (1 - p) ** 1.6
    for (const [width, color, inset] of [[26, '#d8e4ea30', 14], [5, '#eef6ffb0', 0], [9, '#2a221c40', -10]] as const) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, Math.max(1, radius + inset), 0, tau)
      ctx.stroke()
    }
  }
  // Incandescent fireball: grows fast, then cools and darkens under the smoke.
  const cool = Math.min(1, age / 2.2)
  const fireR = scale * (34 + 62 * (1 - Math.exp(-age * 6)))
  ctx.globalAlpha = fade * (1 - cool * .4)
  const ball = ctx.createRadialGradient(0, 0, 0, 0, 0, fireR)
  ball.addColorStop(0, heatColor(cool * .7))
  ball.addColorStop(.55, heatColor(.18 + cool * .65))
  ball.addColorStop(1, heatColor(.5 + cool * .5) + '00')
  ctx.fillStyle = ball
  ctx.beginPath()
  ctx.arc(0, 0, fireR, 0, tau)
  ctx.fill()
  // Mushroom cap from above: a toroid of soot that keeps rolling outward.
  const capR = scale * (24 + 62 * (1 - Math.exp(-age * 2.1)))
  const capGrow = Math.min(1, Math.max(0, age - .3) * 1.6)
  for (let ring = 0; ring < 2; ring++) {
    const count = ring ? 9 : 16
    for (let i = 0; i < count; i++) {
      const a = (i / count) * tau + age * (ring ? -.22 : .16) + ring
      const roll = Math.sin(age * 2.3 + i * 1.7) * 6 * scale
      const r = (ring ? capR * .42 : capR) + roll
      const size = scale * (ring ? 74 : 64 + i % 3 * 14) * (.4 + .6 * capGrow) * (1 + age * .16)
      const x = Math.cos(a) * r, y = Math.sin(a) * r
      ctx.globalAlpha = fade * capGrow * .85
      puffAt(ctx, i + ring, ring ? '#5d4e44' : i % 2 ? '#6d5f55' : '#7d7064', x, y, size)
    }
  }
  // Fire still burning inside the cloud, showing through gaps.
  ctx.globalCompositeOperation = 'lighter'
  const ember = Math.max(0, 1 - age / 2.4)
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4 + age * .3
    const r = capR * (.25 + (i % 4) * .2)
    ctx.globalAlpha = ember * fade * (.55 + .45 * Math.sin(age * 9 + i * 2.1) ** 2)
    glow(ctx, i % 3 ? '#ff6a1c' : '#ffb347', Math.cos(a) * r, Math.sin(a) * r, scale * (44 + i % 3 * 18))
  }
  // Hot core light spilling up through the stem.
  ctx.globalAlpha = fade * Math.max(0, 1 - age / 2) * .8
  glow(ctx, '#ffc66a', 0, 0, scale * 120)
  ctx.globalAlpha = Math.exp(-age * 5) * fade
  glow(ctx, '#fffbea', 0, 0, scale * 260)
  ctx.restore()
}

// Full-screen white-out: blinding at release, gone within half a second.
export function nukeFlash(age: number, scale: number) {
  if (age < 0) return 0
  return Math.min(.92, scale * .82) * (age < .04 ? 1 : Math.exp(-(age - .04) * 7))
}

// Gatekeeper's shutters: steel panels across the strait, with a lamp over every lane.
export function tollGate(ctx: CanvasRenderingContext2D, gate: TollGate, time: number, reduced: boolean) {
  const rise = reduced ? 1 : Math.min(1, gate.age / .6)
  const w = laneWidth * horizontal, y = gateRow * vertical, h = 24 * vertical * rise
  for (let lane = 0; lane < gateLanes; lane++) {
    const x = lane * w
    const open = gate.open.includes(lane)
    const pending = gate.next?.includes(lane)
    if (!open) {
      ctx.fillStyle = '#0b1424'
      ctx.fillRect(x + 1, y - h / 2 - 1, w - 2, h + 2)
      ctx.fillStyle = '#4a6078'
      ctx.fillRect(x + 3, y - h / 2, w - 6, h)
      ctx.fillStyle = '#2b3b52'
      for (let i = 1; i < 4; i++) ctx.fillRect(x + 3, y - h / 2 + i * h / 4, w - 6, 1.5)
      ctx.fillStyle = '#8fa9c0'
      ctx.fillRect(x + 3, y - h / 2, w - 6, 1.5)
    }
    const blink = reduced || Math.floor(time * 6) % 2 === 0
    const lamp = pending ? (blink ? '#ffb02e' : '#5a3a10') : open ? '#3dff9a' : '#7a1626'
    glow(ctx, lamp, x + w / 2, y - h / 2 - 6, pending || open ? 26 : 12)
    ctx.fillStyle = lamp
    ctx.fillRect(x + w / 2 - 3, y - h / 2 - 9, 6, 5)
  }
  ctx.fillStyle = '#16202f'
  for (let lane = 0; lane <= gateLanes; lane++) ctx.fillRect(lane * w - 3, y - h / 2 - 4, 6, h + 8)
}

// Citadel columns: sandstone shafts with a capital and base. A doomed column glows before it falls.
export function citadel(ctx: CanvasRenderingContext2D, columns: Barrier[], rubble: { x: number }[], age: number, time: number, reduced: boolean) {
  const rise = reduced ? 1 : Math.min(1, Math.max(0, (age - 1.4) / .7))
  for (const { x } of rubble) {
    const cx = x * horizontal, y = (columnRow + 22) * vertical
    ctx.fillStyle = '#5b4026'
    for (let i = 0; i < 5; i++) ctx.fillRect(cx - 24 + i * 10, y - (i % 3) * 5, 14, 9 + (i % 2) * 4)
    ctx.fillStyle = '#c9a26a'
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - 20 + i * 11, y - 3 - (i % 2) * 6, 9, 4)
  }
  for (const b of columns) {
    if (b.style !== 'column') continue
    const cx = b.x * horizontal, w = b.w * horizontal, h = b.h * vertical * 2 * rise
    const bottom = (b.y + b.h) * vertical, top = bottom - h
    ctx.fillStyle = '#00000044'
    ctx.fillRect(cx - w + 6, bottom - 2, w * 2 + 8, 8)
    ctx.fillStyle = '#7b5a35'
    ctx.fillRect(cx - w + 2, top + 6, w * 2 - 4, h - 12)
    ctx.fillStyle = '#d8b47a'
    ctx.fillRect(cx - w + 4, top + 6, w - 4, h - 12)
    ctx.fillStyle = '#a98350'
    for (let i = 1; i < 4; i++) ctx.fillRect(cx - w + 2 + i * w / 2, top + 8, 1.5, h - 16)
    ctx.fillStyle = '#e9cf9c'
    ctx.fillRect(cx - w - 3, top, w * 2 + 6, 7)
    ctx.fillRect(cx - w - 1, bottom - 6, w * 2 + 2, 6)
    ctx.fillStyle = '#8a6438'
    ctx.fillRect(cx - w - 3, top + 6, w * 2 + 6, 2)
    if (b.doomed !== undefined) {
      const pulse = reduced ? .8 : .55 + .45 * Math.sin(time * 22)
      ctx.globalAlpha = pulse
      glow(ctx, '#ff6a1c', cx, (top + bottom) / 2, w * 4, h * 1.4)
      ctx.globalAlpha = 1
    }
  }
}

// A mortar shell climbs and falls along its arc; the ring on the ground marks where it will burst.
export function mortarShell(ctx: CanvasRenderingContext2D, shot: Shot & { fuse?: number; flight?: number; land?: { x: number; y: number } }, time: number, reduced: boolean) {
  if (shot.fuse === undefined || !shot.flight || !shot.land) return
  const k = 1 - shot.fuse / shot.flight
  const lx = shot.land.x * horizontal, ly = shot.land.y * vertical
  const rx = mortarRadius * horizontal, ry = mortarRadius * vertical
  ctx.beginPath()
  ctx.ellipse(lx, ly, rx, ry, 0, 0, tau)
  ctx.strokeStyle = '#351008cf'
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.strokeStyle = k > .7 && (reduced || Math.floor(time * 16) % 2) ? '#ffffff' : '#ffac44'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#ff6a1c22'
  ctx.beginPath()
  ctx.ellipse(lx, ly, rx * k, ry * k, 0, 0, tau)
  ctx.fill()
  const x = shot.x * horizontal, y = shot.y * vertical - Math.sin(Math.PI * k) * 70
  ctx.fillStyle = '#0000004d'
  ctx.beginPath()
  ctx.ellipse(shot.x * horizontal, shot.y * vertical, 6, 3, 0, 0, tau)
  ctx.fill()
  glow(ctx, '#ff5a1c', x, y, 22)
  ctx.fillStyle = '#2a1608'
  ctx.beginPath()
  ctx.arc(x, y, 5, 0, tau)
  ctx.fill()
  ctx.fillStyle = '#ffb35a'
  ctx.fillRect(x - 1.5, y - 3, 3, 3)
}

// Kestrel's contrail: grey smoke while the fuse burns down, then a burning amber line along the same span.
export function contrail(ctx: CanvasRenderingContext2D, rail: Combat['rails'][number], time: number, reduced: boolean) {
  const { x, y, ux, uy, length } = railPath(rail)
  const ex = x + ux * length, ey = y + uy * length
  ctx.save()
  ctx.lineCap = 'round'
  if (rail.countdown > 0) {
    const hot = Math.max(0, 1 - rail.countdown / railCharge)
    ctx.strokeStyle = hot ? '#ffb347' : '#e6eef2'
    ctx.globalAlpha = .28 + .4 * hot + (reduced ? 0 : .06 * Math.sin(time * 30 + x))
    ctx.lineWidth = 7 + 4 * hot
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(ex, ey)
    ctx.stroke()
  } else {
    const fade = 1 + rail.countdown / railDuration
    ctx.globalAlpha = fade
    ctx.strokeStyle = '#ff7a1a88'
    ctx.lineWidth = (rail.halfWidth ?? railHalfWidth) * 2.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(ex, ey)
    ctx.stroke()
    ctx.strokeStyle = '#ffe2a0'
    ctx.lineWidth = 5
    ctx.stroke()
  }
  ctx.restore()
}

// The marked run: a dashed amber path Kestrel is about to fly.
export function runMark(ctx: CanvasRenderingContext2D, run: Run, age: number, time: number, reduced: boolean) {
  const lead = Math.min(1, Math.max(0, 1 - (run.at - age) / runAim))
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i <= 96; i++) {
    const p = runPoint(run, i / 96)
    if (i) ctx.lineTo(p.x * horizontal, p.y * vertical)
    else ctx.moveTo(p.x * horizontal, p.y * vertical)
  }
  // The tinted corridor is the hull's contact diameter. The centerline becomes the narrower burning trail.
  ctx.strokeStyle = '#ff551c'
  ctx.globalAlpha = .1 + .09 * lead
  ctx.lineWidth = 2 * runContact
  ctx.stroke()
  ctx.globalAlpha = .85 + .15 * lead
  ctx.strokeStyle = '#34130d'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.setLineDash([10, 8])
  ctx.lineDashOffset = reduced ? 0 : -time * 60
  ctx.strokeStyle = '#ffdf74'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.setLineDash([])
  for (const u of [.16, .36, .58, .8]) {
    const a = runPoint(run, u), b = runPoint(run, u + .01)
    ctx.save()
    ctx.translate(a.x * horizontal, a.y * vertical)
    ctx.rotate(Math.atan2((b.y - a.y) * vertical, (b.x - a.x) * horizontal))
    ctx.strokeStyle = '#34130d'
    ctx.lineWidth = 7
    chevron(ctx, 5, 0, 1, 0, 8)
    ctx.strokeStyle = '#fff6cf'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

function chevron(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, size: number) {
  ctx.beginPath()
  ctx.moveTo(x - dx * size - dy * size, y - dy * size - dx * size)
  ctx.lineTo(x, y)
  ctx.lineTo(x - dx * size + dy * size, y - dy * size + dx * size)
  ctx.stroke()
}

// Riptide's water: chevrons run with the current, and amber ones show where it is about to turn.
export function ripCurrent(ctx: CanvasRenderingContext2D, tide: Tide, drift: Combat['drift'], time: number, reduced: boolean) {
  const top = waterline * vertical, split = bandSplit * vertical, floor = 640 * vertical, width = 480 * horizontal
  const rise = Math.min(1, tide.age / .8)
  const clock = reduced ? 0 : time
  ctx.save()
  ctx.globalAlpha = rise
  ctx.fillStyle = '#0fb6e01f'
  ctx.fillRect(0, top, width, floor - top)
  const foam = (y: number) => {
    ctx.strokeStyle = '#d8fbffa0'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let x = 0; x <= width; x += 12) {
      const wave = y + Math.sin(x * .045 + clock * 2.4) * 2.5
      if (x) ctx.lineTo(x, wave)
      else ctx.moveTo(x, wave)
    }
    ctx.stroke()
  }
  foam(top)
  if (tide.dirs.length > 1) foam(split)
  const left = (240 - channelWidth) * horizontal, right = (240 + channelWidth) * horizontal
  if (tide.rip) {
    ctx.fillStyle = '#5ff0ff2e'
    ctx.fillRect(left, top, right - left, floor - top)
  }
  ctx.lineCap = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#a9f4ff'
  const gap = 88
  for (let row = 0; row < 6; row++) {
    const y = top + 26 + row * 47
    for (let i = -1; i < width / gap + 1; i++) {
      const home = (i + (row % 2) / 2) * gap
      const flow = drift(home / horizontal, y / vertical).x
      if (tide.rip && home > left && home < right) continue
      const dir = Math.sign(flow)
      const x = home + dir * ((clock * currentSpeed * horizontal) % gap)
      if (!dir || (tide.rip && x > left && x < right)) continue
      ctx.globalAlpha = .42 * rise * Math.min(1, Math.abs(flow) / currentSpeed)
      chevron(ctx, x, y, dir, 0, 8)
    }
  }
  if (tide.rip) {
    ctx.globalAlpha = .6
    for (let y = floor - (clock * 88) % 44; y > top; y -= 44) {
      for (const x of [left + 32, right - 32]) chevron(ctx, x, y, 0, -1, 8)
    }
  }
  if (tide.next && (reduced || Math.floor(time * 7) % 2 === 0)) {
    ctx.globalAlpha = .95
    ctx.strokeStyle = '#ffb02e'
    ctx.lineWidth = 5
    const { next } = tide
    const bands = next.length > 1 ? [(top + split) / 2, (split + floor) / 2] : [(top + floor) / 2]
    for (const [i, y] of bands.entries()) {
      for (const x of [70, width - 70]) {
        const dir = next.length ? next[i] : x < width / 2 ? 1 : -1
        for (const step of [-14, 0, 14]) chevron(ctx, x + step, y, dir, 0, 12)
      }
    }
  }
  ctx.restore()
}

// Nightfall's uplinks: cyan data lines to cut, red while they are live, a stub at the mast once severed.
export function uplinks(ctx: CanvasRenderingContext2D, net: Uplink, armed: (link: Link) => boolean, age: number, time: number, reduced: boolean) {
  const rise = Math.min(1, (age - net.raised) / linkRise)
  ctx.save()
  ctx.lineCap = 'round'
  for (const link of net.links) {
    const ax = link.anchor.x * horizontal, ay = link.anchor.y * vertical
    const hx = link.head.x * horizontal, hy = link.head.y * vertical
    const live = armed(link)
    const color = link.cut ? '#3c5168' : live ? '#ff244c' : '#35e6ff'
    ctx.fillStyle = '#0b1424'
    ctx.fillRect(ax - 8, ay - 6, 16, 14)
    ctx.fillStyle = color
    ctx.fillRect(ax - 3, ay - 10, 6, 8)
    if (link.cut) continue
    glow(ctx, color, ax, ay - 6, 30)
    const tx = ax + (hx - ax) * rise, ty = ay + (hy - ay) * rise
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(tx, ty)
    ctx.strokeStyle = color
    ctx.globalAlpha = .28
    ctx.lineWidth = 9
    ctx.stroke()
    // Still rising: drawn faint and dashed, because flying through it does nothing yet.
    if (rise < 1) ctx.setLineDash([5, 8])
    ctx.globalAlpha = rise < 1 ? .5 : .95
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1
    if (rise < 1 || live) continue
    ctx.fillStyle = '#eaffff'
    for (let i = 0; i < 4; i++) {
      const k = (i / 4 + (reduced ? 0 : time * .45)) % 1
      ctx.fillRect(ax + (hx - ax) * k - 2, ay + (hy - ay) * k - 2, 4, 4)
    }
  }
  ctx.restore()
}

// The shell around an armored boss, so a deflected burst never looks like a bug.
export function bossShield(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, time: number, reduced: boolean) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color + '1c'
  ctx.globalAlpha = reduced ? .75 : .65 + .15 * Math.sin(time * 6)
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.ellipse(x, y, 138, 60, 0, 0, tau)
  ctx.fill()
  ctx.stroke()
  ctx.globalAlpha *= .5
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(x, y, 130, 54, 0, 0, tau)
  ctx.stroke()
  ctx.restore()
}

// Echo's open core: the only time he can be hurt, so it outshines everything else on him.
export function openCore(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, reduced: boolean) {
  const beat = reduced ? .5 : (time * 1.6) % 1
  ctx.save()
  glow(ctx, '#ff3df0', x, y, 120)
  glow(ctx, '#fff0ff', x, y, 40)
  ctx.strokeStyle = '#ff9df6'
  ctx.lineWidth = 2.5
  ctx.globalAlpha = 1 - beat * .8
  ctx.beginPath()
  ctx.arc(x, y, 14 + beat * 34, 0, tau)
  ctx.stroke()
  ctx.restore()
}

// The tape bar fills while Echo records and drains as he rewinds; magenta washes the screen while time runs backwards.
export function rewindOverlay(ctx: CanvasRenderingContext2D, tape: Tape, shots: Shot[], time: number, reduced: boolean) {
  const width = 480 * horizontal, height = 640 * vertical
  const pending = !tape.rewinding && tape.t > tapeLength - rewindWarning
  ctx.save()
  if (tape.rewinding) {
    ctx.fillStyle = '#ff2fe010'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#ff7df412'
    const roll = reduced ? 0 : 8 - (time * 40) % 8
    for (let y = roll; y < height; y += 8) ctx.fillRect(0, y, width, 2)
  }
  ctx.fillStyle = '#041124df'
  ctx.fillRect(width / 2 - 112, 27, 224, 7)
  ctx.fillStyle = tape.rewinding || pending ? '#ff5cf1' : '#42ffb4'
  ctx.fillRect(width / 2 - 110, 29, 220 * Math.max(0, Math.min(1, tape.t / tapeLength)), 3)
  if (tape.rewinding || (pending && (reduced || Math.floor(time * 8) % 2 === 0))) {
    ctx.strokeStyle = '#ff5cf1'
    ctx.lineWidth = pending ? 6 : 3
    ctx.strokeRect(2, 2, width - 4, height - 4)
    // Two left-pointing arrows: the rewind sign, on both sides so it stays in view.
    for (const x of [34, width - 58]) {
      for (const step of [0, 14]) {
        ctx.beginPath()
        ctx.moveTo(x + step, 58)
        ctx.lineTo(x + step + 13, 49)
        ctx.lineTo(x + step + 13, 67)
        ctx.fill()
      }
    }
  }
  if (tape.rewinding) {
    // Rounds that left the screen are on their way back; mark the edge just before they cross it.
    for (const shot of shots) {
      if (shot.kind !== 'orb' || shot.tape === undefined) continue
      const { x, y, vx, vy } = shot
      const wait = Math.max(x < 0 ? -x / vx : x > 480 ? (480 - x) / vx : 0, y > 640 ? (640 - y) / vy : 0)
      if (wait <= 0 || wait > .9) continue
      const ex = Math.max(0, Math.min(480, x + vx * wait)) * horizontal, ey = Math.min(640, y + vy * wait) * vertical
      const size = 5 + 6 * (1 - wait / .9)
      ctx.save()
      ctx.translate(ex, ey)
      ctx.rotate(Math.atan2(vy * vertical, vx * horizontal))
      glow(ctx, '#ff3df0', 0, 0, size * 4)
      ctx.fillStyle = '#ffd6fb'
      ctx.beginPath()
      ctx.moveTo(size * 1.6, 0)
      ctx.lineTo(0, -size)
      ctx.lineTo(0, size)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}
