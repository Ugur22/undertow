import {
  horizonCore, horizonScale, type Well, eclipseDuration, eclipseRadius, horizonDuration, horizontal,
  railCharge, railDuration, railHalfWidth, railPath, vertical, type Combat, type RailTint,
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

export function shockwave(ctx: CanvasRenderingContext2D, progress: number) {
  const radius = 520 * (1 - (1 - progress) ** 3)
  ctx.save()
  ctx.globalAlpha = (1 - progress) ** 2
  glow(ctx, '#fff0b4', 0, 0, 360 + radius)
  for (const [scale, width, tint] of [[1, 2, '#fff6db'], [.98, 14, '#ffc05480'], [.91, 4, '#ff782950']] as const) {
    ctx.strokeStyle = tint
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(0, 0, radius * scale, 0, Math.PI * 2)
    ctx.stroke()
  }
  // Stagger the outer lobes so the fire front rolls out from a hot core.
  for (let i = 0; i < 13; i++) {
    const age = (progress - (i % 4) * .046) * 1.18
    if (age < 0 || age >= 1) continue
    const angle = i * 2.4
    const distance = Math.sqrt(age) * (i === 0 ? 0 : 53 + i * 4)
    const size = i === 0 ? 180 : 83 + i % 3 * 18
    const x = Math.cos(angle) * distance
    const y = Math.sin(angle) * distance * .8 - age * 32
    ctx.globalAlpha = Math.min(1, (1 - age) * 2)
    ctx.drawImage(fireball(age), x - size / 2, y - size / 2, size, size)
  }
  ctx.globalAlpha = Math.max(0, 1 - progress * 2)
  glow(ctx, '#ffffed', 0, 0, 160)
  glow(ctx, '#fff2bf', 0, 0, 560, 28)
  ctx.restore()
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

export const hyperDuration = 1.85

export function hyperBlast(ctx: CanvasRenderingContext2D, age: number) {
  ctx.save()
  const t = age / hyperDuration
  const lift = 1 - (1 - t) ** 2
  const tail = Math.min(1, (1 - t) * 2.4)
  const tau = 2 * Math.PI
  // The second pressure front overtakes the fire, leaving the center readable.
  for (const delay of [0, .2]) {
    const p = (age - delay) / .95
    if (p < 0 || p >= 1) continue
    const radius = 540 * (1 - (1 - p) ** 2)
    ctx.globalAlpha = (1 - p) ** 2
    for (const [width, color] of [[35, '#ff632230'], [12, '#ffc24c99'], [3, '#fffbd6']] as const) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.ellipse(0, 0, radius, radius * (delay ? .72 : 1), 0, 0, tau)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = tail
  glow(ctx, '#fb4810', 0, -72 * lift, 570, 410)
  // Curl the hot crown up and out, with a narrower column trailing underneath.
  for (let i = 0; i < 46; i++) {
    const p = (age - (i % 7) * .046) / (1.05 + (i % 5) * .12)
    if (p < 0 || p >= 1) continue
    const angle = i * 2.4
    const crown = i < 34
    const spread = Math.sqrt(p) * (crown ? 105 + i % 4 * 19 : 38)
    const x = Math.cos(angle) * spread
    const y = Math.sin(angle) * spread * .39 - lift * (crown ? 89 : (i % 6) * 13)
    const size = (crown ? 140 : 72) + i % 5 * 14
    ctx.globalAlpha = Math.min(1, (1 - p) * 2.8) * tail
    ctx.drawImage(fireball(p * .9), x - size / 2, y - size / 2, size, size)
  }
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = tail * (1 - t)
  glow(ctx, '#ff741b', 0, -72 * lift, 405, 184)
  glow(ctx, '#ffb434', 0, -36 * lift, 120, 214)
  ctx.strokeStyle = '#ffcb72'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(0, 0, 177 * lift, 36 * lift, 0, 0, tau)
  ctx.stroke()
  glow(ctx, '#ffad3d', 0, 0, 460, 52)
  const flash = Math.exp(-age * 6) + Math.exp(-Math.abs(age - .22) * 10)
  ctx.globalAlpha = Math.min(1, flash)
  glow(ctx, '#fff5cd', 0, 0, 960, 27)
  glow(ctx, '#fff8d0', 0, 0, 290)
  for (let i = 0; i < 82; i++) {
    const p = (age - (i % 5) * .055) / (.75 + (i % 7) * .13)
    if (p < 0 || p >= 1) continue
    const a = i * 2.4
    const distance = (1 - (1 - p) ** 3) * (125 + i % 11 * 24)
    const dx = Math.cos(a), dy = Math.sin(a)
    const x = dx * distance, y = dy * distance * .78 + p * p * 96
    const streak = 25 * (1 - p) ** 3
    ctx.globalAlpha = (1 - p) * tail
    ctx.strokeStyle = '#ffd276'
    ctx.lineWidth = 1 + i % 3 * .55
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - dx * streak, y - dy * streak - p * 5)
    ctx.stroke()
    glow(ctx, '#ff8129', x, y, 13)
  }
  ctx.restore()
}
