import type { CanvasKit } from '../cityscapes'
import { viewWidth as WIDTH } from '../combat'

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function primitives(ctx: CanvasRenderingContext2D) {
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

  return { box, line, oval }
}

export function marineArt({ box, line, oval, int }: Pick<CanvasKit, 'box' | 'line' | 'oval' | 'int'>,
  beacon: (x: number, y: number) => void) {
  const ink = '#081a2b'
  const dark = '#152c3c'
  const steel = '#34505c'
  const edge = '#5c7880'
  const pale = '#98aaa4'
  const rust = '#ad5935'
  const gold = '#e6a959'
  const shadow = '#04172e9c'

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
    // Bosphorus Bridge. Project both sides of the portals above the
    // roadway so the suspension cables read clearly from the flight camera.
    const towers = [104, 496]
    for (const x of towers) {
      box(x - 13, y + 31, 34, 46, shadow)
      box(x - 15, y + 28, 30, 14, dark)
      box(x - 13, y + 29, 26, 9, edge)
      box(x - 15, y - 9, 13, 42, dark)
      box(x - 13, y - 8, 9, 39, pale)
    }
    // Six lanes and a central divider.
    for (const lane of [5, 10, 20, 25]) {
      for (let x = 0; x < WIDTH; x += 12) box(x, y + lane, 5, 1, '#e8f2e4a6')
    }
    for (const side of [-1, 1]) {
      const deck = y + (side < 0 ? 0 : 30)
      for (let x = 0; x < WIDTH; x++) {
        const r = Math.abs(x - 300) / 196
        const rise = r <= 1 ? 7 + 82 * r * r : 89 - (r - 1) * 156
        const cable = deck - Math.round(rise)
        const u = x + side * 10
        if (x % 10 === 0) box(u, cable, 1, deck - cable, '#deeee7a8')
        box(u, cable, 1, 3, dark)
        box(u, cable, 1, 1, '#e8ded0')
      }
      for (const x of towers) {
        const u = x + side * 10
        box(u - 5, deck - 97, 11, 103, ink)
        box(u - 4, deck - 96, 8, 100, '#69818c')
        box(u - 4, deck - 96, 3, 100, '#c5d5ce')
        for (let dy = 12; dy < 95; dy += 18) box(u - 4, deck - dy, 8, 1, steel)
        if (side === 1) {
          for (const dy of [39, 83]) {
            line(u - 21, deck - dy - 30, u, deck - dy, dark, 6)
            line(u - 21, deck - dy - 30, u, deck - dy, '#a9c1c6', 3)
          }
        }
        beacon(u, deck - 97)
      }
    }
  }

  function maidenTower(y: number) {
    const x = 397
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
    for (let dx = -17; dx <= 17; dx += 4) box(x + dx, y - 48, 1, 6, pale)
    box(x - 19, y - 49, 39, 2, dark)
    oval(x, y - 67, 14, 10, steel)
    for (let dx = -11; dx <= 11; dx += 5) line(x, y - 80, x + dx, y - 69, edge)
    oval(x - 4, y - 70, 7, 5, edge)
    box(x - 1, y - 99, 2, 24, '#dfc294')
    box(x + 1, y - 99, 19, 11, '#b02729')
    oval(x + 7, y - 94, 3, 3, '#ffe4be')
    oval(x + 9, y - 94, 3, 3, '#b02729')
    box(x + 12, y - 95, 2, 2, '#ffe4be')
    beacon(x, y - 53)
  }

  return { crossing, maidenTower }
}
