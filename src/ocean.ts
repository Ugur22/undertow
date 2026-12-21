import { sectionCache, sectionHeight, type Surface, type Route } from './landscapes/renderer'
import { shoreWidth } from './landscapes/regionalPlans'
import { focalOffset } from './landscapes/istanbul'
import { istanbulArt } from './landscapes/istanbulArt'
import { primitives, seeded } from './landscapes/drawing'
import { cappadociaRoute } from './landscapes/cappadocia'
import { regionalRoutes } from './landscapes/regionalRoutes'
import type { Stage } from './campaign'
import { viewWidth as WIDTH, viewHeight as VIEW, scrollSpeed, vertical } from './combat'

const HEIGHT = 3072

interface Point {
  x: number
  y: number
}

type Terrain = Stage['terrain'] | 'port'
let landscape: Surface | undefined

function* paintGround(terrain: Terrain, ctx: CanvasRenderingContext2D, random: () => number, ripples: Point[], top?: number) {
  // Legacy maps wrap. For routes, hash the absolute lattice row so adjacent
  // sections share samples without ever restarting the water at a boundary.
  const height = ctx.canvas.height
  function row(j: number, mask: number) {
    if (top === undefined) return (j & mask) << 8
    const hash = Math.imul(j ^ (j >>> 16), 0x45d9f3b)
    return (Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 24) << 8
  }
  const field = Float32Array.from({ length: 256 * 256 }, random)
  function noise(x: number, y: number, wavelength: number) {
    const mask = Math.min(256, HEIGHT / wavelength) - 1
    y /= wavelength
    const i = Math.floor(x)
    const j = Math.floor(y)
    const u = x - i
    const v = y - j
    const a = row(j, mask)
    const b = row(j + 1, mask)
    const l = i & 255
    const r = (i + 1) & 255
    return (field[a + l] * (1 - u) + field[a + r] * u) * (1 - v)
      + (field[b + l] * (1 - u) + field[b + r] * u) * v
  }

  const colors = terrain === 'strait' ? [
    0x04516a, 0x025f76, 0x016f84, 0x037f90, 0x048e9a, 0x059ca5,
    0x10aaae, 0x25b6b4, 0x41c3bc, 0x67d2c6, 0x8de1d6, 0xb3f1e0,
  ] : terrain === 'city' ? [
    0x080f23, 0x0b132b, 0x0e1934, 0x12213e, 0x142747, 0x193152,
    0x1e385f, 0x224165, 0x284977, 0x2d5787, 0x316999, 0x4583a4,
  ] : terrain === 'lake' ? [
    0x101f46, 0x132d58, 0x153961, 0x16416c, 0x1c4d7b, 0x1d5887,
    0x1f618c, 0x216f99, 0x2c87ac, 0x429bb4, 0x5eb3bc, 0x90d3d9,
  ] : terrain === 'reef' ? [
    0x063f56, 0x064c60, 0x095767, 0x09636f, 0x0d7279, 0x10817d,
    0x158e87, 0x199c8e, 0x25a898, 0x42b6a2, 0x69c7ae, 0x8dd3b8,
  ] : [
    0x062941, 0x063048, 0x06374f, 0x073f55, 0x06465c, 0x064e62,
    0x06576a, 0x076073, 0x096c7a, 0x107b83, 0x158b8d, 0x299e98,
  ]
  const pixels = ctx.createImageData(WIDTH, height)
  const data = pixels.data
  const sand = terrain === 'valley'
    ? [0xaf9579, 0xb49b7e, 0xba9f80, 0xbfa486, 0xc5a98a, 0xc9ae8e, 0xcfb495, 0xd4bb9e, 0xd9c1a3]
    : [0x473b40, 0x514249, 0x5f4e4c, 0x72594e, 0x816659, 0x92755e, 0x9e8369, 0xb79c79, 0xcab28e]
  const banks = terrain === 'reef' || terrain === 'lake' || terrain === 'city' ? terrain : undefined
  const land = terrain === 'city'
    ? [0x17273a, 0x1a2c40, 0x1f3047, 0x23354c, 0x293951, 0x303d54, 0x364158, 0x414960, 0x495268]
    : [0x4e5447, 0x5e634b, 0x6c704f, 0x787856, 0x83825c, 0x908660, 0x9c916b, 0xaa9776, 0xb4a37b]
  let k = 0
  for (let local = 0; local < height; local++) {
    if (top !== undefined && local && local % 32 === 0) yield
    const y = top === undefined ? local : top - local
    const t = (y - focalOffset) / (scrollSpeed * vertical)
    const left = banks ? shoreWidth(banks, t, false) : 0
    const right = banks ? WIDTH - shoreWidth(banks, t, true) : WIDTH
    for (let x = 0; x < WIDTH; x++) {
      const coast = Math.max(0, 1 - Math.min(x, WIDTH - x) / 150)
      const current = noise(x / 68, y, 96)
      if (terrain === 'valley' || terrain === 'hills' || x < left || x >= right) {
        const wind = noise(x / 190, y, 192)
        const grit = noise(x / 5, y, 3)
        const ridge = noise(x / 23 + wind * 8, y, 24)
        const shade = wind * 3 + current * 2 + ridge * 2 + grit + coast * 1.5
        const rgb = (banks ? land : sand)[Math.min(8, Math.floor(shade))]
        data[k++] = rgb >> 16
        data[k++] = (rgb >> 8) & 255
        data[k++] = rgb & 255
        data[k++] = 255
        continue
      }
      const chop = noise(x / 10 + current * 9, y, 3)
      const shoal = noise(x / 36, y + chop * 10, 48)
      const sea = noise(x / 120 + shoal * .6, y + current * 77, 192)
      const ripple = noise(x / 4 + chop * 2, y + shoal * 14, 1.5)
      const glint = Math.max(0, ripple + chop * .5 - 1.03)
      if (x > 132 && x < WIDTH - 132 && glint > .27 && random() < .08) ripples.push({ x, y: local })
      const dither = ((x + y) & 1) * .2 + ripple * .65 + glint * 8
      const shade = sea * 3.6 + shoal * 1.8 + chop * 1.1 + dither
        + coast * (current * 5 + shoal * 3) - .8
      const rgb = colors[Math.max(0, Math.min(colors.length - 1, Math.floor(shade)))]
      data[k++] = rgb >> 16
      data[k++] = (rgb >> 8) & 255
      data[k++] = rgb & 255
      data[k++] = 255
    }
  }
  if (terrain !== 'port') {
    ctx.putImageData(pixels, 0, 0)
    return
  }
  const stone = [
    0x091e2c, 0x162d39, 0x29404b, 0x394b52, 0x555c5b,
    0x736e60, 0x938265, 0xb59a71, 0xd5ba86, 0xf3da9f,
  ]
  const foam = [0x096074, 0x10838a, 0x26a393, 0x51b9a3, 0x8dd3b8, 0xc6efe0]

  // Combine outcrops before lighting them so inlets share a single surf line.
  function coast(right: boolean, start: number, length: number, width: number, islands: number[][] = []) {
    const stride = 150
    const heights = new Float32Array(stride * (length + 80))
    const sun = right ? -1 : 1
    for (let j = 0; j < length + 80; j++) {
      const y = start + j - 40
      for (let x = 0; x < stride; x++) {
        const bend = noise(x / 52, y, 48)
        const crag = noise(x / 15 + bend * 1.7, y, 12)
        const chip = noise((x + crag * 5) / 5, y, 3)
        const t = (j - 40) / length
        let height = Math.min(t, 1 - t) * length
        height = Math.min(height, width * (1 - 2 * (t - .5) ** 2) - x)
        for (const [cx, cy, r] of islands) {
          height = Math.max(height, r - Math.hypot(x - cx, (y - cy) * .78))
        }
        heights[j * stride + x] = Math.min(7, height * .64 + (bend - .5) * 22)
          + (crag - .5) * 15 + (chip - .5) * 4
      }
    }
    for (let j = 2; j < length + 78; j++) {
      const y = start + j - 40
      for (let x = 2; x < stride - 2; x++) {
        const i = j * stride + x
        const h = heights[i]
        if (h < -15) continue
        let rgb: number
        let opacity = 1
        if (h > 0) {
          const slope = heights[i + sun * 2] - heights[i - sun * 2]
            + heights[i + stride * 2] - heights[i - stride * 2]
          const shade = 3.3 + slope * .72 + h * .14 + random() * .95
          rgb = stone[Math.max(0, Math.min(9, Math.floor(shade)))]
        } else {
          const surf = h + noise(x / 6, y, 1.5) * 3
          const shade = surf > -.6 ? 4 + random() * 2 : 3.3 + surf * .3 + random()
          rgb = foam[Math.max(0, Math.floor(shade))]
          opacity = Math.min(1, (15 + h) * .08)
        }
        const pixel = (y * WIDTH + (right ? WIDTH + 1 - x : x - 2)) * 4
        for (let channel = 0; channel < 3; channel++) {
          const value = (rgb >> (16 - channel * 8)) & 255
          data[pixel + channel] += (value - data[pixel + channel]) * opacity
        }
      }
    }
  }

  coast(false, 69, 220, 49)
  coast(false, 435, 182, 59, [[94, 495, 16], [113, 518, 5]])
  coast(false, 1270, 360, 65, [[103, 1358, 22], [83, 1394, 9]])
  coast(false, 2225, 170, 47)
  coast(false, 2850, 135, 47)
  coast(true, 47, 200, 46, [[82, 114, 21], [65, 155, 6]])
  coast(true, 682, 172, 44)
  coast(true, 1500, 204, 67, [[104, 1614, 17]])
  coast(true, 2470, 310, 64, [[102, 2590, 17]])
  coast(true, 2832, 170, 39)
  ctx.putImageData(pixels, 0, 0)
}

