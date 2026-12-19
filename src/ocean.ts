import type { Stage } from './campaign'
import { viewWidth as WIDTH, viewHeight as VIEW } from './combat'

const HEIGHT = 3072

interface Point {
  x: number
  y: number
}

type Terrain = Stage['terrain'] | 'port'
const landmarkRow = { strait: 2150, valley: 1840, reef: 1600, dunes: 1210, city: 665 }

export function landmarkPosition(stage: Stage, scroll: number) {
  return scroll + landmarkRow[stage.terrain] - HEIGHT
}

interface Landscape {
  terrain: Terrain
  map: HTMLCanvasElement
  lights: Point[]
  ripples: Point[]
}

let landscape: Landscape | undefined

function paintGround(terrain: Terrain, ctx: CanvasRenderingContext2D, random: () => number, ripples: Point[]) {
  // Sample a cylindrical noise field so even the longest swells wrap at the seam.
  const field = Float32Array.from({ length: 256 * 256 }, random)
  function noise(x: number, y: number, wavelength: number) {
    const mask = Math.min(256, HEIGHT / wavelength) - 1
    y /= wavelength
    const i = Math.floor(x)
    const j = Math.floor(y)
    const u = x - i
    const v = y - j
    const a = (j & mask) << 8
    const b = ((j + 1) & mask) << 8
    const l = i & 255
    const r = (i + 1) & 255
    return (field[a + l] * (1 - u) + field[a + r] * u) * (1 - v)
      + (field[b + l] * (1 - u) + field[b + r] * u) * v
  }

  const colors = terrain === 'city' ? [
    0x080f23, 0x0b132b, 0x0e1934, 0x12213e, 0x142747, 0x193152,
    0x1e385f, 0x224165, 0x284977, 0x2d5787, 0x316999, 0x4583a4,
  ] : terrain === 'reef' ? [
    0x063f56, 0x064c60, 0x095767, 0x09636f, 0x0d7279, 0x10817d,
    0x158e87, 0x199c8e, 0x25a898, 0x42b6a2, 0x69c7ae, 0x8dd3b8,
  ] : [
    0x062941, 0x063048, 0x06374f, 0x073f55, 0x06465c, 0x064e62,
    0x06576a, 0x076073, 0x096c7a, 0x107b83, 0x158b8d, 0x299e98,
  ]
  const pixels = ctx.createImageData(WIDTH, HEIGHT)
  const data = pixels.data
  const sand = terrain === 'valley'
    ? [0x493237, 0x57403e, 0x674b45, 0x73554b, 0x805f50, 0x906c55, 0xa68065, 0xbd9370, 0xcda783]
    : [0x48212a, 0x5b2b30, 0x70342e, 0x7e3a2f, 0x90412e, 0xa24e34, 0xb25a39, 0xc16e42, 0xd6834d]
  let k = 0
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const coast = Math.max(0, 1 - Math.min(x, WIDTH - x) / 150)
      const current = noise(x / 68, y, 96)
      if (terrain === 'valley' || terrain === 'dunes') {
        const wind = noise(x / 190, y, 192)
        const grit = noise(x / 5, y, 3)
        const band = x / 100 + y / 96 + wind * 3 + current * .6
        const ridge = terrain === 'dunes' ? band - Math.floor(band) : noise(x / 23 + wind * 8, y, 24)
        const shade = wind * 3 + current * 2 + ridge * 2 + grit + coast * 1.5
        const rgb = sand[Math.min(8, Math.floor(shade))]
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
      if (x > 132 && x < WIDTH - 132 && glint > .27 && random() < .08) ripples.push({ x, y })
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
  if (terrain !== 'reef' && terrain !== 'port') {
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

function buildLandscape(terrain: Terrain): Landscape {
  let seed = 8723
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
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

  function box(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }

  function line(x: number, y: number, x2: number, y2: number, color: string, size = 1) {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1)
    for (let i = 0; i <= n; i++) {
      box(Math.round(x + (x2 - x) * i / n), Math.round(y + (y2 - y) * i / n), size, size, color)
    }
  }

  function oval(x: number, y: number, w: number, h: number, color: string) {
    for (let dy = -h; dy <= h; dy++) {
      const dx = Math.round(w * Math.sqrt(1 - (dy / (h + .25)) ** 2))
      box(x - dx, y + dy, 2 * dx + 1, 1, color)
    }
  }

  paintGround(terrain, ctx, random, ripples)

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

  function crossing(y: number, night = false) {
    box(0, y + 38, WIDTH, 26, shadow)
    box(0, y, WIDTH, 31, ink)
    box(0, y + 2, WIDTH, 26, night ? '#16263f' : steel)
    for (const offset of [2, 15, 27]) box(0, y + offset, WIDTH, 1, night ? '#d09558' : pale)
    for (let x = 0; x < WIDTH; x += 16) {
      for (const lane of [8, 21]) {
        box(x, y + lane, 7, 1, edge)
        if (int(5)) continue
        box(x, y + lane - 4, 8, 4, ink)
        box(x, y + lane - 4, 7, 2, [gold, edge, rust, pale][int(4)])
      }
    }
    if (night) {
      for (let x = 138; x < WIDTH - 120; x += 36) {
        beacon(x, y + 2)
        beacon(x, y + 27)
      }
      return
    }
    for (const x of [104, 496]) {
      box(x - 9, y - 10, 18, 54, dark)
      box(x - 6, y - 12, 12, 54, edge)
      box(x - 4, y - 12, 8, 54, steel)
      beacon(x, y - 10)
      beacon(x, y + 39)
    }
    for (const side of [-1, 1]) {
      for (let x = 0; x < WIDTH; x++) {
        const d = Math.min(1, Math.abs(Math.abs(x - 300) - 196) / 160)
        const height = Math.round(34 * (1 - d) ** 2)
        const top = y + 15 + side * (16 + height)
        if (x % 12 === 0) box(x, top, 1, -side * height, '#86b1bc99')
        box(x, top, 1, 2, '#b24931')
        box(x, top, 1, 1, '#e28954')
      }
    }
  }

  function waterfront(night: boolean) {
    const w = night ? 131 : 86
    box(0, 0, w, HEIGHT, night ? '#101527' : '#33453e')
    box(w - 6, 0, 6, HEIGHT, dark)
    box(w - 2, 0, 2, HEIGHT, night ? '#4c86a5' : pale)
    for (let y = 0; y < HEIGHT; y += 128) {
      const quay = w + int(29)
      box(w, y + 13, quay - w, 80, night ? '#192440' : steel)
      box(w, y + 13, quay - w, 2, edge)
      if (!night && int(4) === 0) tug(quay + 20, y + 56)
      if ((y / 128 + Number(east) * 3) % 6 === 1) {
        for (let i = 0; i < 74; i++) {
          const x = int(w - 12), row = y + 10 + int(105)
          oval(x, row, 8, 8, night ? '#103042' : '#486249')
          oval(x - 2, row - 3, 5, 4, night ? '#1d404a' : '#637b4e')
        }
        for (let x = 0; x < w; x += 16) {
          line(x, y + 6, x, y + 119, night ? '#172139' : '#86715d', 4)
          if (night) box(x, y + 55, 2, 2, gold)
        }
        oval(37, y + 57, 28, 29, night ? '#775949' : '#ae997b')
        oval(37, y + 57, 23, 24, '#234958')
        oval(37, y + 57, 17, 18, night ? '#21557a' : '#457e82')
        oval(37, y + 57, 5, 6, pale)
        continue
      }
      for (let x = 1; x < w - 10; x += night ? 40 : 25) {
        if (night) {
          box(x, y, 1, 128, '#a2734f')
          box(x + 2, y, 1, 128, '#624048')
          box(x, y + 1, 40, 1, '#a2734f')
          for (let j = 0; j < 128; j += 8) if (int(3)) box(x, y + j, 2, 3, '#ffc477')
        }
        for (let row = y + 9; row < y + 123; row += night ? 40 : 23) {
          const size = night ? 27 : 17
          const left = x + 5
          if (!night && int(4) === 0) {
            for (let j = 0; j < 7; j++) {
              const tx = left + int(16), ty = row + int(14)
              oval(tx + 2, ty + 2, 5, 6, '#142d31')
              oval(tx, ty, 4, 5, '#54745a')
            }
            continue
          }
          const depth = night ? 4 + int(16) : 5
          box(left + 3, row + depth, size + 3, size + 3, '#020d2099')
          box(left, row, size, size + depth, night ? '#090f23' : '#473639')
          if (night) {
            for (let dy = 0; dy < depth; dy += 3) {
              for (let dx = 2; dx < size; dx += 4) {
                if (int(2)) box(left + dx, row + size + dy, 2, 1, int(3) ? '#c29a6c' : '#75bbd7')
              }
            }
            box(left, row, size, size, '#365076')
            box(left + 1, row + 1, size - 2, size - 2, '#1e2b47')
            box(left + 5, row + 6, 13, 14, '#0f1c34')
            box(left + 6, row + 5, 11, 12, '#324565')
            if (!int(6)) beacon(left + 11, row + 9)
          } else {
            box(left, row + 2, size, size + 1, '#bdac8f')
            box(left, row, size, size, ['#935444','#6c4140','#94614b'][int(3)])
            box(left, row, size, 8, '#b77456')
            box(left, row + 7, size, 1, '#d1906b')
            box(left + 3, row + 2, 3, 5, '#625456')
          }
        }
      }
    }
  }

  function maidenTower(y: number) {
    const x = 181
    oval(x + 6, y + 28, 63, 30, shadow)
    oval(x, y + 22, 61, 26, '#43848b')
    oval(x, y + 22, 58, 24, dark)
    oval(x, y + 18, 57, 22, '#bda584')
    line(x - 53, y + 19, x + 47, y + 19, '#736053', 7)
    for (const [dx, dy, w] of [[-45, -5, 65], [-14, 4, 48]]) {
      box(x + dx, y + dy, w, 23, '#4f3733')
      box(x + dx, y + dy, w - 3, 21, '#d7bc94')
      for (let i = 3; i < w - 6; i += 7) box(x + dx + i, y + dy + 12, 3, 7, dark)
      box(x + dx - 2, y + dy - 1, w + 3, 11, '#873f30')
      box(x + dx - 2, y + dy - 3, w + 3, 5, '#be6e45')
      box(x + dx, y + dy, w, 1, '#e1965f')
    }
    box(x - 14, y - 46, 28, 60, '#80574a')
    box(x - 13, y - 46, 21, 59, '#e3ceaa')
    for (const dy of [-34, -18, -2]) {
      box(x - 14, y + dy, 28, 2, '#b79a71')
      for (const dx of [-9, -2, 8]) box(x + dx, y + dy + 5, 4, 7, dark)
    }
    box(x - 18, y - 46, 36, 7, dark)
    box(x - 16, y - 62, 32, 18, '#e4c291')
    for (let i = -13; i < 13; i += 6) box(x + i, y - 59, 4, 12, steel)
    oval(x, y - 62, 20, 5, dark)
    oval(x, y - 67, 14, 10, steel)
    oval(x - 4, y - 70, 7, 5, edge)
    box(x - 1, y - 99, 2, 24, '#dfc294')
    box(x + 1, y - 99, 19, 11, '#b02729')
    oval(x + 7, y - 94, 3, 3, '#ffe4be')
    oval(x + 9, y - 94, 3, 3, '#b02729')
    box(x + 12, y - 95, 2, 2, '#ffe4be')
    beacon(x, y - 53)
  }

  function uchisar(y: number) {
    for (let i = 0; i < 54; i++) {
      const x = 413 + int(184), row = y + 14 + int(98)
      const w = 9 + int(14)
      box(x + 3, row + 4, w, 15, '#40293899')
      box(x, row, w, 14, '#9d624c')
      box(x, row, w, 8, int(3) ? '#d9ac79' : '#ba7850')
      box(x + 3, row + 9, 3, 5, '#5e3d3a')
    }
    for (const [x, base, height, radius] of [[521, 14, 105, 61], [475, 26, 142, 49], [443, 48, 77, 52], [507, 56, 90, 47]]) {
      oval(x + 12, y + base + 9, radius, 14, '#47243273')
      for (let dx = -radius; dx <= radius; dx++) {
        const f = dx / radius
        const ridge = Math.sin(dx * .38) * .12 + Math.cos(dx * .09) * .13
        const h = Math.round(height * (1 - .84 * f ** 2 + ridge * .32) + int(4))
        const top = y + base - h
        const shade = Math.min(4, Math.max(0, Math.floor(2.4 - f * 2 + ridge * 6)))
        box(x + dx, top, 1, h + Math.round(6 * (1 - f * f)), ['#643e39','#815044','#a57354','#bd9067','#d6ab7b'][shade])
        box(x + dx, top, 1, 5 + int(5), '#e9c28c')
        for (let j = 0; j < h / 5; j++) box(x + dx, top + int(h), 1, 2, '#54293444')
      }
      for (let i = 0; i < height / 7; i++) {
        const dx = int(radius) - Math.floor(radius / 2)
        const row = y + base - 10 - int(height * .63)
        box(x + dx, row, 5, 7, '#c19368')
        box(x + dx, row, 5, 5, '#482f32')
        box(x + dx + 1, row - 1, 3, 2, '#482f32')
      }
    }
  }

  function duden(y: number) {
    for (let x = 0; x < 166; x++) {
      const rim = y - 42 + Math.round(9 * Math.sin(x / 34) - (x / 20) ** 2) + int(6)
      const foot = rim + 81 + int(10)
      box(x, foot, 1, 11, '#78b5a7')
      box(x, rim, 1, foot - rim, ['#856052','#684f47','#967457','#624c48'][int(4)])
      box(x, rim, 1, 9 + int(12), '#c3a576')
      box(x, rim - 98, 1, 99, '#345847')
      for (let i = 0; i < 9; i++) box(x, rim + int(82), 1, int(8), '#412f3944')
    }
    for (let i = 0; i < 230; i++) {
      const x = int(170)
      oval(x, y - 64 - int(100) - Math.floor((x / 20) ** 2), 4 + int(9), 6 + int(4), ['#254436','#41674b','#617b4e'][int(3)])
    }
    for (let j = -169; j < -34; j++) {
      const x = 79 + Math.round(16 * Math.sin(j * .044) - Math.max(0, -j - 95) ** 2 / 42)
      box(x - 27, y + j, 54, 1, '#498b82')
      box(x - 20, y + j, 38, 1, '#5cad9e')
      for (let i = 0; i < 6; i++) box(x - 25 + int(43), y + j, 2 + int(5), 1, '#b8e4d633')
    }
    for (let i = 0; i < 62; i++) {
      const x = 35 + i, top = y - 38 - int(7)
      const w = 72 + int(19)
      box(x, top, 1, w, ['#81beb7','#9ad6c9','#c5e0cb','#6ba5ae'][int(4)])
      box(x, top, 1, int(23), '#d9e8d2')
      if (i % 6 === 0) box(x, top + 23, 1, int(40), '#528c9c')
      oval(x + int(26) - 13, y + 39 + int(19), 10, 7, '#abdace99')
    }
    for (let i = 0; i < 120; i++) box(22 + int(97), y + 44 + int(40), 2 + int(7), 1, '#d7f0e2aa')
  }

  function burdah(y: number) {
    for (let x = 373; x < 600; x++) {
      const f = (x - 479) / 109
      const top = y - Math.round(88 - 39 * f * f + 6 * Math.sin(f * 9)) + int(4)
      const opening = Math.max(0, 1 - (f * 1.53) ** 2)
      const base = y + 53 - Math.round(109 * Math.sqrt(opening)) + int(5) - Math.round(Math.sin(x * .13) * 5)
      const face = ['#7d302a','#9a402e','#ae4f32','#c06038'][Math.floor(1.3 + Math.sin(x / 8) * 1.2 + random())]
      box(x, y + 49 - Math.round(25 * (1 - f * f)), 1, 20 + int(9), '#401a2c77')
      box(x, top, 1, base - top, face)
      box(x, top, 1, 10 + int(4), '#df884c')
      box(x, base - 11, 1, 11, '#5d2427')
      for (let j = top + 15; j < base - 10; j += 6) box(x, j, 1, 2, '#51242c55')
      for (let j = 0; j < 20; j++) box(x, top + int(base - top), 1, 1, int(2) ? '#f5aa5e88' : '#54243466')
    }
  }

  function palm(y: number) {
    const cx = 300
    const shore: [number, number, number][] = []
    for (let i = -155; i <= 155; i++) {
      if (Math.abs(Math.abs(i) - 83) < 4) continue
      const a = i * Math.PI / 180
      shore.push([cx + Math.round(142 * Math.sin(a)), y - Math.round(142 * Math.cos(a)), 8])
    }
    for (let i = 0; i < 8; i++) {
      const length = Math.round(111 * Math.sin(.56 + i * .30))
      for (const side of [-1, 1]) {
        for (let u = length; u >= 0; u--) {
          const row = y - 90 + 22 * i - Math.round(24 * Math.sin(u / length * 2.25))
          const x = cx + side * u
          shore.push([x, row, 5])
        }
      }
    }
    for (let j = -120; j < 189; j++) shore.push([cx, y + j, 11])
    for (const [extra, color] of [[3, '#194d68'], [1, '#9b7856'], [0, '#263546']] as const) {
      for (const [x, row, r] of shore) oval(x, row, r + extra, r + extra, color)
    }
    for (const [i, [x, row, r]] of shore.entries()) {
      if (i % 5 || r === 11) continue
      box(x, row - 3, 2, 2, int(4) ? '#e5b16b' : '#7fbcd5')
      box(x, row + 2, 2, 2, '#ab7b50')
    }
    for (const side of [-1, 1]) {
      line(cx + side * 4, y - 124, cx + side * 4, y + 190, '#d9a262')
      for (let j = -119; j < 186; j += 7) box(cx + side * 8, y + j, 2, 3, '#ffcb79')
    }
    for (const dx of [-25, -13, 0, 13, 25]) {
      box(cx + dx - 5, y - 153, 11, 21, '#9d634d')
      box(cx + dx - 4, y - 154, 9, 14, '#ecad6e')
      beacon(cx + dx, y - 153)
    }
  }

  function balloon(x: number, y: number) {
    oval(x + 19, y + 49, 21, 19, '#2b183b55')
    box(x - 4, y + 27, 9, 8, '#603c37')
    line(x - 10, y + 12, x - 4, y + 27, dark)
    line(x + 10, y + 12, x + 4, y + 27, dark)
    const cloth = int(2) ? '#ad5140' : '#376579'
    for (let j = -21; j <= 22; j++) {
      const r = Math.round(22 * Math.sqrt(1 - (j / 23) ** 2))
      box(x - r, y + j, r * 2, 1, cloth)
      for (const f of [-.85, -.2, .5]) box(x + Math.round(f * r), y + j, Math.ceil(r * .33), 1, '#e0b277')
      box(x + Math.round(r * .42), y + j, Math.ceil(r * .58), 1, '#39213955')
      if (j > 9) box(x - r, y + j, 2 * r, 1, '#39213944')
    }
    oval(x - 6, y - 14, 6, 3, '#fff0bd66')
  }

  function rocks(valley: boolean) {
    const shades = valley
      ? ['#47303a', '#65413d', '#815242', '#9c6a50', '#b57c58', '#d2a06c', '#ecc48c']
      : ['#3d1c2a', '#56242a', '#702e2b', '#8e392a', '#a94b2c', '#c26034', '#e18349']
    for (let y = 110; y < HEIGHT - 70; y += valley ? 25 + int(43) : 55 + int(83)) {
      if (east && !valley && Math.abs(y - landmarkRow.dunes) < 121) continue
      const x = int(117)
      const r = valley ? 11 + int(18) : 28 + int(44)
      const height = valley ? 30 + int(32) : 22 + int(26)
      const cut = random() * 8
      const taper = valley ? .84 : .24 + random() * .28
      for (let dx = -r; dx <= r; dx++) {
        const a = dx / r
        const flank = Math.sqrt(1 - a * a)
        const ridge = Math.sin(a * 12 + cut) * .14 + Math.cos(a * 27) * .08 + random() * .09
        const depth = Math.round(r * flank * (.51 + ridge))
        const rise = Math.round(height * Math.min(1, (1 - Math.abs(a)) / taper) * (.93 + ridge * .36))
        const top = y - rise - Math.round(depth * .8)
        const face = y - rise + Math.round(depth * (valley ? .05 : .69))
        box(x + dx + 9, y - depth + 12, 1, depth * 2, '#35192d6b')
        for (let j = top; j <= y + depth; j++) {
          const strata = Math.sin((j - depth) * .71) * .45
          const light = j < face ? 4.7 + ridge * 3 : 2.4 - a * 2 + ridge * 5 + strata
          const tone = Math.max(0, Math.min(6, Math.floor(light + random() * 1.4)))
          box(x + dx, j, 1, 1, shades[tone])
        }
      }
      if (valley) {
        oval(x, y - height, 7, 5, '#68423b')
        oval(x - 1, y - height - 2, 6, 3, '#be8961')
      }
    }
  }

  if (terrain === 'valley' || terrain === 'dunes') {
    for (const right of [false, true]) bank(right, () => rocks(terrain === 'valley'))
    if (terrain === 'valley') {
      for (let y = 96; y < HEIGHT; y += 320) {
        const x = y % 640 === 96 ? 149 : 468
        if (Math.abs(y - landmarkRow.valley) > 170) balloon(x, y)
        if (x === 149) balloon(x - 64, y + 71)
      }
      uchisar(landmarkRow.valley)
    } else {
      burdah(landmarkRow.dunes)
    }
  } else if (terrain === 'strait' || terrain === 'city') {
    const night = terrain === 'city'
    for (const right of [false, true]) bank(right, () => waterfront(night))
    east = false
    for (const y of night ? [310, 1060, 1760, 2610] : [335, 1550, 2730]) crossing(y, night)
    if (night) palm(landmarkRow.city)
    else {
      for (let y = 150; y < HEIGHT; y += 470) tug(267 + int(123), y)
      maidenTower(landmarkRow.strait)
    }
  } else if (terrain === 'reef') {
    for (let i = 0; i < 20; i++) {
      const x = i % 2 ? 100 + int(100) : 400 + int(100)
      const y = 80 + i * 150
      oval(x + 5, y + 5, 8, 20, shadow)
      oval(x, y, 6, 19, '#cac6a2')
      oval(x, y, 4, 16, steel)
      line(x, y - 18, x, y + 14, ink)
      for (let j = 0; j < 28; j++) box(x + 1, y - 17 + j, Math.floor(j * .48), 1, j > 21 ? '#bc6848' : '#e2d9bd')
      line(x - 2, y - 12, x - 11, y + 6, pale, 2)
    }
    duden(landmarkRow.reef)
  } else {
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
  }
  return { terrain, map, lights, ripples }
}

export function drawLandscape(ctx: CanvasRenderingContext2D, scroll: number, time: number, terrain: Terrain = 'port'): void {
  if (landscape?.terrain !== terrain) landscape = buildLandscape(terrain)
  const offset = Math.floor(scroll) % HEIGHT
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(landscape.map, 0, offset - HEIGHT)
  if (offset < VIEW) ctx.drawImage(landscape.map, 0, offset)
  for (const p of landscape.ripples) {
    const y = (p.y + offset) % HEIGHT
    if (y >= VIEW) continue
    const wave = Math.sin(time * 2.8 + p.x + p.y * .1)
    if (wave < -.3) continue
    const x = p.x + Math.round(3 * Math.cos(time * 2 + p.y))
    ctx.fillStyle = wave > .94 ? '#77dacf96' : '#59bebf59'
    ctx.fillRect(x, y, 1 + Math.floor(3 * wave), 1)
    ctx.fillRect(x - 1, y + 1, 2, 1)
  }
  for (const p of landscape.lights) {
    const y = (p.y + offset) % HEIGHT
    if (y > VIEW + 3 || Math.sin(time * 4 + p.y) < .35) continue
    ctx.fillStyle = '#ff802745'
    ctx.fillRect(p.x - 3, y - 3, 7, 7)
    ctx.fillStyle = '#ffd083'
    ctx.fillRect(p.x - 1, y - 1, 3, 2)
  }
  ctx.restore()
}
