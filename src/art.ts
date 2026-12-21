import type { Stage } from './campaign'
import type { Loadout } from './combat'
import type { JetPose } from './jetMotion'
export type Sprite =
  | 'jet' | 'scout' | 'wing' | 'heavy' | 'heli' | 'interceptor' | 'skimmer' | 'hunter' | 'lancer' | 'turret' | 'tug' | 'boss'
  | 'slug' | 'spread' | 'salvo' | 'swarm' | 'orb' | 'drone' | 'droneBolt'
  | 'bullet' | 'sabot' | 'energy' | 'dumbfire' | 'seeker' | 'plasma' | 'pulse'
  | 'repair' | 'bomb' | 'warhead' | 'life'

const ink = 0x081322, shadow = 0x142137, navy = 0x22334b, steel = 0x405570
const slate = 0x66839c, blue = 0x97b5c9, silver = 0xc3dce4, pearl = 0xe9f7f4, white = 0xffffff
const maroon = 0x551d32, rust = 0x962733, red = 0xdd3933, fire = 0xff673a, orange = 0xff963a, gold = 0xffd065, lemon = 0xfff6af
const deep = 0x114078, azure = 0x167ed0, cyan = 0x21dcff, ice = 0xb5ffff
const cache = new Map<string, HTMLCanvasElement>()
export const spriteScale = 3

// Bake a bevel into the metal once. Painted panel boundaries act as height changes.
function lightAirframe(pixels: Uint32Array, width: number) {
  const relief = Float32Array.from(pixels, c => {
    if (!c || c === ink) return 0
    if (c === red || c === rust || c === fire) return .68
    return .18 + ((c >> 16) + (c >> 8 & 255) + (c & 255)) / 930
  })
  const height = (i: number) => relief[i] || 0
  pixels.forEach((c, i) => {
    if (!c || c === ink || c === lemon || c === gold || c === cyan || c === ice) return
    const x = i % width
    const y = Math.floor(i / width)
    const dx = height(i + 1) - height(i - 1) + .42 * (height(i + 2) - height(i - 2))
    const dy = height(i + width) - height(i - width)
    const slope = dx * .7 + dy * .48
    const facing = 1 - x / width
    const specular = Math.max(0, 1 - 2.8 * Math.abs(slope - .57))
    const gloss = Math.max(0, Math.cos(x * .51 + y * .16)) ** 6
    const light = .74 + facing * .26 + slope * .36
    const shine = 82 * specular + 24 * gloss
    const metal = c === steel || c === slate || c === navy ? 1.21 : 1
    const channel = (base: number, tint: number) =>
      Math.round(Math.min(255, base * light * metal + shine * tint))
    pixels[i] = channel(c >> 16, 1) << 16 | channel(c >> 8 & 255, .94) << 8 | channel(c & 255, .85)
  })
}

// Integer scanlines keep even the shallowest wing edges crisp when enlarged.
function paint(id: string, width: number, height: number, draw: (p: Pen) => void, mirror = true, outline = true) {
  const saved = cache.get(id)
  if (saved) return saved
  const w = width * spriteScale, h = height * spriteScale
  const pixels = new Uint32Array(w * h)
  const dot = (color: number, x: number, y: number) => {
    if (x >= 0 && x < w && y >= 0 && y < h) pixels[x + y * w] = color
  }
  function box(color: number, x: number, y: number, width: number, height: number) {
    for (let j = y; j < y + height; j++)
      for (let i = x; i < x + width; i++) dot(color, i, j)
  }
  function line(color: number, x: number, y: number, u: number, v: number) {
    const n = Math.max(Math.abs(x - u), Math.abs(y - v), 1)
    for (let i = 0; i <= n; i++) dot(color, x + Math.round((u - x) * i / n), y + Math.round((v - y) * i / n))
  }
  function poly(color: number, ...points: number[]) {
    const xs: number[][] = Array.from({ length: h }, () => [])
    for (let i = 0; i < points.length; i += 2) {
      const j = (i + 2) % points.length
      const x = points[i], y = points[i + 1], u = points[j], v = points[j + 1]
      line(color, x, y, u, v)
      for (let row = Math.min(y, v); row < Math.max(y, v); row++)
        xs[row]?.push(x + (u - x) * (row - y) / (v - y))
    }
    xs.forEach((edges, row) => {
      edges.sort((a, b) => a - b)
      for (let i = 0; i < edges.length; i += 2)
        for (let x = Math.ceil(edges[i]); x < edges[i + 1]; x++) dot(color, x, row)
    })
  }
  const center = (coordinate: number) => coordinate * spriteScale + 1
  draw({
    box: (c, x, y, w, h) => box(c, x * spriteScale, y * spriteScale, w * spriteScale, h * spriteScale),
    line: (c, x, y, u, v) => {
      for (let i = 0; i < spriteScale; i++)
        for (let j = 0; j < spriteScale; j++)
          line(c, x * spriteScale + i, y * spriteScale + j, u * spriteScale + i, v * spriteScale + j)
    },
    poly: (c, ...points) => poly(c, ...points.map(center)),
  })
  if (mirror) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w / 2; x++) pixels[y * w + w - 1 - x] = pixels[y * w + x]
  }
  if (mirror && width >= 32) lightAirframe(pixels, w)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  pixels.forEach((value, i) => {
    const neighbor = pixels[i - w] || pixels[i + w] || (i % w && pixels[i - 1]) || (i % w !== w - 1 && pixels[i + 1])
      || pixels[i - w * 2] || pixels[i + w * 2] || (i % w >= 2 && pixels[i - 2]) || (i % w < w - 2 && pixels[i + 2])
    const c = value || (outline && neighbor ? ink : 0)
    if (!c) return
    image.data.set([c >> 16, c >> 8 & 255, c & 255, 255], i * 4)
  })
  ctx.putImageData(image, 0, 0)
  cache.set(id, canvas)
  return canvas
}

interface Pen {
  box(color: number, x: number, y: number, width: number, height: number): void
  line(color: number, x: number, y: number, u: number, v: number): void
  poly(color: number, ...points: number[]): void
}

function illustration(id: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const saved = cache.get(id)
  if (saved) return saved
  const image = document.createElement('canvas')
  image.width = w * spriteScale
  image.height = h * spriteScale
  const ctx = image.getContext('2d')!
  ctx.scale(spriteScale, spriteScale)
  ctx.lineJoin = 'round'
  draw(ctx)
  cache.set(id, image)
  return image
}

function palette(ctx: CanvasRenderingContext2D) {
  function gradient(x: number, y: number, u: number, v: number, ...colors: string[]) {
    const paint = ctx.createLinearGradient(x, y, u, v)
    colors.forEach((c, i) => paint.addColorStop(i / (colors.length - 1), c))
    return paint
  }
  function path(d: string, fill: string | CanvasGradient, stroke?: string, width = .5) {
    const shape = new Path2D(d)
    ctx.fillStyle = fill
    ctx.fill(shape)
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke(shape)
    }
  }
  return { gradient, path }
}

function jetWingHalf(ctx: CanvasRenderingContext2D, side: 1 | -1, withFin = true, withRightShade = true) {
  const { gradient, path } = palette(ctx)
  const black = '#090e1b', brass = '#b97126', gold = '#ffcb68'
  const crimson = gradient(7, 25, 16, 40, '#fc5556', '#a6162b', '#4b0619', '#ec2e30')
  const armor = gradient(12, 0, 22, 0, '#131626', '#71798a', '#252b42', '#121220', '#41485a')
  const trim = gradient(0, 34, 20, 17, '#ff910e', '#fffab2', '#ac6828', '#ffe290')
  ctx.save()
  if (side < 0) { ctx.translate(52, 0); ctx.scale(-1, 1) }
  path('M23 32L9 45 6 53 19 48 23 43Z', black, black, 1)
  path('M21 35L10 45 7 51 18 45Z', crimson, brass)
  path('M21 14L1 34 1 46 8 41 18 41 23 36Z', armor, black, 1.4)
  path('M21 15L2 34 2 43 7 38 16 32Z', crimson, '#efb044', .55)
  path('M21 15L2 33.5 2 35.5 19 19Z', trim)
  path('M3 42L7 36 16 30 14 33 8 37Z', trim)
  path('M3 38L11 29 5 34Z', '#ff796d')
  path('M1 43V30L2 28 3 31V41Z', armor, black)
  path('M1.3 36V30L2 28 2.4 35Z', '#fff0bd')
  path('M9.6 26V17H11.4V26Z', '#d2e7fb', black, .65)
  path('M8 28L10.5 22 13 27 12 35 9 37Z', armor, black)
  path('M9 29H12V31H9Z', gold)
  path('M14 30L18 13 23 19 23 45 21 51H15L13 43Z', armor, black, 1)
  path('M14 28L18 14 21 20 18 18Z', trim)
  path('M15 27L18 20 21 23 16 29Z', black, brass)
  path('M15 43L16 32 19 28 21 42Z', gradient(15, 0, 21, 0, '#1b1b31', '#53586a', '#0a0a13'))
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#080c17'
    ctx.fillRect(15, 35 + i * 1.6, 5, .85)
  }
  path('M14 43H22L21 51H15Z', armor, black)
  path('M14.4 44H21.5V45H14.4Z', brass)
  path('M15 48H21V51H15Z', '#00bbf1', '#101426')
  path('M15.5 49.5H20.5V51H15.5Z', '#d9ffff')
  if (withFin) path('M13 44L14 32 16 28 16 41 13 48Z', crimson, gold, .45)
  if (side < 0 && withRightShade) path('M22 16L1 34 1 45 8 40 14 41 19 49Z', '#17082229')
  ctx.restore()
}

function jetBodyLayer(ctx: CanvasRenderingContext2D) {
  const { gradient, path } = palette(ctx)
  const black = '#090e1b', gold = '#ffcb68'
  const trim = gradient(0, 34, 20, 17, '#ff910e', '#fffab2', '#ac6828', '#ffe290')
  const body = gradient(19, 0, 33, 0, '#0f1122', '#707589', '#272942', '#4b4d60', '#11152a', '#080a11')
  path('M26 1Q30 9 31 19L33 38 29 47 26 52 23 47 19 38 21 19Q22 9 26 1Z', body, black, 1)
  path('M26 1L23 14 26 10 29 14Z', trim)
  path('M20.5 29L26 32 31.5 29 31.5 37 26 45 20.5 37Z', '#890e23', gold, .65)
  path('M22 34C22 42 30 42 30 34C29 39 23 39 22 34Z', gold)
  path('M26 31L26.7 33.1 29 33.1 27.1 34.4 27.8 36.6 26 35.3 24.2 36.6 24.9 34.4 23 33.1 25.3 33.1Z', '#fff6a4')
  path('M26 44L27 47 26 51 25 47Z', gold)
}

function jetCanopyLayer(ctx: CanvasRenderingContext2D) {
  const { gradient, path } = palette(ctx)
  const black = '#090e1b', gold = '#ffcb68'
  path('M26 10Q19 17 22 29L26 32 30 29Q33 17 26 10Z', black, gold, .7)
  const glass = gradient(22, 16, 30, 25, '#14334b', '#38dcf4', '#015672', '#092941', '#021321')
  path('M26 12Q21 17 22.8 27L26 29 29.2 27Q31 17 26 12Z', glass, '#0a485c')
  path('M26 13Q23 19 23.5 24L24.6 18 27 17Z', '#dcffff')
}

function jet(ctx: CanvasRenderingContext2D) {
  jetWingHalf(ctx, 1, true, true)
  jetWingHalf(ctx, -1, true, true)
  jetBodyLayer(ctx)
  jetCanopyLayer(ctx)
}

function tintedLayer(key: string, source: HTMLCanvasElement, color: string) {
  const id = key + ':' + color
  const saved = cache.get(id)
  if (saved) return saved
  const image = document.createElement('canvas')
  image.width = source.width
  image.height = source.height
  const ctx = image.getContext('2d')!
  ctx.drawImage(source, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, image.width, image.height)
  cache.set(id, image)
  return image
}