function buildPort(): Surface {
  const random = seeded(8723)
  const int = (max: number) => Math.floor(random() * max)
  const map = document.createElement('canvas')
  map.width = WIDTH
  map.height = HEIGHT
  const ctx = map.getContext('2d')!
  const lights: Point[] = []
  const ripples: Point[] = []
  const ink = '#081a2b'
  const dark = '#152c3c'
  const steel = '#34505c'
  const edge = '#5c7880'
  const pale = '#98aaa4'
  const rust = '#ad5935'
  const gold = '#e6a959'
  const shadow = '#04172e9c'

  const pen = primitives(ctx)
  const { box, line, oval } = pen

  // A looping map is built synchronously. Only route sections yield batches.
  paintGround('port', ctx, random, ripples).next()

  let east = false
  function bank(right: boolean, draw: () => void) {
    east = right
    ctx.save()
    if (right) {
      ctx.translate(WIDTH, 0)
      ctx.scale(-1, 1)
    }
    draw()
    ctx.restore()
  }

  function beacon(x: number, y: number) {
    box(x - 2, y - 2, 5, 6, ink)
    box(x - 1, y - 1, 3, 3, rust)
    lights.push({ x: east ? WIDTH - x - 1 : x, y })
  }

  function dock(w: number, y: number, h: number) {
    box(-1, y + 13, w + 9, h + 5, shadow)
    box(-1, y, w + 1, h + 8, ink)
    box(-1, y + 1, w, h + 3, dark)
    box(-1, y + 1, w - 2, h - 2, edge)
    box(-1, y + 3, w - 3, h - 4, steel)
    for (let dx = w - 8; dx > 0; dx -= 20) {
      box(dx, y + 4, 1, h - 8, '#273f4d')
      box(dx + 1, y + 4, 1, h - 8, '#405965')
      box(dx - 5, y + h, 6, 6, ink)
    }
    for (let dy = y + 10; dy < y + h - 5; dy += 20) {
      box(0, dy, w - 7, 1, '#273f4d')
      box(0, dy + 1, w - 7, 1, '#405965')
      box(w - 5, dy, 4, 10, ink)
      box(w - 5, dy, 3, 6, '#80918a')
      box(w - 1, dy + 1, 4, 8, ink)
      box(w, dy + 2, 2, 4, steel)
    }
    for (let i = 0; i < w * h / 60; i++) {
      box(int(w - 6), y + 4 + int(h - 10), 1 + int(4), 1, i % 3 ? '#14273861' : '#a5997240')
    }
    for (let dy = 6; dy < h - 8; dy += 8) box(w - 10, y + dy, 2, 5, '#b8aa76')
    beacon(w - 3, y + h - 2)
  }

  function cargo(x: number, y: number, color: string) {
    box(x + 3, y + 5, 15, 32, shadow)
    box(x, y, 15, 33, ink)
    box(x + 1, y + 1, 13, 30, color)
    box(x + 1, y + 1, 13, 1, '#ffefbf7a')
    for (let i = 4; i < 29; i += 3) {
      box(x + 2, y + i, 11, 1, '#09192b66')
      box(x + 2, y + i + 1, 10, 1, '#ffe4c021')
    }
    box(x + 3, y + 23, 4, 3, '#cec6a0')
    box(x + 1, y + 29, 13, 2, '#07132588')
  }

  function tanks(x: number, y: number) {
    box(0, y + 6, x, 38, dark)
    box(x - 4, y, 6, 54, ink)
    box(x - 3, y, 3, 54, edge)
    for (const cy of [y, y + 46]) {
      oval(x + 5, cy + 10, 20, 19, shadow)
      oval(x, cy + 5, 19, 18, ink)
      oval(x, cy + 3, 18, 18, dark)
      oval(x, cy, 18, 18, edge)
      oval(x, cy, 16, 16, steel)
      oval(x, cy, 15, 15, '#768588')
      line(x - 13, cy - 4, x + 13, cy - 4, edge)
      line(x - 13, cy + 5, x + 13, cy + 5, edge)
      oval(x, cy, 5, 5, dark)
      oval(x, cy - 1, 4, 4, pale)
      line(x - 12, cy - 9, x - 9, cy - 12, pale, 2)
      box(x + 7, cy + 7, 4, 4, rust)
    }
  }

  function crane(x: number, y: number) {
    line(x, y + 14, x + 75, y - 25, shadow, 10)
    oval(x + 2, y + 5, 17, 16, ink)
    oval(x, y, 16, 16, dark)
    oval(x, y, 13, 13, edge)
    oval(x, y, 11, 11, steel)
    line(x - 17, y + 4, x + 68, y - 38, ink, 10)
    for (let i = 0; i < 10; i++) {
      const px = x + i * 7
      const py = y - Math.floor(i * 3.5)
      const off = i % 2 ? -4 : 4
      line(px, py + off, px + 7, py - 4 - off, rust, 2)
    }
    for (const off of [-4, 4]) {
      line(x, y + off, x + 71, y - 36 + off, rust, 3)
      line(x, y + off, x + 71, y - 36 + off, gold)
    }
    box(x - 18, y - 6, 21, 21, ink)
    box(x - 17, y - 5, 19, 17, rust)
    box(x - 16, y - 5, 18, 2, gold)
    box(x - 13, y, 8, 8, dark)
    box(x - 2, y, 4, 7, '#82afaf')
    line(x - 6, y - 6, x + 71, y - 36, ink)
    line(x - 6, y - 6, x + 71, y - 36 + 2, '#c6b992')
    box(x + 67, y - 40, 8, 13, dark)
    box(x + 68, y - 39, 6, 10, rust)
    line(x + 71, y - 29, x + 71, y - 15, ink, 2)
    oval(x + 71, y - 14, 3, 3, ink)
    box(x + 70, y - 16, 3, 3, gold)
    beacon(x + 71, y - 40)
  }

  function tug(x: number, y: number) {
    oval(x + 4, y + 6, 13, 28, shadow)
    oval(x, y + 3, 13, 29, '#5d9c9b')
    oval(x, y, 12, 29, ink)
    oval(x, y - 1, 11, 27, rust)
    oval(x, y - 1, 9, 25, dark)
    for (const dx of [-13, 10]) {
      for (let i = -10; i <= 12; i += 11) box(x + dx, y + i, 4, 6, ink)
    }
    oval(x, y - 17, 4, 5, steel)
    box(x - 8, y - 10, 17, 19, pale)
    box(x - 7, y - 9, 15, 5, ink)
    box(x, y - 9, 1, 5, edge)
    box(x - 6, y - 3, 13, 11, edge)
    box(x - 5, y - 3, 11, 9, '#c3c4a8')
    oval(x, y + 15, 4, 5, rust)
    oval(x, y + 13, 3, 3, ink)
    line(x, y + 1, x, y - 12, steel, 2)
    line(x - 5, y - 11, x + 5, y - 11, pale)
  }

  function port(y: number) {
    dock(43, y, 246)
    dock(79, y + 42, 156)
    dock(99, y + 157, 41)
    for (let i = 0; i < 3; i++) {
      cargo(6 + i * 19, y + 55, [rust, '#337584', '#9c7846'][i])
      cargo(6 + i * 19, y + 93, ['#68797b', rust, '#305d76'][i])
    }
    cargo(8, y + 5, '#407384')
    cargo(14, y + 205, rust)
    tug(99, y + 115)
    crane(48, y + 169)
  }

  function refinery(y: number) {
    dock(69, y, 218)
    tanks(29, y + 26)
    tanks(29, y + 138)
    dock(108, y + 95, 29)
    crane(38, y + 108)
    tug(91, y + 163)
  }

  function shipyard(y: number) {
    dock(39, y, 246)
    dock(116, y + 37, 28)
    dock(107, y + 199, 31)
    cargo(7, y + 83, rust)
    cargo(7, y + 124, '#337584')
    oval(80, y + 135, 29, 66, shadow)
    for (let i = 0; i < 122; i++) {
      const w = Math.min(24, 2 + Math.floor(Math.sqrt(i * 16)), 17 + 121 - i)
      const row = y + 69 + i
      box(75 - w, row, w * 2, 1, ink)
      box(77 - w, row, w * 2 - 4, 1, rust)
      box(80 - w, row, w * 2 - 10, 1, steel)
      if (i % 7 === 0) box(77 - w, row, w * 2 - 4, 1, '#161e2d55')
    }
    oval(75, y + 90, 5, 6, dark)
    for (const top of [y + 99, y + 127]) {
      box(60, top, 30, 25, edge)
      box(61, top + 1, 28, 23, ink)
      for (let i = 4; i < 23; i += 5) box(62, top + i, 26, 2, dark)
    }
    box(56, y + 157, 38, 22, dark)
    box(57, y + 156, 36, 18, pale)
    box(59, y + 158, 32, 4, ink)
    for (let i = 64; i < 90; i += 6) box(i, y + 158, 1, 4, pale)
    box(64, y + 165, 22, 7, edge)
    for (const x of [65, 85]) oval(x, y + 181, 5, 4, ink)
    crane(25, y + 209)
  }

  function helipad(y: number) {
    dock(48, y, 197)
    dock(104, y + 27, 105)
    oval(51, y + 79, 41, 41, dark)
    oval(51, y + 79, 38, 38, '#b6a46e')
    oval(51, y + 79, 35, 35, '#263c4b')
    box(37, y + 59, 7, 40, pale)
    box(58, y + 59, 7, 40, pale)
    box(44, y + 76, 14, 6, pale)
    for (const x of [11, 91]) {
      beacon(x, y + 39)
      beacon(x, y + 118)
    }
    cargo(1, y + 143, '#68797b')
    cargo(18, y + 143, rust)
  }

  function pipeline(y: number) {
    for (const right of [false, true]) {
      bank(right, () => {
        dock(71, y - 22, 72)
        dock(97, y - 4, 36)
      })
    }
    east = false
    box(78, y + 29, WIDTH - 156, 23, shadow)
    box(0, y, WIDTH, 28, ink)
    box(0, y + 1, WIDTH, 2, edge)
    box(0, y + 19, WIDTH, 6, steel)
    box(0, y + 24, WIDTH, 1, pale)
    for (let x = 0; x < WIDTH; x += 16) {
      line(x, y + 19, x + 5, y + 23, dark, 2)
      line(x + 5, y + 23, x + 15, y + 19, dark, 2)
      box(x, y + 25, 2, 3, steel)
    }
    for (const [dy, color, sheen] of [[5, '#90492e', '#e69750'], [13, steel, '#86a7a5']] as const) {
      box(0, y + dy, WIDTH, 5, color)
      box(0, y + dy + 1, WIDTH, 1, sheen)
      box(0, y + dy + 4, WIDTH, 1, '#08192b70')
      for (let x = 15; x < WIDTH; x += 30) {
        box(x, y + dy - 1, 4, 7, ink)
        box(x, y + dy - 1, 2, 6, edge)
        box(x, y + dy, 2, 1, pale)
      }
    }
    for (const x of [30, 90, 180, WIDTH - 180, WIDTH - 90, WIDTH - 30]) {
      box(x - 9, y - 5, 21, 43, shadow)
      box(x - 9, y - 7, 18, 40, ink)
      box(x - 8, y - 6, 16, 36, steel)
      box(x - 8, y - 6, 16, 2, pale)
      box(x - 8, y - 4, 2, 33, edge)
      box(x - 5, y + 1, 10, 20, dark)
      for (let dy = 2; dy < 21; dy += 3) box(x - 4, y + dy, 8, 1, edge)
      for (let dx = -7; dx <= 3; dx += 5) line(x + dx, y + 28, x + dx + 3, y + 25, gold, 2)
      beacon(x, y - 6)
    }
  }
  pipeline(1545)
  bank(false, () => {
    port(35)
    refinery(784)
    shipyard(1820)
    helipad(2650)
  })
  bank(true, () => {
    refinery(357)
    shipyard(1040)
    helipad(1724)
    port(2127)
  })
  return { map, lights, ripples }
}

function shadeGround(terrain: Terrain, ctx: CanvasRenderingContext2D, ripples: Point[]) {
  if (terrain !== 'port' && terrain !== 'valley') {
    // Keep fast projectiles legible against bright stone and windows.
    const shade = ctx.createLinearGradient(0, 0, WIDTH, 0)
    shade.addColorStop(0, '#07152b0c')
    shade.addColorStop(.5, terrain === 'hills' ? '#13162985' : terrain === 'strait' ? '#03254128' : '#06163136')
    shade.addColorStop(1, '#07152b0c')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, WIDTH, ctx.canvas.height)
    if (ripples.length) {
      const ground = ctx.getImageData(0, 0, WIDTH, ctx.canvas.height).data
      for (let i = ripples.length - 1; i >= 0; i--) {
        const { x, y } = ripples[i]
        const k = 4 * (y * WIDTH + x)
        if (ground[k] > 45 || ground[k + 2] < ground[k]) ripples.splice(i, 1)
      }
    }
  }
}

function* buildSection(terrain: Terrain, route: Route, top: number): Generator<void, Surface> {
  const map = document.createElement('canvas')
  map.width = WIDTH
  map.height = sectionHeight
  const ctx = map.getContext('2d')!
  const ripples: Point[] = [], lights: Point[] = []
  yield* paintGround(terrain, ctx, seeded(8723), ripples, top)
  yield
  route.paint(ctx, top, lights)
  shadeGround(terrain, ctx, ripples)
  return { map, lights: lights.filter(p => p.y >= 0 && p.y < sectionHeight), ripples }
}