function jetLayers() {
  const left = illustration('jet-wing-left', 52, 56, ctx => jetWingHalf(ctx, 1, false, false))
  const right = illustration('jet-wing-right', 52, 56, ctx => jetWingHalf(ctx, -1, false, false))
  const body = illustration('jet-body', 52, 56, jetBodyLayer)
  const canopy = illustration('jet-canopy', 52, 56, jetCanopyLayer)
  return { left, right, body, canopy }
}

function drawVerticalFin(ctx: CanvasRenderingContext2D, pose: JetPose, wingSide: -1 | 1, shadowColor?: string) {
  const wingScale = wingSide < 0 ? pose.leftWingScale : pose.rightWingScale
  const rx0 = wingSide * 10.2 * wingScale
  const ry0 = 0.5 + wingSide * 10.2 * pose.wingSkewY
  const rx1 = wingSide * 12.2 * wingScale
  const ry1 = 19.5 + wingSide * 12.2 * pose.wingSkewY
  const tx0 = rx0 + pose.finTipDx * 0.72 + wingSide * 1.15
  const ty0 = ry0 + 3.8 + pose.finTipDy * 0.72
  const tx1 = rx1 + pose.finTipDx + wingSide * 0.8
  const ty1 = ry1 - 1.2 + pose.finTipDy

  ctx.beginPath()
  ctx.moveTo(rx0, ry0)
  ctx.lineTo(tx0, ty0)
  ctx.lineTo(tx1, ty1)
  ctx.lineTo(rx1, ry1)
  ctx.closePath()
  if (shadowColor) {
    ctx.fillStyle = shadowColor
    ctx.fill()
    return
  }
  const lit = wingSide * pose.roll <= 0
  ctx.fillStyle = lit ? '#e0353f' : '#891327'
  ctx.fill()
  ctx.strokeStyle = '#090e1b'
  ctx.lineWidth = 0.75
  ctx.stroke()
  // Bright gold leading edge along the swept fin spine.
  ctx.beginPath()
  ctx.moveTo(rx0, ry0)
  ctx.lineTo(tx0, ty0)
  ctx.lineTo(tx1, ty1)
  ctx.strokeStyle = lit ? '#ffdf85' : '#cf8a38'
  ctx.lineWidth = 0.65
  ctx.stroke()
}

export interface JetRenderHooks {
  onWingUnder?: (wingSide: -1 | 1) => void
  onWingOver?: (wingSide: -1 | 1) => void
  onBodyOver?: () => void
}