function animate(ctx: CanvasRenderingContext2D, surface: Surface, time: number, offset: number, wrap = false) {
  for (const p of surface.ripples) {
    const y = wrap ? (p.y + offset) % HEIGHT : p.y + offset
    if (y < -1 || y >= VIEW) continue
    const wave = Math.sin(time * 2.8 + p.x + p.y * .1)
    if (wave < -.3) continue
    const x = p.x + Math.round(3 * Math.cos(time * 2 + p.y))
    ctx.fillStyle = wave > .94 ? '#77dacf96' : '#59bebf59'
    ctx.fillRect(x, y, 1 + Math.floor(3 * wave), 1)
    ctx.fillRect(x - 1, y + 1, 2, 1)
  }
  for (const p of surface.lights) {
    const y = wrap ? (p.y + offset) % HEIGHT : p.y + offset
    if (y < -3 || y > VIEW + 3 || Math.sin(time * 4 + p.y) < .35) continue
    ctx.fillStyle = '#ff802745'
    ctx.fillRect(p.x - 3, y - 3, 7, 7)
    ctx.fillStyle = '#ffd083'
    ctx.fillRect(p.x - 1, y - 1, 3, 2)
  }
}

const routes: Record<Stage['terrain'], Route> = { strait: istanbulArt, ...regionalRoutes }
let active: { route: Route; render: ReturnType<typeof sectionCache<Surface>> } | undefined

export function drawLandscape(ctx: CanvasRenderingContext2D, scroll: number, time: number, terrain: Terrain = 'port') {
  const route = terrain === 'port' ? undefined : terrain === 'valley' ? cappadociaRoute(routes.valley) : routes[terrain]
  ctx.save()
  ctx.imageSmoothingEnabled = false
  if (route) {
    landscape = undefined
    if (active?.route !== route) {
      active = { route, render: sectionCache(top => buildSection(terrain, route, top)) }
    }
    active.render(Math.floor(scroll), VIEW, (surface, offset) => {
      ctx.drawImage(surface.map, 0, offset)
      animate(ctx, surface, time, offset)
    })
    route.animate?.(ctx, time, scroll)
    ctx.restore()
    return route.label(scroll)
  }

  active = undefined
  landscape ??= buildPort()
  const offset = Math.floor(scroll) % HEIGHT
  ctx.drawImage(landscape.map, 0, offset - HEIGHT)
  if (offset < VIEW) ctx.drawImage(landscape.map, 0, offset)
  animate(ctx, landscape, time, offset, true)
  ctx.restore()
}