export function drawJetAirframe(ctx: CanvasRenderingContext2D, pose: JetPose, hooks?: JetRenderHooks) {
  const { left, right, body, canopy } = jetLayers()
  const order: (-1 | 1)[] = pose.roll >= 0 ? [1, -1] : [-1, 1]
  const baseAlpha = ctx.globalAlpha

  for (const wingSide of order) {
    const wingScale = wingSide < 0 ? pose.leftWingScale : pose.rightWingScale
    const wingSprite = wingSide < 0 ? left : right
    const wingKey = wingSide < 0 ? 'jet-wing-left' : 'jet-wing-right'
    ctx.save()
    ctx.transform(wingScale, pose.wingSkewY, 0, 1, 0, 0)
    hooks?.onWingUnder?.(wingSide)
    ctx.drawImage(wingSprite, -26, -28, 52, 56)

    // Dynamic roll & baseline directional lighting on each wing half.
    const light = -wingSide * pose.roll + (wingSide < 0 ? 0.06 : -0.14)
    if (light > 0.04) {
      ctx.globalAlpha = baseAlpha * Math.min(0.26, light * 0.22)
      ctx.drawImage(tintedLayer(wingKey, wingSprite, '#fff2cf'), -26, -28, 52, 56)
      ctx.globalAlpha = baseAlpha
    } else if (light < -0.04) {
      ctx.globalAlpha = baseAlpha * Math.min(0.46, -light * 0.34)
      ctx.drawImage(tintedLayer(wingKey, wingSprite, '#070a22'), -26, -28, 52, 56)
      ctx.globalAlpha = baseAlpha
    }
    hooks?.onWingOver?.(wingSide)
    ctx.restore()
  }

  // Raised center fuselage with subtle pitch shading.
  ctx.save()
  ctx.translate(pose.bodyDx, pose.bodyDy)
  ctx.drawImage(body, -26, -28, 52, 56)
  if (Math.abs(pose.pitch) > 0.05) {
    const shade = ctx.createLinearGradient(0, -27, 0, 24)
    if (pose.pitch > 0) {
      // Nose pitched up toward camera: nose brightens, tail drops into shade.
      const k = Math.min(1, pose.pitch)
      shade.addColorStop(0, `rgba(255,244,214,${(0.24 * k).toFixed(3)})`)
      shade.addColorStop(0.48, 'rgba(255,244,214,0)')
      shade.addColorStop(1, `rgba(7,10,30,${(0.32 * k).toFixed(3)})`)
    } else {
      // Surging forward: nose dips slightly, rear catches cyan afterburner glow.
      const k = Math.min(1, -pose.pitch)
      shade.addColorStop(0, `rgba(7,12,32,${(0.18 * k).toFixed(3)})`)
      shade.addColorStop(0.55, 'rgba(80,230,255,0)')
      shade.addColorStop(1, `rgba(80,235,255,${(0.22 * k).toFixed(3)})`)
    }
    ctx.fillStyle = shade
    ctx.beginPath()
    ctx.moveTo(0, -27)
    ctx.quadraticCurveTo(4, -19, 5, -9)
    ctx.lineTo(7, 10)
    ctx.lineTo(3, 19)
    ctx.lineTo(0, 24)
    ctx.lineTo(-3, 19)
    ctx.lineTo(-7, 10)
    ctx.lineTo(-5, -9)
    ctx.quadraticCurveTo(-4, -19, 0, -27)
    ctx.closePath()
    ctx.fill()
  }
  hooks?.onBodyOver?.()
  ctx.restore()

  // Raised bubble cockpit canopy with 3D parallax and shifting specular glint.
  ctx.save()
  ctx.translate(pose.canopyDx, pose.canopyDy)
  ctx.drawImage(canopy, -26, -28, 52, 56)
  if (Math.abs(pose.roll) > 0.04 || Math.abs(pose.pitch) > 0.04) {
    ctx.fillStyle = 'rgba(225, 255, 255, 0.38)'
    ctx.beginPath()
    ctx.ellipse(-0.9 - pose.roll * 1.4, -11.2 - pose.pitch * 1.8, 1.35, 3.6, -pose.roll * 0.25, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Tall twin vertical tail fins leaning in 3D with roll and pitch.
  for (const wingSide of order) {
    drawVerticalFin(ctx, pose, wingSide)
  }
}

export function drawJetShadow(ctx: CanvasRenderingContext2D, pose: JetPose, x: number, y: number) {
  const { left, right, body } = jetLayers()
  const shadow = '#010c22'
  const leftMask = tintedLayer('jet-wing-left', left, shadow)
  const rightMask = tintedLayer('jet-wing-right', right, shadow)
  const bodyMask = tintedLayer('jet-body', body, shadow)
  const order: (-1 | 1)[] = pose.roll >= 0 ? [1, -1] : [-1, 1]

  ctx.save()
  ctx.globalAlpha = pose.shadowAlpha
  ctx.translate(x + pose.shadowDx, y + pose.shadowDy)
  ctx.rotate(pose.yaw)
  ctx.scale(pose.scaleX * 0.92, pose.scaleY * 0.92)
  for (const wingSide of order) {
    const wingScale = wingSide < 0 ? pose.leftWingScale : pose.rightWingScale
    ctx.save()
    ctx.transform(wingScale, pose.wingSkewY, 0, 1, 0, 0)
    ctx.drawImage(wingSide < 0 ? leftMask : rightMask, -26, -28, 52, 56)
    ctx.restore()
  }
  ctx.save()
  ctx.translate(pose.bodyDx, pose.bodyDy)
  ctx.drawImage(bodyMask, -26, -28, 52, 56)
  ctx.restore()
  for (const wingSide of order) {
    drawVerticalFin(ctx, pose, wingSide, shadow)
  }
  ctx.restore()
}

const repair = new Image()
repair.src = new URL('./repair.png', import.meta.url).href

function scout({ box: b, line: l, poly: p }: Pen) {
  p(navy, 15, 6, 2, 3, 1, 13, 12, 20, 15, 28)
  p(slate, 14, 10, 2, 5, 1, 12, 13, 19)
  p(red, 2, 3, 5, 6, 4, 14, 1, 12)
  l(silver, 2, 12, 12, 18)
  b(ink, 6, 3, 6, 17)
  b(fire, 7, 2, 4, 3)
  b(lemon, 8, 1, 2, 3)
  p(steel, 6, 6, 10, 5, 12, 13, 8, 22, 6, 18)
  b(blue, 7, 6, 3, 10)
  for (const y of [8, 11, 14]) b(navy, 7, y, 4, 1)
  b(ink, 7, 17, 3, 6)
  b(silver, 8, 17, 1, 5)
  p(ink, 15, 6, 10, 11, 11, 20, 15, 28)
  p(slate, 15, 6, 11, 12, 12, 20, 15, 27)
  p(red, 15, 8, 12, 13, 14, 22, 15, 24)
  p(ink, 15, 12, 12, 15, 13, 19, 15, 21)
  p(fire, 15, 14, 13, 16, 15, 19)
  b(lemon, 14, 16, 2, 2)
  l(silver, 13, 21, 15, 26)
}

function interceptor({ box: b, line: l, poly: p }: Pen) {
  p(ink, 16, 2, 10, 4, 8, 14, 1, 21, 1, 31, 12, 26, 16, 38)
  p(steel, 16, 6, 11, 10, 9, 15, 2, 22, 2, 29, 13, 24, 16, 36)
  p(orange, 2, 22, 10, 14, 12, 22, 2, 28)
  l(lemon, 2, 22, 9, 15)
  p(rust, 3, 26, 9, 19, 10, 22)
  b(ink, 8, 4, 5, 23)
  b(fire, 9, 1, 3, 5)
  b(lemon, 10, 2, 1, 4)
  b(slate, 9, 7, 3, 15)
  for (const y of [10, 13, 16]) b(navy, 9, y, 3, 1)
  b(silver, 9, 23, 1, 5)
  p(gold, 16, 6, 12, 13, 12, 24, 16, 35)
  p(ink, 16, 11, 13, 16, 14, 24, 16, 27)
  p(fire, 16, 15, 14, 18, 16, 24)
  b(lemon, 15, 19, 2, 3)
}

function skimmer({ box: b, line: l, poly: p }: Pen) {
  const jade = 0x16745d, mint = 0x63ffc7
  p(ink, 21, 6, 11, 11, 3, 3, 1, 15, 6, 26, 16, 21, 21, 30)
  p(jade, 21, 8, 11, 13, 4, 6, 3, 15, 7, 24, 17, 19, 21, 28)
  p(mint, 4, 7, 5, 15, 10, 22, 6, 22, 3, 15)
  l(silver, 7, 9, 12, 14)
  b(ink, 8, 11, 5, 8)
  for (const y of [12, 15]) b(mint, 9, y, 3, 1)
  p(ink, 21, 3, 16, 3, 12, 14, 16, 24, 21, 28)
  b(mint, 16, 1, 4, 4)
  p(slate, 21, 7, 16, 6, 14, 13, 17, 21, 21, 26)
  p(jade, 21, 9, 15, 13, 17, 21, 21, 24)
  p(ink, 21, 11, 16, 15, 21, 21)
  b(mint, 18, 15, 4, 3)
  b(white, 20, 16, 2, 1)
}

function hunter({ box: b, line: l, poly: p }: Pen) {
  const rose = 0xff478a, blush = 0xffacd8
  p(ink, 23, 4, 10, 9, 2, 16, 2, 34, 8, 44, 13, 32, 19, 34, 23, 48)
  p(navy, 23, 7, 10, 11, 3, 17, 3, 32, 8, 41, 12, 30, 20, 31, 23, 45)
  p(rose, 3, 17, 10, 11, 17, 15, 8, 23, 3, 30)
  l(blush, 4, 17, 10, 12)
  b(ink, 6, 9, 7, 26)
  b(steel, 7, 12, 5, 21)
  b(rose, 7, 6, 5, 5)
  b(blush, 8, 5, 3, 4)
  b(silver, 7, 13, 1, 13)
  for (let y = 16; y <= 24; y += 4) b(ink, 8, y, 4, 2)
  b(rose, 8, 29, 3, 5)
  b(white, 9, 30, 1, 3)
  p(ink, 23, 3, 18, 2, 14, 16, 14, 27, 23, 42)
  p(slate, 23, 7, 18, 8, 15, 16, 16, 27, 23, 39)
  p(maroon, 23, 9, 16, 18, 17, 26, 23, 36)
  l(rose, 17, 18, 23, 12)
  p(rose, 23, 16, 18, 21, 23, 31)
  p(blush, 23, 19, 20, 22, 23, 26)
  b(white, 22, 21, 2, 2)
}

function wing({ box: b, line: l, poly: p }: Pen) {
  const plum = 0x321557, violet = 0x7637da, lilac = 0xb583ff, flare = 0xff9aff
  p(ink, 1, 1, 9, 10, 22, 17, 22, 34, 4, 20, 1, 13)
  p(plum, 2, 4, 10, 12, 21, 17, 20, 30, 5, 19, 2, 13)
  p(violet, 2, 3, 10, 12, 18, 16, 16, 23, 5, 17, 2, 12)
  l(lilac, 2, 3, 8, 11)
  p(ink, 4, 10, 9, 15, 15, 18, 14, 21, 6, 16)
  l(flare, 5, 13, 9, 17)
  l(lilac, 9, 17, 13, 19)
  l(lilac, 4, 19, 18, 29)
  p(navy, 12, 7, 17, 7, 19, 18, 14, 25, 12, 21)
  b(violet, 13, 4, 4, 5)
  b(flare, 14, 3, 2, 5)
  b(ink, 12, 8, 6, 3)
  b(slate, 12, 9, 5, 1)
  l(lilac, 13, 12, 14, 21)
  p(ink, 22, 8, 16, 14, 14, 20, 18, 29, 22, 34)
  p(violet, 22, 10, 17, 15, 16, 21, 22, 32)
  l(lilac, 17, 15, 22, 11)
  p(ink, 22, 13, 17, 19, 22, 27)
  p(plum, 22, 15, 18, 19, 22, 24)
  p(flare, 22, 17, 19, 19, 22, 22)
  b(white, 21, 18, 2, 2)
  l(silver, 19, 27, 22, 32)
}

function heavy({ box: b, line: l, poly: p }: Pen) {
  const bronze = 0x643912, ochre = 0xbd7413, yellow = 0xffc225
  p(ink, 30, 6, 17, 9, 6, 9, 1, 14, 1, 34, 7, 40, 19, 40, 26, 48, 30, 48)
  p(steel, 24, 11, 6, 11, 2, 15, 2, 33, 8, 38, 21, 38)
  p(ochre, 10, 10, 6, 10, 2, 15, 2, 30, 10, 35)
  p(yellow, 9, 11, 6, 11, 2, 15, 2, 25, 8, 28)
  l(lemon, 2, 16, 6, 11)
  for (const y of [17, 22, 27]) {
    l(ink, 2, y, 7, y + 3)
    l(ink, 2, y + 1, 7, y + 4)
  }
  for (const x of [10, 23]) {
    const y = x === 10 ? 7 : 2
    b(ink, x, y, 7, 37)
    b(fire, x + 1, y, 5, 4)
    b(gold, x + 2, y, 3, 2)
    b(steel, x + 1, y + 5, 5, 8)
    for (let i = 0; i < 3; i++) b(navy, x + 1, y + 6 + 2 * i, 5, 1)
  }
  b(ink, 9, 29, 9, 12)
  b(steel, 11, 38, 4, 8)
  b(ink, 11, 42, 4, 1)
  b(blue, 11, 39, 1, 6)
  b(gold, 11, 45, 4, 1)
  p(navy, 8, 19, 12, 14, 17, 15, 19, 29, 16, 37, 9, 36)
  p(ochre, 9, 19, 12, 14, 16, 15, 17, 31, 15, 35, 10, 34)
  p(yellow, 9, 20, 12, 15, 14, 16, 13, 31, 10, 31)
  l(gold, 9, 21, 12, 15)
  b(ink, 10, 24, 6, 5)
  b(cyan, 11, 25, 4, 2)
  b(steel, 10, 31, 6, 2)
  p(navy, 30, 8, 22, 8, 18, 16, 18, 33, 22, 45, 30, 45)
  p(steel, 30, 9, 23, 9, 19, 16, 19, 32, 23, 43, 30, 43)
  p(slate, 23, 10, 20, 17, 20, 28, 23, 26)
  p(bronze, 30, 10, 24, 12, 21, 23, 24, 41, 30, 41)
  p(yellow, 30, 11, 25, 13, 22, 22, 25, 38, 30, 38)
  l(gold, 25, 13, 22, 23)
  for (let y = 16; y < 22; y += 2) b(bronze, 27, y, 4, 1)
  p(ink, 30, 23, 23, 26, 25, 34, 30, 37)
  p(deep, 30, 25, 25, 27, 26, 32, 30, 35)
  p(cyan, 30, 27, 25, 28, 30, 32)
  b(ice, 28, 28, 3, 2)
  b(ink, 24, 39, 7, 13)
  b(steel, 25, 40, 6, 11)
  b(blue, 26, 41, 1, 8)
  for (const y of [42, 46]) b(navy, 25, y, 6, 2)
  b(fire, 26, 50, 5, 2)
  b(lemon, 28, 51, 3, 1)
}

function heli({ box: b, line: l, poly: p }: Pen) {
  const graphite = 0x34363e, alloy = 0x898887, haze = 0x464772, yellow = 0xfabe24
  b(ink, 19, 6, 4, 20)
  b(alloy, 20, 7, 1, 16)
  b(steel, 19, 16, 3, 5)
  p(graphite, 12, 2, 20, 2, 23, 5, 26, 5, 26, 11, 16, 11, 12, 8)
  b(alloy, 13, 3, 7, 6)
  b(yellow, 12, 3, 2, 5)
  b(ink, 18, 1, 2, 10)
  b(orange, 18, 1, 1, 4)
  b(steel, 23, 7, 4, 3)
  l(silver, 24, 7, 26, 7)
  b(ink, 4, 26, 19, 15)
  p(graphite, 4, 25, 16, 25, 20, 30, 18, 40, 4, 40, 1, 37, 1, 29)
  b(alloy, 4, 26, 11, 13)
  b(ink, 2, 28, 12, 10)
  for (const y of [28, 35]) {
    for (const x of [3, 7, 11]) {
      l(yellow, x, y + 2, x + 1, y)
      l(gold, x + 1, y + 2, x + 2, y)
    }
  }
  b(yellow, 1, 31, 2, 5)
  b(slate, 5, 32, 7, 2)
  b(red, 6, 32, 2, 1)
  b(orange, 3, 39, 9, 2)
  p(graphite, 26, 19, 20, 19, 15, 16, 15, 37, 18, 42, 18, 54, 22, 62, 26, 64)
  p(alloy, 26, 22, 16, 19, 16, 32, 20, 38, 19, 53, 23, 61, 26, 62)
  l(silver, 16, 18, 16, 32)
  l(graphite, 17, 26, 22, 30)
  p(ink, 26, 18, 23, 18, 21, 21, 21, 28, 26, 30)
  b(steel, 22, 20, 5, 5)
  b(ink, 24, 21, 3, 3)
  b(rust, 25, 22, 2, 1)
  b(graphite, 20, 36, 7, 6)
  b(yellow, 18, 41, 2, 7)
  p(silver, 26, 42, 22, 41, 20, 49, 21, 55, 24, 60, 26, 60)
  p(ink, 26, 43, 23, 43, 20, 49, 21, 55, 24, 57, 26, 57)
  b(haze, 23, 44, 3, 3)
  p(haze, 25, 49, 22, 49, 22, 54, 25, 56)
  l(blue, 22, 49, 25, 49)
  l(pearl, 22, 50, 22, 53)
  l(steel, 26, 49, 26, 56)
  b(graphite, 25, 59, 2, 2)
  p(ink, 26, 26, 22, 27, 19, 32, 21, 37, 26, 39)
  p(steel, 26, 28, 23, 29, 21, 32, 23, 36, 26, 37)
  b(rust, 24, 30, 3, 6)
  b(fire, 25, 31, 2, 4)
}

function lancer({ box: b, line: l, poly: p }: Pen) {
  const gunmetal = 0x343c47, titanium = 0x959b9e, oxblood = 0x73212a
  b(ink, 14, 14, 22, 19)
  b(steel, 18, 16, 14, 13)
  for (const y of [17, 28]) {
    b(titanium, 18, y, 13, 2)
    b(ink, 22, y - 1, 2, 4)
    b(orange, 25, y, 2, 1)
  }
  b(deep, 6, 2, 12, 7)
  b(cyan, 7, 2, 10, 4)
  b(ice, 9, 3, 6, 3)
  p(ink, 5, 5, 18, 5, 22, 10, 22, 33, 18, 39, 5, 39, 1, 34, 1, 11)
  b(gunmetal, 4, 6, 16, 30)
  b(steel, 5, 7, 14, 4)
  for (const x of [6, 10, 14]) {
    b(ink, x, 7, 3, 4)
    b(fire, x, 8, 2, 1)
  }
  p(titanium, 2, 14, 5, 12, 18, 12, 21, 15, 21, 31, 18, 35, 5, 35, 2, 32)
  b(gunmetal, 16, 13, 5, 20)
  b(silver, 5, 14, 2, 17)
  for (const y of [15, 27]) {
    b(oxblood, 2, y, 19, 6)
    b(red, 4, y, 11, 4)
    b(fire, 5, y, 3, 3)
    l(titanium, 12, y + 4, 15, y + 1)
    b(ink, 15, y + 1, 6, 2)
  }
  b(ink, 2, 22, 19, 4)
  b(steel, 4, 22, 14, 2)
  b(silver, 6, 22, 4, 1)
  b(gold, 18, 23, 2, 1)
  b(ink, 7, 36, 10, 9)
  b(gunmetal, 8, 36, 8, 7)
  b(titanium, 9, 37, 2, 5)
  b(navy, 8, 40, 8, 1)
  b(fire, 8, 43, 8, 3)
  b(gold, 10, 44, 4, 3)
  b(lemon, 11, 45, 2, 2)
  p(ink, 35, 7, 30, 8, 26, 15, 26, 32, 29, 36, 30, 47, 35, 56)
  p(gunmetal, 35, 9, 31, 10, 27, 17, 27, 30, 31, 35, 31, 46, 35, 54)
  b(titanium, 28, 15, 2, 15)
  b(ink, 31, 12, 5, 18)
  for (let y = 13; y < 28; y += 3) b(steel, 32, y, 4, 1)
  b(rust, 34, 15, 2, 10)
  l(titanium, 30, 32, 33, 35)
  p(ink, 35, 32, 31, 36, 32, 44, 35, 49)
  p(0x616087, 35, 34, 32, 37, 33, 43, 35, 45)
  l(pearl, 32, 37, 35, 35)
  l(silver, 33, 38, 33, 42)
  l(red, 31, 45, 34, 51)
  b(slate, 35, 50, 1, 4)
}

function turret({ box: b, line: l, poly: p }: Pen) {
  const moss = 0x414f24, olive = 0x899f36, sage = 0xd8ea89
  p(navy, 19, 3, 9, 3, 1, 11, 1, 29, 9, 37, 19, 37)
  p(olive, 19, 2, 9, 2, 1, 10, 1, 26, 9, 34, 19, 34)
  p(moss, 19, 4, 10, 4, 3, 11, 3, 25, 10, 32, 19, 32)
  l(sage, 2, 10, 9, 3)
  for (const y of [10, 23]) {
    b(ink, 1, y, 4, 5)
    b(cyan, 1, y, 3, 4)
  }
  for (const x of [6, 10, 14]) l(ink, x, 16, x, 20)
  p(shadow, 19, 5, 14, 5, 7, 12, 7, 24, 14, 31, 19, 31)
  p(moss, 19, 7, 14, 7, 9, 12, 9, 23, 14, 28, 19, 28)
  p(olive, 19, 8, 14, 8, 10, 13, 10, 21, 14, 25, 19, 25)
  l(sage, 10, 13, 15, 8)
  b(ink, 12, 14, 8, 8)
  b(fire, 13, 15, 7, 5)
  b(lemon, 16, 16, 4, 2)
  b(ink, 13, 23, 6, 15)
  b(steel, 14, 24, 4, 13)
  b(blue, 14, 24, 1, 12)
  b(navy, 14, 29, 4, 2)
  b(fire, 14, 36, 4, 1)
}

// Toll boat: a squat armored barge with an amber toll lamp, built to sit in a gate.
function tug({ box: b, line: l, poly: p }: Pen) {
  p(ink, 18, 2, 8, 3, 1, 10, 1, 22, 6, 27, 18, 27)
  p(steel, 18, 4, 9, 5, 3, 11, 3, 21, 7, 25, 18, 25)
  p(navy, 18, 8, 10, 8, 6, 12, 6, 20, 9, 23, 18, 23)
  l(silver, 3, 11, 9, 5)
  for (const y of [12, 17]) b(ink, 2, y, 4, 3)
  for (const y of [12, 17]) b(gold, 2, y, 3, 2)
  b(ink, 12, 10, 7, 9)
  b(slate, 13, 11, 6, 7)
  b(ink, 14, 0, 5, 5)
  b(orange, 15, 0, 4, 4)
  b(lemon, 17, 1, 2, 2)
  b(rust, 9, 24, 10, 3)
  b(fire, 12, 26, 7, 1)
}

function bossGatekeeper({ box: b, line: l, poly: p }: Pen) {
  const hull = 0x47617a, dark = 0x15233c, crimson = 0xd31535, claret = 0x800e2b
  // Forward-swept inverted-gull naval wings
  p(ink, 94, 22, 60, 34, 22, 18, 2, 22, 1, 52, 16, 62, 32, 54, 58, 72, 94, 82)
  p(hull, 94, 24, 60, 36, 23, 20, 4, 24, 3, 50, 16, 59, 33, 52, 58, 70, 94, 80)
  p(dark, 58, 42, 22, 26, 4, 34, 4, 49, 16, 57, 34, 50, 58, 67)
  p(crimson, 54, 35, 23, 21, 5, 25, 5, 36, 24, 31, 52, 46)
  l(silver, 5, 25, 23, 21)
  l(fire, 23, 21, 54, 35)
  // Wingtip stabilizer spears
  b(ink, 1, 16, 5, 42)
  b(slate, 2, 18, 3, 30)
  b(crimson, 2, 48, 3, 8)
  b(lemon, 3, 17, 1, 4)
  // Twin naval engine & rail-capacitor booms (aligned with x=35, y=88 wing gun)
  for (const [x, y] of [[31, 10], [56, 6]]) {
    b(ink, x, y, 13, 16)
    b(claret, x + 1, y + 1, 11, 7)
    b(fire, x + 2, y, 9, 4)
    b(lemon, x + 4, y, 5, 3)
  }
  p(ink, 26, 22, 44, 22, 46, 86, 41, 94, 29, 94, 25, 84)
  p(hull, 27, 24, 43, 24, 45, 84, 40, 92, 30, 92, 26, 83)
  p(dark, 29, 28, 41, 28, 42, 78, 29, 78)
  p(crimson, 28, 34, 35, 30, 36, 72, 28, 70)
  for (let i = 0; i < 5; i++) b(slate, 30, 36 + i * 7, 10, 2)
  b(ink, 31, 82, 9, 12)
  b(fire, 33, 87, 5, 5)
  b(lemon, 34, 89, 3, 3)
  // Inner hull & armored bridge
  p(ink, 94, 10, 72, 12, 60, 28, 58, 72, 74, 92, 83, 114, 94, 117)
  p(hull, 94, 12, 73, 14, 62, 30, 60, 71, 75, 90, 85, 112, 94, 115)
  p(slate, 74, 15, 63, 31, 62, 58, 72, 48, 78, 20)
  p(claret, 94, 20, 78, 22, 71, 38, 71, 72, 84, 88, 94, 92)
  p(crimson, 94, 22, 80, 24, 73, 40, 74, 68, 94, 82)
  // Bridge canopy
  p(ink, 94, 42, 80, 40, 75, 50, 78, 63, 94, 68)
  p(azure, 94, 45, 82, 43, 78, 51, 81, 60, 94, 64)
  l(ice, 82, 44, 94, 46)
  // Prominent centerline spinal railgun barrel with red-hot coils
  b(ink, 84, 68, 11, 48)
  b(dark, 86, 70, 9, 44)
  b(slate, 87, 70, 3, 40)
  for (const y of [74, 82, 90, 98]) {
    b(crimson, 88, y, 7, 4)
    b(fire, 90, y + 1, 5, 2)
    b(lemon, 92, y + 1, 3, 1)
  }
  b(crimson, 88, 106, 7, 7)
  b(fire, 90, 109, 5, 5)
  b(lemon, 92, 111, 3, 3)
}

function bossKestrel({ box: b, line: l, poly: p }: Pen) {
  const basalt = 0x434857, night = 0x1e1b28, copper = 0xd98a2c, rustAmber = 0x8e4727
  // High-aspect cranked-arrow raptor wings with swept wingtip talons
  p(ink, 94, 24, 68, 18, 34, 28, 6, 48, 1, 78, 10, 84, 18, 64, 46, 58, 66, 72, 94, 102)
  p(basalt, 94, 26, 68, 20, 35, 30, 8, 50, 3, 76, 9, 80, 17, 62, 47, 56, 67, 70, 94, 100)
  p(night, 62, 34, 34, 40, 9, 56, 5, 74, 16, 59, 48, 53, 64, 65)
  p(rustAmber, 58, 25, 34, 31, 9, 50, 15, 54, 39, 43, 58, 42)
  p(copper, 56, 24, 35, 30, 11, 49, 16, 51, 40, 40, 56, 38)
  l(gold, 11, 49, 35, 30)
  l(lemon, 35, 30, 56, 24)
  // Under-wing external seeker missile pods (4 visible missiles per wing)
  for (const [mx, my, len] of [[15, 54, 20], [23, 50, 22], [33, 62, 28], [43, 58, 26]]) {
    b(ink, mx - 1, my, 6, len)
    b(silver, mx, my + 2, 4, len - 5)
    b(white, mx + 1, my + 3, 1, len - 8)
    b(fire, mx, my + len - 4, 4, 4)
    b(gold, mx + 1, my + len - 2, 2, 2)
    b(orange, mx, my - 1, 4, 3)
  }
  // Twin raptor turbofan exhausts
  for (const [x, y] of [[50, 6], [74, 2]]) {
    b(ink, x, y, 14, 16)
    b(rustAmber, x + 1, y + 1, 12, 7)
    b(orange, x + 2, y, 10, 4)
    b(lemon, x + 4, y, 6, 3)
    b(basalt, x, y + 8, 14, 8)
  }
  // Forward-jutting talon canards
  p(ink, 76, 64, 54, 76, 50, 89, 64, 85, 76, 84)
  p(copper, 76, 66, 56, 77, 53, 86, 65, 82, 76, 81)
  l(gold, 56, 77, 75, 67)
  // Sleek predator fuselage & sharp raptor beak
  p(ink, 94, 10, 78, 12, 68, 30, 67, 68, 77, 92, 88, 111, 94, 116)
  p(basalt, 94, 12, 79, 14, 70, 31, 69, 67, 79, 90, 89, 109, 94, 114)
  p(slate, 80, 15, 71, 32, 70, 58, 77, 50, 84, 20)
  p(night, 94, 20, 83, 24, 75, 42, 76, 76, 88, 98, 94, 108)
  p(copper, 94, 24, 84, 28, 78, 46, 81, 74, 94, 90)
  for (let i = 0; i < 4; i++) l(ink, 80, 36 + i * 4, 94, 32 + i * 4)
  // Golden raptor eye canopy
  p(ink, 94, 54, 82, 50, 77, 60, 81, 75, 90, 86, 94, 88)
  p(rustAmber, 94, 57, 84, 54, 80, 61, 84, 73, 94, 83)
  p(gold, 94, 60, 86, 58, 84, 66, 90, 75, 94, 77)
  p(lemon, 94, 63, 88, 62, 90, 69, 94, 71)
  // Beak sensor tip
  p(gold, 94, 96, 89, 102, 92, 113, 94, 115)
  b(white, 93, 108, 2, 4)
}

function bossRiptide({ box: b, line: l, poly: p }: Pen) {
  const pelagic = 0x466680, abyss = 0x112136, teal = 0x13b9c9, ocean = 0x135682
  // Wide curved manta-ray hydro-wing
  p(ink, 94, 16, 62, 14, 26, 26, 5, 44, 1, 66, 11, 74, 26, 62, 48, 70, 68, 62, 94, 76)
  p(pelagic, 94, 18, 62, 16, 27, 28, 7, 46, 3, 64, 11, 71, 26, 59, 48, 67, 68, 60, 94, 74)
  p(abyss, 60, 28, 28, 36, 8, 52, 5, 63, 12, 68, 26, 57, 56, 63)
  p(ocean, 56, 22, 28, 30, 8, 47, 22, 51, 48, 44)
  p(teal, 52, 24, 28, 32, 10, 46, 21, 48, 46, 39)
  l(cyan, 10, 46, 28, 32)
  l(ice, 28, 32, 52, 24)
  // Bioluminescent gill vents along manta wing
  for (let i = 0; i < 4; i++) {
    l(cyan, 16 + i * 5, 51 - i * 2, 22 + i * 5, 44 - i * 2)
    b(ice, 17 + i * 5, 49 - i * 2, 2, 1)
  }
  // Rear hydro-jet thrusters
  for (const [x, y] of [[34, 10], [64, 4], [81, 2]]) {
    b(ink, x, y, 12, 14)
    b(ocean, x + 1, y + 1, 10, 6)
    b(cyan, x + 2, y, 8, 4)
    b(ice, x + 4, y, 4, 3)
  }
  // Twin long forward split-rail pincer prongs (aligned with x=35, y=90 wing rails!)
  p(ink, 27, 30, 45, 26, 47, 78, 41, 103, 32, 103, 27, 82)
  p(pelagic, 28, 32, 44, 28, 45, 77, 40, 101, 33, 101, 28, 81)
  p(abyss, 30, 36, 42, 34, 43, 76, 39, 97, 34, 97, 30, 78)
  p(teal, 31, 40, 38, 38, 38, 88, 32, 86)
  b(cyan, 34, 52, 4, 38)
  b(ice, 35, 64, 2, 32)
  b(white, 35, 94, 3, 5)
  // Central manta cephalic dome & recessed vortex core
  p(ink, 94, 12, 72, 14, 62, 32, 62, 66, 74, 88, 84, 104, 94, 108)
  p(pelagic, 94, 14, 73, 16, 64, 33, 64, 65, 75, 86, 85, 102, 94, 106)
  p(slate, 75, 17, 66, 34, 66, 56, 74, 48, 82, 20)
  p(abyss, 94, 22, 78, 25, 70, 42, 72, 72, 84, 94, 94, 102)
  p(ocean, 94, 26, 80, 30, 74, 46, 76, 70, 88, 88, 94, 94)
  p(teal, 94, 30, 82, 34, 77, 50, 82, 68, 94, 80)
  // Glowing cyan hydro-reactor dome
  p(ink, 94, 48, 81, 46, 75, 56, 79, 72, 88, 82, 94, 84)
  p(ocean, 94, 51, 83, 49, 78, 57, 81, 70, 94, 80)
  p(cyan, 94, 55, 85, 54, 82, 62, 88, 72, 94, 75)
  p(ice, 94, 59, 88, 58, 87, 64, 94, 69)
  b(cyan, 90, 94, 5, 8)
  b(ice, 92, 97, 3, 5)
}

function bossSandstorm({ box: b, line: l, poly: p }: Pen) {
  const sandstone = 0x765142, umber = 0x331d24, sand = 0xe7be85, terra = 0xa85228
  // Brutalist armored flying siege fortress / heavy rectangular-wedge bastion
  p(ink, 94, 14, 58, 14, 14, 22, 2, 32, 2, 68, 12, 76, 56, 78, 72, 88, 94, 94)
  p(sandstone, 94, 16, 58, 16, 15, 24, 4, 33, 4, 66, 13, 74, 56, 76, 73, 86, 94, 92)
  p(umber, 58, 28, 14, 32, 5, 42, 5, 65, 14, 72, 56, 73)
  p(terra, 54, 20, 16, 26, 6, 35, 6, 52, 24, 52, 54, 46)
  p(sand, 50, 22, 17, 27, 7, 36, 7, 45, 24, 44, 48, 38)
  l(lemon, 7, 35, 17, 27)
  // Reactive desert armor blocks & heat louvers on outer bastion
  for (const x of [8, 16]) {
    b(ink, x, 50, 6, 18)
    b(sandstone, x + 1, 51, 4, 15)
    b(gold, x + 1, 64, 4, 2)
  }
  for (let i = 0; i < 6; i++) {
    b(ink, 46, 32 + i * 6, 12, 3)
    b(i % 2 ? orange : terra, 47, 33 + i * 6, 10, 1)
  }
  // Quad heavy siege thruster banks
  for (const [x, y] of [[18, 10], [34, 6], [56, 3], [76, 1]]) {
    b(ink, x, y, 13, 15)
    b(terra, x + 1, y + 1, 11, 7)
    b(fire, x + 2, y, 9, 4)
    b(lemon, x + 4, y, 5, 3)
    b(umber, x + 1, y + 9, 11, 5)
  }
  // Heavy Wing Turret Casemate #1 / #3 (centered at x=35, y=88)
  p(ink, 23, 28, 47, 28, 49, 80, 43, 96, 27, 96, 22, 80)
  p(sandstone, 25, 30, 45, 30, 47, 79, 42, 94, 28, 94, 24, 79)
  p(terra, 27, 34, 43, 34, 44, 74, 27, 74)
  p(sand, 28, 36, 37, 36, 36, 68, 28, 68)
  for (let i = 0; i < 4; i++) b(umber, 29, 40 + i * 7, 12, 3)
  b(ink, 29, 76, 13, 19)
  b(umber, 30, 77, 11, 16)
  b(fire, 31, 84, 9, 7)
  b(gold, 32, 87, 7, 5)
  b(lemon, 34, 89, 3, 3)
  // Massive Central Casemate Bunker #2 (nose rail turret at x=94, y=112)
  p(ink, 94, 12, 70, 14, 62, 28, 62, 82, 74, 104, 84, 116, 94, 117)
  p(sandstone, 94, 14, 71, 16, 64, 30, 64, 80, 76, 102, 85, 114, 94, 115)
  p(umber, 94, 20, 75, 22, 68, 36, 68, 78, 79, 98, 94, 108)
  p(terra, 94, 24, 78, 26, 72, 40, 72, 74, 84, 90, 94, 96)
  p(sand, 94, 26, 80, 28, 74, 42, 75, 64, 94, 74)
  // Armored slit visor
  b(ink, 74, 48, 21, 12)
  b(fire, 76, 51, 19, 6)
  b(gold, 80, 52, 15, 4)
  b(lemon, 86, 53, 9, 2)
  // Nose thermal siege cannon
  b(ink, 83, 86, 12, 29)
  b(umber, 85, 88, 10, 25)
  for (const y of [91, 97, 103]) b(sand, 86, y, 9, 2)
  b(fire, 87, 107, 8, 6)
  b(gold, 89, 109, 6, 4)
  b(white, 91, 111, 4, 2)
}

function bossNightfall({ box: b, line: l, poly: p }: Pen) {
  const obsidian = 0x2d2147, voidInk = 0x100b24, amethyst = 0x9c5eff, royal = 0x532094, neon = 0xdf9eff
  // Faceted W-wing stealth command mothership with serrated bat-wing trailing edge
  p(ink, 94, 20, 70, 8, 42, 24, 12, 14, 1, 48, 2, 82, 15, 66, 32, 88, 52, 68, 68, 84, 94, 68)
  p(obsidian, 94, 22, 70, 10, 42, 26, 13, 17, 3, 49, 4, 77, 15, 63, 32, 84, 52, 65, 68, 81, 94, 66)
  p(voidInk, 64, 28, 42, 34, 14, 26, 5, 52, 5, 73, 15, 60, 32, 80, 52, 62)
  // Stealth edge-lit neon violet facets
  p(royal, 42, 27, 14, 19, 5, 49, 16, 53, 38, 44)
  l(amethyst, 4, 49, 13, 18)
  l(neon, 13, 18, 42, 27)
  l(amethyst, 42, 27, 70, 11)
  l(cyan, 5, 72, 15, 60)
  l(amethyst, 15, 60, 32, 80)
  // Recessed autonomous drone & wing-rail bays (aligned at x=35, y=88)
  for (const [x, y] of [[32, 8], [64, 2]]) {
    b(ink, x, y, 13, 14)
    b(royal, x + 1, y + 1, 11, 7)
    b(amethyst, x + 2, y, 9, 4)
    b(cyan, x + 4, y, 5, 3)
  }
  p(ink, 26, 34, 44, 30, 45, 84, 37, 98, 30, 98, 25, 80)
  p(voidInk, 28, 36, 42, 32, 43, 83, 36, 95, 31, 95, 27, 79)
  p(royal, 30, 40, 40, 38, 40, 80, 30, 78)
  b(amethyst, 33, 44, 5, 42)
  b(neon, 34, 56, 3, 34)
  b(cyan, 34, 88, 3, 5)
  // Split forward stealth mandibles + recessed AI command core
  p(ink, 94, 12, 74, 12, 62, 32, 60, 74, 73, 108, 81, 116, 87, 98, 94, 114)
  p(obsidian, 94, 14, 75, 14, 64, 33, 62, 73, 74, 106, 80, 113, 86, 95, 94, 111)
  p(voidInk, 94, 18, 78, 20, 67, 38, 66, 72, 75, 102, 80, 109, 86, 90, 94, 106)
  p(royal, 94, 22, 80, 24, 70, 42, 70, 72, 78, 98, 84, 84, 94, 96)
  l(amethyst, 75, 15, 64, 33)
  l(neon, 66, 72, 75, 104)
  // Cybernetic AI diamond core & telemetry nodes
  p(ink, 94, 42, 81, 48, 75, 62, 82, 78, 94, 86)
  p(royal, 94, 45, 83, 50, 78, 62, 84, 75, 94, 82)
  p(amethyst, 94, 49, 86, 54, 82, 62, 87, 71, 94, 77)
  p(neon, 94, 54, 89, 58, 87, 63, 94, 71)
  b(cyan, 91, 60, 4, 5)
  b(white, 93, 61, 2, 3)
  for (const y of [30, 36]) b(cyan, 88, y, 4, 2)
  // Nose pulse emitter
  b(amethyst, 90, 100, 5, 10)
  b(neon, 92, 104, 3, 7)
  b(white, 93, 108, 2, 3)
}

function bossEcho({ box: b, line: l, poly: p }: Pen) {
  const jade = 0x23f5aa, pine = 0x096457, mint = 0xcaffda
  p(ink, 94, 24, 58, 38, 15, 6, 2, 20, 6, 67, 32, 99, 73, 72, 94, 100)
  p(steel, 94, 29, 58, 42, 16, 10, 5, 21, 10, 65, 33, 94, 73, 68, 94, 95)
  p(silver, 10, 23, 16, 11, 55, 42, 28, 38, 17, 58)
  p(navy, 8, 24, 28, 40, 56, 44, 75, 58, 35, 91, 13, 61)
  p(pine, 11, 35, 19, 42, 25, 70, 14, 58)
  l(jade, 11, 35, 15, 59)
  for (const x of [30, 66]) {
    b(ink, x, 6, 14, 28)
    b(pine, x + 2, 7, 10, 22)
    b(jade, x + 3, 5, 8, 10)
    b(mint, x + 5, 3, 4, 7)
  }
  p(ink, 25, 27, 38, 19, 49, 37, 45, 80, 36, 102, 27, 80)
  p(blue, 28, 29, 37, 23, 46, 37, 42, 73, 30, 77)
  p(pine, 32, 33, 38, 27, 42, 40, 38, 78, 33, 84)
  for (let i = 0; i < 5; i++) b(i % 2 ? jade : navy, 31, 40 + i * 6, 11, 3)
  b(jade, 33, 76, 6, 17)
  b(white, 35, 82, 2, 12)
  p(ink, 94, 0, 76, 18, 54, 53, 67, 87, 94, 116)
  p(silver, 94, 6, 78, 22, 58, 54, 72, 85, 94, 110)
  p(steel, 94, 16, 64, 54, 74, 81, 94, 108)
  p(navy, 94, 18, 69, 54, 82, 86, 94, 106)
  p(pine, 94, 26, 73, 54, 94, 88)
  p(jade, 94, 36, 78, 54, 94, 77)
  p(ink, 94, 41, 83, 54, 94, 71)
  p(mint, 94, 48, 89, 54, 94, 62)
  b(jade, 91, 88, 4, 22)
  b(white, 93, 98, 2, 13)
}

function boss(pen: Pen, terrain?: Stage['terrain']) {
  switch (terrain) {
    case 'strait': return bossGatekeeper(pen)
    case 'valley': return bossKestrel(pen)
    case 'reef': return bossRiptide(pen)
    case 'hills': return bossSandstorm(pen)
    case 'city': return bossNightfall(pen)
    case 'lake': return bossEcho(pen)
  }
  const { box: b, line: l, poly: p } = pen
  const [graphite, carbon, crimson, claret] = [0x343243, 0x151420, 0xd31535, 0x800e2b]
  p(ink, 94, 18, 59, 12, 7, 35, 1, 57, 1, 72, 19, 63, 49, 80, 74, 89, 94, 109)
  p(graphite, 94, 18, 58, 14, 8, 36, 2, 58, 2, 69, 18, 60, 55, 80, 72, 82, 94, 107)
  p(carbon, 54, 30, 6, 45, 2, 62, 18, 57, 54, 75)
  p(maroon, 40, 25, 6, 38, 1, 56, 1, 68, 17, 52, 40, 49)
  p(crimson, 40, 24, 7, 36, 2, 56, 17, 47, 40, 45)
  l(orange, 7, 36, 39, 24)
  l(fire, 2, 55, 7, 37)
  p(claret, 35, 33, 12, 40, 5, 51, 17, 47, 35, 46)
  p(orange, 11, 35, 15, 33, 10, 49, 6, 52)
  for (const y of [41, 45, 49]) l(gold, 14, y, 21, y - 3)
  b(ink, 1, 46, 4, 25)
  b(slate, 2, 47, 2, 16)
  b(fire, 2, 65, 2, 4)
  for (const x of [17, 22]) {
    b(ink, x, 51, 4, 22)
    b(slate, x + 1, 55, 2, 16)
    b(crimson, x + 1, 70, 2, 2)
  }
  for (const [x, y] of [[30, 13], [53, 3], [77, 1]]) {
    b(ink, x - 2, y + 7, 17, 32)
    b(ink, x, y, 13, 16)
    b(claret, x + 1, y + 1, 11, 8)
    b(fire, x + 2, y, 9, 5)
    b(lemon, x + 4, y, 5, 5)
    b(graphite, x - 1, y + 7, 15, 6)
    for (let i = 0; i < 5; i++) b(slate, x + 3 * i, y + 7, 1, 5)
    for (let i = 0; i < 4; i++) b(carbon, x, y + 14 + i * 3, 13, 2)
  }
  p(shadow, 90, 25, 59, 21, 44, 31, 42, 66, 56, 82, 87, 83)
  p(graphite, 72, 23, 52, 24, 44, 35, 44, 65, 53, 74, 70, 74)
  p(slate, 69, 22, 51, 24, 46, 32, 65, 29)
  p(carbon, 66, 28, 49, 34, 48, 59, 54, 71, 68, 69)
  for (let i = 0; i < 7; i++) {
    l(ink, 49, 37 + i * 3, 63, 33 + i * 3)
    l(i % 3 === 0 ? orange : graphite, 49, 38 + i * 3, 63, 34 + i * 3)
  }
  b(ink, 52, 61, 10, 20)
  b(graphite, 53, 62, 8, 16)
  b(slate, 53, 63, 2, 13)
  b(shadow, 53, 69, 8, 3)
  b(fire, 54, 75, 6, 2)
  b(ink, 28, 58, 16, 25)
  b(ink, 30, 79, 12, 13)
  b(graphite, 31, 79, 10, 12)
  b(blue, 32, 80, 2, 10)
  b(carbon, 31, 85, 10, 2)
  b(fire, 32, 89, 8, 2)
  b(lemon, 34, 90, 4, 1)
  p(ink, 22, 38, 29, 26, 42, 25, 48, 40, 48, 66, 43, 78, 27, 78, 22, 63)
  p(graphite, 23, 39, 30, 27, 41, 26, 47, 40, 47, 65, 42, 76, 28, 76, 23, 62)
  p(claret, 24, 39, 30, 27, 41, 26, 45, 41, 45, 62, 40, 72, 29, 72, 24, 61)
  p(crimson, 24, 40, 31, 28, 37, 27, 39, 43, 37, 67, 29, 69, 24, 61)
  l(fire, 24, 40, 31, 28)
  l(orange, 31, 28, 39, 27)
  b(maroon, 31, 32, 8, 11)
  for (let i = 0; i < 3; i++) b(ink, 32, 33 + 3 * i, 6, 2)
  p(ink, 26, 48, 30, 45, 40, 45, 43, 49, 43, 59, 39, 64, 30, 64, 26, 59)
  b(graphite, 28, 49, 13, 10)
  b(claret, 29, 50, 11, 8)
  b(fire, 30, 51, 9, 6)
  b(lemon, 32, 52, 5, 4)
  for (const x of [28, 33, 38]) b(gold, x, 67, 3, 3)
  for (const x of [27, 42]) {
    b(blue, x, 44, 1, 2)
    b(ink, x, 61, 1, 2)
  }
  p(ink, 94, 11, 76, 13, 64, 31, 61, 54, 64, 78, 78, 93, 85, 108, 94, 116)
  p(graphite, 94, 13, 77, 14, 66, 32, 63, 54, 66, 77, 80, 91, 86, 106, 94, 114)
  p(slate, 78, 15, 67, 32, 64, 55, 69, 50, 73, 30, 87, 14)
  p(carbon, 94, 17, 80, 21, 72, 32, 66, 62, 70, 77, 86, 94, 94, 112)
  p(claret, 94, 19, 79, 25, 74, 35, 70, 58, 74, 74, 86, 88, 94, 101)
  p(crimson, 94, 20, 81, 25, 75, 36, 71, 55, 79, 69, 94, 83)
  l(fire, 75, 36, 82, 25)
  l(orange, 82, 25, 94, 21)
  p(maroon, 94, 24, 82, 32, 80, 44, 94, 49)
  for (let i = 0; i < 4; i++) {
    l(ink, 84, 32 + i * 3, 94, 29 + i * 3)
    l(claret, 84, 33 + i * 3, 94, 30 + i * 3)
  }
  p(ink, 94, 49, 77, 45, 68, 54, 71, 69, 84, 82, 94, 85)
  p(graphite, 94, 51, 78, 47, 70, 55, 73, 67, 85, 80, 94, 82)
  p(shadow, 94, 54, 78, 50, 72, 55, 75, 66, 86, 78, 94, 79)
  p(maroon, 94, 57, 76, 54, 78, 65, 87, 74, 94, 76)
  p(fire, 94, 59, 76, 55, 79, 63, 88, 70, 94, 71)
  p(gold, 94, 61, 79, 57, 87, 66, 94, 68)
  p(lemon, 94, 62, 84, 60, 89, 64, 94, 65)
  l(white, 91, 62, 94, 62)
  l(fire, 73, 76, 82, 85)
  l(orange, 74, 75, 83, 84)
  p(ink, 94, 88, 85, 85, 84, 99, 89, 114, 94, 116)
  b(slate, 87, 89, 8, 12)
  b(graphite, 89, 90, 6, 21)
  b(carbon, 91, 91, 4, 22)
  for (let i = 0; i < 3; i++) b(ink, 87, 93 + i * 4, 8, 2)
  b(crimson, 89, 107, 6, 5)
  b(gold, 90, 110, 5, 3)
  b(white, 92, 111, 3, 2)
}

export function sprite(name: Sprite, terrain?: Stage['terrain']): HTMLCanvasElement {
  switch (name) {
    case 'jet': return illustration(name, 52, 56, jet)
    case 'scout': return paint(name, 32, 30, scout)
    case 'interceptor': return paint(name, 34, 40, interceptor)
    case 'skimmer': return paint(name, 44, 32, skimmer)
    case 'hunter': return paint(name, 48, 50, hunter)
    case 'wing': return paint(name, 46, 36, wing)
    case 'heavy': return paint(name, 62, 54, heavy)
    case 'heli': return paint(name, 54, 66, heli)
    case 'lancer': return paint(name, 72, 58, lancer)
    case 'turret': return paint(name, 40, 40, turret)
    case 'tug': return paint(name, 36, 28, tug)
    case 'boss': return paint(name + (terrain ?? ''), 190, 118, pen => boss(pen, terrain))
    case 'drone': return paint(name, 22, 24, ({ poly: p, box: b, line: l }) => {
      p(ink, 1, 16, 5, 6, 9, 8, 10, 20, 2, 22)
      p(steel, 1, 16, 5, 7, 9, 9, 7, 18, 2, 20)
      l(silver, 2, 15, 5, 8)
      b(orange, 3, 13, 3, 2)
      b(0x54ffd1, 3, 18, 3, 2)
      b(steel, 9, 1, 2, 8)
      b(ice, 10, 0, 1, 4)
      p(silver, 6, 10, 8, 5, 10, 4, 10, 20, 7, 18)
      p(navy, 7, 12, 9, 6, 10, 6, 10, 19, 8, 17)
      b(ink, 8, 9, 3, 6)
      b(0x54ffd1, 8, 10, 3, 3)
      b(white, 10, 10, 1, 2)
      b(steel, 8, 18, 3, 3)
      b(0x54ffd1, 9, 21, 2, 2)
    })
    case 'droneBolt': return paint(name, 4, 12, ({ box: b }) => {
      b(0x2ef1ac, 0, 1, 2, 7)
      b(ice, 1, 0, 1, 11)
    })
    case 'slug': return illustration(name, 4, 6, ctx => {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(2, 3, 1.45, 3, 0, 0, Math.PI * 2)
      ctx.fill()
    })
    case 'spread': return paint(name, 6, 14, ({ box: b }) => {
      b(orange, 0, 3, 3, 6)
      b(gold, 1, 1, 2, 10)
      b(lemon, 2, 0, 1, 14)
      b(white, 2, 2, 1, 6)
    }, true, false)
    case 'bomb': return paint(name, 30, 44, ({ box: b, poly: p, line: l }) => {
      // Streamlined free-fall casing seen from above, nose up; the far fin reads as a spine.
      p(navy, 13, 31, 6, 37, 6, 41, 13, 40)
      p(slate, 13, 32, 7, 37, 7, 40, 13, 39)
      l(silver, 12, 32, 7, 37)
      p(steel, 15, 1, 13, 2, 12, 5, 11, 10, 11, 34, 12, 38, 13, 41, 15, 41)
      p(slate, 15, 2, 13, 4, 12, 9, 12, 34, 13, 38, 15, 38)
      b(silver, 13, 6, 1, 29)
      b(pearl, 14, 4, 1, 32)
      b(blue, 13, 3, 2, 3)
      b(gold, 11, 11, 4, 1)
      b(navy, 11, 17, 4, 1)
      b(navy, 11, 30, 4, 1)
      b(steel, 14, 31, 1, 10)
      b(ink, 13, 41, 2, 2)
    })
    case 'swarm': return paint(name, 8, 16, ({ box: b, poly: p }) => {
      p(azure, 0, 14, 0, 11, 3, 7, 3, 13)
      b(silver, 2, 3, 2, 10)
      b(white, 3, 4, 1, 7)
      b(gold, 2, 2, 2, 3)
      b(lemon, 3, 0, 1, 3)
      b(deep, 2, 9, 2, 2)
      b(cyan, 2, 13, 2, 2)
    })
    case 'salvo': return paint(name, 8, 24, ({ box: b, poly: p }) => {
      p(steel, 1, 17, 1, 13, 3, 10, 3, 17)
      b(orange, 2, 16, 2, 5)
      b(lemon, 3, 17, 1, 6)
      b(silver, 2, 4, 2, 11)
      b(white, 3, 5, 1, 9)
      b(orange, 2, 3, 2, 4)
      b(gold, 3, 1, 1, 4)
      b(navy, 2, 10, 2, 2)
    })
    case 'orb': return illustration(name, 10, 10, ctx => {
      ctx.fillStyle = '#1d0411'
      ctx.beginPath()
      ctx.arc(5, 5, 4.6, 0, 2 * Math.PI)
      ctx.fill()
      const heat = ctx.createRadialGradient(4.5, 4.4, .9, 5, 5, 3.8)
      heat.addColorStop(0, '#ffffff')
      heat.addColorStop(.38, '#fff6bd')
      heat.addColorStop(.72, '#ff6a1f')
      heat.addColorStop(1, '#e0163d')
      ctx.fillStyle = heat
      ctx.beginPath()
      ctx.arc(5, 5, 3.7, 0, 2 * Math.PI)
      ctx.fill()
    })
    case 'bullet': return illustration(name, 5, 11, ctx => {
      // Compact shaded 20mm brass machine-gun round (nose-down at +Y)
      ctx.fillStyle = '#240d04'
      ctx.beginPath()
      ctx.ellipse(2.5, 6, 1.95, 4.4, 0, 0, Math.PI * 2)
      ctx.fill()
      const brass = ctx.createLinearGradient(1, 2, 4, 10)
      brass.addColorStop(0, '#fff4ad')
      brass.addColorStop(.4, '#ffc238')
      brass.addColorStop(.8, '#d96514')
      brass.addColorStop(1, '#6e2208')
      ctx.fillStyle = brass
      ctx.beginPath()
      ctx.ellipse(2.5, 6.1, 1.4, 3.7, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(2.2, 6.8, .7, 2.1, 0, 0, Math.PI * 2)
      ctx.fill()
    })
    case 'sabot': return paint(name, 7, 22, ({ box: b, poly: p }) => {
      // Long 3D-shaded HVAP armor-piercing sabot dart for Interceptors (nose-down at +Y)
      b(orange, 3, 1, 1, 4)
      b(gold, 3, 4, 1, 4)
      p(slate, 1, 8, 3, 10, 3, 13, 1, 11)
      p(navy, 5, 8, 4, 10, 4, 13, 5, 11)
      b(silver, 2, 9, 1, 8)
      b(white, 3, 7, 1, 12)
      b(steel, 4, 9, 1, 8)
      b(fire, 2, 16, 1, 3)
      b(rust, 4, 16, 1, 3)
      b(lemon, 3, 17, 1, 4)
    }, false)
    case 'energy': return illustration(name, 10, 20, ctx => {
      // Shaded futuristic violet-magenta blaster bolt for Wing spaceships (nose-down at +Y)
      const wake = ctx.createLinearGradient(5, 1, 5, 17)
      wake.addColorStop(0, '#3b0a6e00')
      wake.addColorStop(.45, '#8f2bff99')
      wake.addColorStop(1, '#e46bffdd')
      ctx.fillStyle = wake
      ctx.beginPath()
      ctx.moveTo(2.4, 13)
      ctx.quadraticCurveTo(5, .8, 7.6, 13)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = '#1f053b'
      ctx.beginPath()
      ctx.ellipse(5, 12.8, 3.3, 5.8, 0, 0, Math.PI * 2)
      ctx.fill()

      const core = ctx.createLinearGradient(2.2, 8, 7.8, 17)
      core.addColorStop(0, '#ffffff')
      core.addColorStop(.32, '#f7b8ff')
      core.addColorStop(.68, '#b83dff')
      core.addColorStop(1, '#58109c')
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.ellipse(5, 12.8, 2.5, 4.9, 0, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(4.5, 13.5, 1.1, 3.1, 0, 0, Math.PI * 2)
      ctx.fill()
    })
    case 'dumbfire': return paint(name, 8, 23, ({ box: b, poly: p }) => {
      // Left-lit 3D shaded military Hydra pod rocket for Helicopters (nose-down at +Y)
      const oliveDrab = 0x5c6b3c, darkOlive = 0x2f381e, khaki = 0x9fb06a
      b(lemon, 3, 1, 2, 2)
      b(fire, 3, 3, 2, 3)
      p(slate, 1, 5, 3, 8, 3, 11, 1, 9)
      p(navy, 6, 5, 5, 8, 5, 11, 6, 9)
      b(khaki, 2, 6, 1, 10)
      b(pearl, 3, 6, 1, 9)
      b(oliveDrab, 4, 6, 1, 10)
      b(darkOlive, 5, 6, 1, 10)
      b(gold, 2, 14, 4, 2)
      b(ink, 2, 12, 4, 1)
      b(fire, 2, 16, 2, 3)
      b(red, 4, 16, 1, 3)
      b(rust, 5, 16, 1, 2)
      b(lemon, 3, 17, 1, 3)
      b(red, 3, 19, 2, 2)
    }, false)
    case 'seeker': return paint(name, 10, 26, ({ box: b, poly: p }) => {
      // Left-lit 3D cylindrical AIM guided air-to-air missile (nose-down at +Y)
      b(lemon, 4, 1, 2, 3)
      b(orange, 4, 3, 2, 3)
      p(slate, 1, 5, 3, 9, 3, 13, 1, 10)
      p(navy, 8, 5, 7, 9, 7, 13, 8, 10)
      p(slate, 2, 15, 3, 16, 3, 19, 2, 18)
      p(navy, 7, 15, 6, 16, 6, 19, 7, 18)
      b(pearl, 3, 6, 1, 14)
      b(white, 4, 6, 1, 14)
      b(silver, 5, 6, 1, 14)
      b(steel, 6, 6, 1, 14)
      b(rust, 3, 12, 4, 2)
      b(fire, 3, 12, 2, 2)
      b(ink, 3, 19, 4, 2)
      b(gold, 3, 19, 2, 1)
      b(red, 3, 21, 2, 3)
      b(rust, 5, 21, 2, 3)
      b(lemon, 4, 21, 1, 3)
      b(fire, 4, 24, 2, 1)
    }, false)
    case 'plasma': return illustration(name, 14, 18, ctx => {
      // Shaded volumetric red plasma fireball (nose-down at +Y)
      const tail = ctx.createLinearGradient(7, 1, 7, 14)
      tail.addColorStop(0, '#59061a00')
      tail.addColorStop(.5, '#b80f2e88')
      tail.addColorStop(1, '#ff4d26dd')
      ctx.fillStyle = tail
      ctx.beginPath()
      ctx.moveTo(3.2, 10.5)
      ctx.quadraticCurveTo(7, .8, 10.8, 10.5)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = '#290310'
      ctx.beginPath()
      ctx.arc(7, 11, 5.4, 0, Math.PI * 2)
      ctx.fill()

      const core = ctx.createRadialGradient(5.8, 10.2, .7, 7, 11, 5)
      core.addColorStop(0, '#ffffff')
      core.addColorStop(.26, '#fff3b0')
      core.addColorStop(.54, '#ff5926')
      core.addColorStop(.82, '#c91032')
      core.addColorStop(1, '#4a0519')
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.arc(7, 11, 4.7, 0, Math.PI * 2)
      ctx.fill()
    })
    case 'pulse': return illustration(name, 18, 12, ctx => {
      // Shaded RX1 Tsunami directional energy wavefront (nose-down at +Y)
      ctx.fillStyle = '#061a36'
      ctx.beginPath()
      ctx.arc(9, 3.2, 7.6, .1 * Math.PI, .9 * Math.PI)
      ctx.quadraticCurveTo(9, 5.4, 1.7, 5.5)
      ctx.closePath()
      ctx.fill()

      const body = ctx.createLinearGradient(9, 3, 9, 10.6)
      body.addColorStop(0, '#0f5499')
      body.addColorStop(.45, '#1eb8f2')
      body.addColorStop(.8, '#8cf7ff')
      body.addColorStop(1, '#ffffff')
      ctx.fillStyle = body
      ctx.beginPath()
      ctx.arc(9, 3.2, 6.7, .12 * Math.PI, .88 * Math.PI)
      ctx.quadraticCurveTo(9, 6, 2.6, 5.6)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.25
      ctx.beginPath()
      ctx.arc(9, 3.1, 5.8, .22 * Math.PI, .78 * Math.PI)
      ctx.stroke()
    })
    case 'warhead': return illustration(name, 22, 22, ctx => {
      ctx.translate(11, 11)
      ctx.fillStyle = palette(ctx).gradient(0, -10, 0, 10, '#fff7b6', '#ffc332', '#ef6907')
      ctx.strokeStyle = '#100d18'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#121322'
      ctx.beginPath()
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2)
      ctx.fill()
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, 8.3, Math.PI / 3, Math.PI * 2 / 3)
        ctx.arc(0, 0, 3.3, Math.PI * 2 / 3, Math.PI / 3, true)
        ctx.fill()
        ctx.rotate(Math.PI * 2 / 3)
      }
    })
    case 'life': return paint(name, 24, 26, ({ poly: p, box: b, line: l }) => {
      p(rust, 1, 5, 11, 1, 22, 5, 21, 17, 12, 24, 2, 17)
      p(gold, 1, 5, 11, 1, 22, 5, 20, 15, 11, 22, 3, 15)
      p(orange, 3, 5, 11, 3, 20, 6, 18, 15, 11, 20, 4, 14)
      p(0x592417, 5, 6, 11, 4, 18, 6, 17, 14, 11, 19, 6, 14)
      l(lemon, 2, 5, 11, 2)
      l(white, 3, 6, 4, 12)
      b(lemon, 8, 6, 8, 2)
      b(gold, 8, 8, 2, 3)
      b(gold, 8, 10, 8, 2)
      b(gold, 14, 12, 2, 3)
      b(lemon, 8, 14, 8, 2)
    }, false)
    case 'repair': return illustration(name, 172 / spriteScale, 132 / spriteScale, ctx => {
      ctx.resetTransform()
      const draw = () => ctx.drawImage(repair, 0, 0)
      if (repair.naturalWidth) draw()
      else repair.addEventListener('load', draw, { once: true })
    })
  }
}

export function weapon(name: Loadout | 'horizon'): HTMLCanvasElement {
  if (name === 'drones') return illustration('weapon-drones', 64, 64, ctx => {
    ctx.fillStyle = '#122639'
    ctx.strokeStyle = '#557692'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(32, 34, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(32 + side * 16, 31)
      ctx.rotate(side * .18)
      ctx.drawImage(sprite('drone'), -16, -18, 32, 36)
      ctx.fillStyle = '#54ffd1'
      ctx.fillRect(-1, -28, 2, 7)
      ctx.restore()
    }
  })
  return paint('weapon-' + name, 64, 64, ({ box: b, line: l, poly: p }) => {
    function disc(y: number, radius: number, color: number) {
      for (let dy = -radius; dy <= radius; dy++) {
        const half = Math.round(Math.sqrt(radius * radius - dy * dy))
        b(color, 32 - half, y + dy, half, 1)
      }
    }
    function bolt(x: number, y: number) {
      b(ink, x, y, 4, 4)
      b(slate, x + 1, y + 1, 2, 2)
      b(pearl, x + 1, y + 1, 1, 1)
    }
    function tube(x: number, y: number, width: number, height: number) {
      b(ink, x, y, width, height)
      b(steel, x + 1, y + 1, width - 2, height - 2)
      b(blue, x + 2, y + 1, Math.floor(width / 3), height - 2)
      b(silver, x + 2, y + 1, 1, height - 2)
      b(navy, x + width - 3, y + 1, 2, height - 2)
    }

    disc(38, 24, ink)
    disc(36, 24, steel)
    disc(35, 23, blue)
    disc(36, 22, navy)
    disc(37, 18, shadow)
    p(steel, 4, 28, 8, 24, 15, 24, 15, 50, 7, 50, 4, 47)
    b(blue, 5, 28, 3, 17)
    for (const y of [27, 44]) bolt(8, y)
    b(ink, 24, 51, 8, 9)
    for (const x of [25, 28, 31]) b(slate, x, 52, 1, 6)

    if (name === 'salvo') {
      const nose = orange
      function missile(x: number, y: number) {
        p(steel, x, y + 27, x - 10, y + 40, x - 10, y + 44, x, y + 42,
          x + 10, y + 44, x + 10, y + 40)
        l(blue, x - 10, y + 40, x - 4, y + 33)
        tube(x - 4, y + 37, 9, 10)
        b(fire, x - 2, y + 46, 5, 2)
        tube(x - 6, y + 10, 13, 31)
        b(silver, x - 4, y + 12, 7, 25)
        b(white, x - 3, y + 13, 2, 23)
        p(rust, x, y, x + 5, y + 8, x + 5, y + 13, x - 5, y + 13, x - 5, y + 8)
        p(nose, x, y, x + 3, y + 8, x + 3, y + 12, x - 5, y + 12, x - 5, y + 8)
        l(lemon, x, y + 2, x - 3, y + 8)
        b(ink, x - 5, y + 14, 11, 2)
        b(nose, x - 5, y + 31, 11, 3)
        b(steel, x - 5, y + 36, 11, 1)
      }
      missile(19, 3)
      tube(28, 18, 8, 33)
      for (let y = 22; y <= 46; y += 4) b(ink, 29, y, 3, 2)
      return
    }

    if (name === 'horizon') {
      disc(30, 25, ink)
      disc(30, 23, 0x44328a)
      disc(30, 21, 0x997afa)
      disc(30, 20, 0x1b1240)
      disc(30, 16, 0x7351dd)
      disc(30, 14, ice)
      disc(30, 12, 0x09051c)
      p(0x7041dd, 0, 31, 8, 24, 19, 22, 16, 25, 4, 30, 14, 34, 31, 35, 31, 43, 9, 38)
      p(cyan, 0, 30, 9, 34, 31, 36, 31, 40, 10, 36)
      l(white, 9, 34, 31, 37)
      l(ice, 2, 29, 13, 25)
      b(ice, 10, 13, 2, 2)
      b(white, 20, 9, 1, 1)
      return
    }

    if (name === 'swarm') {
      p(steel, 6, 34, 12, 22, 31, 16, 31, 55, 10, 52)
      for (const [x, y] of [[12, 17], [22, 9], [32, 2]]) {
        tube(x - 5, y + 13, 10, 23)
        b(ink, x - 4, y + 4, 8, 23)
        b(silver, x - 3, y + 5, 6, 20)
        b(white, x - 2, y + 6, 2, 15)
        p(gold, x - 3, y + 8, x - 1, y, x + 2, y + 8)
        b(lemon, x - 2, y + 3, 2, 4)
        b(deep, x - 3, y + 11, 6, 3)
        b(cyan, x - 3, y + 25, 6, 2)
      }
      b(navy, 19, 46, 13, 7)
      for (const x of [21, 25, 29]) b(cyan, x, 48, 2, 3)
      return
    }

    if (name === 'eclipse') {
      p(rust, 31, 56, 14, 53, 5, 39, 3, 21, 14, 4, 10, 22, 16, 36, 31, 41)
      p(gold, 31, 52, 16, 49, 7, 37, 4, 21, 14, 4, 9, 23, 16, 36, 31, 40)
      l(lemon, 4, 21, 14, 4)
      l(lemon, 7, 37, 16, 49)
      bolt(13, 39)
      disc(26, 17, ink)
      disc(26, 15, gold)
      disc(26, 13, rust)
      disc(24, 13, 0x160d2c)
      disc(24, 8, 0x172b52)
      disc(24, 5, azure)
      disc(24, 3, ice)
      l(white, 31, 16, 31, 32)
      l(white, 24, 24, 31, 24)
      b(orange, 22, 46, 10, 2)
      return
    }

    if (name === 'tracker') {
      const violet = 0x9248e8
      tube(25, 2, 14, 23)
      b(blue, 24, 4, 8, 5)
      b(violet, 26, 6, 6, 2)
      for (let y = 14; y < 28; y += 4) l(slate, 21, y + 5, 28, y)
      p(steel, 9, 32, 18, 22, 31, 22, 31, 55, 17, 55, 9, 48)
      l(silver, 10, 32, 18, 23)
      b(ink, 10, 34, 6, 12)
      b(violet, 11, 35, 3, 9)
      b(0xf2bcff, 12, 36, 1, 6)
      bolt(15, 48)
      disc(37, 15, shadow)
      disc(37, 13, silver)
      disc(38, 12, steel)
      disc(37, 10, ink)
      disc(37, 9, 0x501682)
      disc(36, 7, violet)
      disc(36, 4, 0xf1aaff)
      disc(35, 2, white)
      b(white, 26, 32, 2, 2)
      return
    }

    if (name === 'spread') {
      for (const [x, y, tilt] of [[2, 14, 12], [13, 7, 7], [24, 3, 1]]) {
        for (const [offset, color] of [ink, steel, silver, blue, slate, navy, ink].entries()) {
          l(color, x + offset, y, x + offset + tilt, 40)
        }
        b(ink, x, y, 7, 7)
        b(orange, x + 1, y + 1, 5, 3)
        b(lemon, x + 2, y + 1, 3, 1)
        b(slate, x + 1, y + 5, 5, 1)
      }
      p(steel, 6, 30, 18, 26, 31, 25, 31, 50, 15, 50, 6, 43)
      l(silver, 7, 30, 28, 26)
      for (const x of [9, 15, 21, 27]) {
        b(ink, x, 32, 5, 11)
        b(orange, x + 1, 33, 3, 7)
        b(gold, x + 1, 33, 1, 5)
      }
      bolt(16, 45)
      return
    }

    const laser = name === 'laser'
    const accent = laser ? 0x289bff : gold
    tube(12, 2, 13, 39)
    b(ink, 11, 3, 15, 7)
    b(blue, 12, 4, 13, 2)
    b(accent, 13, 7, 11, 2)
    if (laser) {
      b(deep, 14, 10, 9, 24)
      b(azure, 15, 10, 7, 22)
      b(cyan, 16, 10, 5, 21)
      b(ice, 18, 10, 2, 21)
      for (let y = 12; y <= 28; y += 6) {
        b(steel, 9, y, 6, 4)
        b(blue, 9, y, 6, 1)
        b(steel, 23, y, 5, 4)
      }
    } else {
      for (let y = 13; y < 29; y += 4) b(ink, 15, y, 7, 2)
      tube(10, 28, 17, 17)
      b(ink, 10, 31, 17, 3)
      b(gold, 12, 32, 13, 1)
    }
    p(steel, 12, 41, 18, 36, 31, 36, 31, 54, 18, 54, 12, 48)
    b(blue, 18, 37, 14, 2)
    bolt(15, 43)
    b(ink, 22, 41, 10, 10)
    for (const y of [42, 45, 48]) b(accent, 24, y, 8, 2)
  })
}

export function drawAirframe(
  canvas: HTMLCanvasElement,
  loadout: Loadout,
  options: { horizon?: boolean; surge?: boolean; previewHorizon?: boolean } = {},
) {
  const w = 180, h = 60, scale = 2
  if (canvas.width !== w * scale || canvas.height !== h * scale) {
    canvas.width = w * scale
    canvas.height = h * scale
  }
  const ctx = canvas.getContext('2d')!
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const cx = w / 2, cy = 40
  // Tactical scope grid & range rings
  ctx.strokeStyle = '#7ed8f71a'
  ctx.lineWidth = 1
  for (const r of [18, 34, 52]) {
    ctx.beginPath()
    ctx.arc(cx, cy - 3, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(cx, 2)
  ctx.lineTo(cx, h - 2)
  ctx.moveTo(10, cy - 3)
  ctx.lineTo(w - 10, cy - 3)
  ctx.stroke()

  if (options.horizon || options.previewHorizon) {
    const active = Boolean(options.previewHorizon)
    const grad = ctx.createRadialGradient(cx, 22, 2, cx, 22, active ? 25 : 18)
    grad.addColorStop(0, active ? '#09051cee' : '#09051caa')
    grad.addColorStop(.55, active ? '#8862f888' : '#7351dd44')
    grad.addColorStop(.82, active ? '#82e9fc88' : '#82e9fc30')
    grad.addColorStop(1, '#09051c00')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(cx, 22, active ? 25 : 18, 0, Math.PI * 2)
    ctx.fill()
  }

  const inner = loadout === 'laser' || loadout === 'salvo' || loadout === 'swarm' || loadout === 'spread'
  const cannonX = inner ? 5.8 : 13
  const cannonY = inner ? cy - 13 : cy - 8

  // Base Twin Cannon lanes (always active across all loadouts)
  ctx.save()
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = '#9deaff78'
  ctx.lineWidth = 1.2
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(cx + side * cannonX, cannonY)
    ctx.lineTo(cx + side * cannonX, 3)
    ctx.stroke()
  }
  ctx.restore()

  // Weapon-specific hardpoint vectors
  switch (loadout) {
    case 'salvo':
      for (const side of [-1, 1]) {
        const rx = cx + side * 16.5
        ctx.strokeStyle = '#ff963acc'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(rx, cy - 7)
        ctx.lineTo(rx, 5)
        ctx.stroke()
        ctx.fillStyle = '#fff3b0'
        ctx.fillRect(rx - 1.5, 4, 3, 4.5)
      }
      break
    case 'laser':
      for (const side of [-1, 1]) {
        const lx = cx + side * 13
        ctx.strokeStyle = '#3ca2ff55'
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.moveTo(lx, cy - 9)
        ctx.lineTo(lx, 1)
        ctx.stroke()
        ctx.strokeStyle = '#9beeff'
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.moveTo(lx, cy - 9)
        ctx.lineTo(lx, 1)
        ctx.stroke()
      }
      break
    case 'spread':
      for (const side of [-1, 1]) {
        ctx.strokeStyle = '#ffae52cc'
        ctx.lineWidth = 1.5
        for (const spread of [10, 22]) {
          ctx.beginPath()
          ctx.moveTo(cx + side * 16, cy - 4)
          ctx.lineTo(cx + side * (16 + spread), 4)
          ctx.stroke()
        }
      }
      break
    case 'drones':
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.translate(cx + side * 33, cy + 2)
        ctx.rotate(-side * .15)
        ctx.fillStyle = '#54ffd1'
        for (const y of [-37, -26, -15]) ctx.fillRect(-1, y, 2, 5)
        ctx.drawImage(sprite('drone'), -8, -9, 16, 18)
        ctx.restore()
      }
      break
    case 'tracker': {
      const tx = cx - 24, ty = 11
      ctx.strokeStyle = '#c864ff55'
      ctx.lineWidth = 4.5
      ctx.beginPath()
      ctx.moveTo(cx, cy - 19)
      ctx.lineTo(tx, ty)
      ctx.stroke()
      ctx.strokeStyle = '#f3baff'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(cx, cy - 19)
      ctx.lineTo(tx, ty)
      ctx.stroke()
      ctx.strokeStyle = '#e79eff'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.arc(tx, ty, 4, 0, Math.PI * 2)
      ctx.stroke()
      break
    }
    case 'eclipse':
      ctx.strokeStyle = '#ffd065cc'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(cx, cy - 3, 26, -Math.PI * .82, -Math.PI * .18)
      ctx.stroke()
      ctx.strokeStyle = '#7beeffaa'
      ctx.lineWidth = 1.2
      for (const dx of [-20, 0, 20]) {
        ctx.beginPath()
        ctx.moveTo(cx + dx * .45, cy - 25)
        ctx.quadraticCurveTo(cx + dx * 1.1, 10, cx + dx * .8, 3)
        ctx.stroke()
      }
      break
    case 'swarm':
      for (const i of [-2, -1, 0, 1, 2]) {
        const side = i < 0 ? -1 : 1
        const tx = cx + i * 18, ty = 4 + Math.abs(i) * 3
        ctx.strokeStyle = '#77eaff'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(cx + side * 16, cy - 7)
        ctx.quadraticCurveTo(cx + side * (21 + Math.abs(i) * 17), 18, tx, ty)
        ctx.stroke()
        ctx.fillStyle = '#ffdc69'
        ctx.fillRect(tx - 2, ty - 2, 4, 4)
      }
      break
  }

  // Airframe silhouette
  const hull = sprite('jet')
  const jw = 38, jh = 39
  if (inner) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#d2e7fb'
      ctx.fillRect(cx + side * cannonX - .75, cy - 15, 1.5, 4)
    }
  }
  ctx.drawImage(hull, cx - jw / 2, cy - jh / 2 + 1, jw, jh)

  // Hardpoint emitter dots on the airframe
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffcb68'
    ctx.beginPath()
    ctx.arc(cx + side * cannonX, cannonY, 1.7, 0, Math.PI * 2)
    ctx.fill()
  }
  if (loadout === 'laser' || options.surge) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = loadout === 'laser' ? '#7beeff' : '#48aaff88'
      ctx.beginPath()
      ctx.arc(cx + side * 13, cy - 8, loadout === 'laser' ? 2.1 : 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (loadout === 'tracker' || options.surge) {
    ctx.fillStyle = loadout === 'tracker' ? '#f5bfff' : '#da76ff88'
    ctx.beginPath()
    ctx.arc(cx, cy - 18, loadout === 'tracker' ? 2.2 : 1.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
