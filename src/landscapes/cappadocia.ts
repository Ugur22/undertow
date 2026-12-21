import { scrollSpeed, vertical, viewHeight, viewWidth } from '../combat'
import terrainUrl from './cappadocia.webp'
import { regionalCaption } from './regionalPlans'
import type { Route } from './renderer'

const speed = scrollSpeed * vertical
const terrain = new Image()
let loading: Promise<boolean> | undefined

export function loadCappadocia() {
  if (!loading) {
    terrain.src = terrainUrl
    loading = terrain.decode().then(() => true, () => false)
  }
  return loading
}

// World distance, cross-valley position, envelope radius and cloth design.
// The departure field is busiest. Smaller groups drift over later districts.
const flight = [
  [35, 146, 13, 2], [127, 461, 15, 1], [225, 96, 20, 0],
  [352, 371, 17, 3], [464, 526, 12, 2], [661, 220, 14, 1],
  [825, 426, 17, 0], [1185, 84, 13, 3], [1441, 481, 16, 2],
  [1748, 160, 12, 1], [2020, 438, 17, 3], [2361, 98, 14, 2],
  [2823, 458, 12, 0], [3150, 174, 16, 3], [3634, 490, 14, 1],
  [3991, 126, 15, 2], [4362, 412, 17, 0],
] as const

const fabrics = [
  ['#ae4b39', '#e9bb65'], ['#428b91', '#e2c785'],
  ['#c68c38', '#707a91'], ['#af5853', '#dbac78'],
]

function envelope(design: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 49
  canvas.height = 76
  const ctx = canvas.getContext('2d')!
  const colors = fabrics[design]
  // Project long vertical gores onto a rounded envelope that contracts
  // toward the burner. Stitch lines follow the same meridians as the cloth.
  for (let row = 0; row < 53; row++) {
    const u = row / 52
    const r = Math.max(3, 24 * Math.sqrt(1 - (2 * u - 1) ** 2) * (1 - .51 * u ** 2))
    for (let i = -Math.floor(r); i <= r; i++) {
      const v = i / r, angle = Math.asin(v)
      const gore = (angle / Math.PI + .5) * 10
      let stripe = Math.floor(gore) % 2
      if (design === 3 && row > 10 && row < 35) stripe = (Math.floor(gore) + Math.floor(row / 7)) % 2
      if (design === 2 && row > 33) stripe = 0
      ctx.fillStyle = colors[stripe]
      ctx.fillRect(24 + i, row + 1, 1, 1)
      const shade = .06 + .34 * Math.max(0, v) + .28 * u ** 3 + (gore % 1 < .12 ? .12 : 0)
      ctx.fillStyle = 'rgba(48,32,39,' + shade + ')'
      ctx.fillRect(24 + i, row + 1, 1, 1)
    }
  }
  ctx.fillStyle = '#ead6a1'
  ctx.fillRect(20, 2, 8, 2)
  ctx.fillStyle = '#574538'
  ctx.fillRect(20, 53, 9, 3)
  ctx.beginPath()
  ctx.moveTo(20.5, 55)
  ctx.lineTo(22.5, 64)
  ctx.lineTo(27.5, 64)
  ctx.lineTo(29, 55)
  ctx.strokeStyle = '#665446'
  ctx.stroke()
  ctx.fillRect(20, 64, 10, 7)
  ctx.fillStyle = '#bf9662'
  ctx.fillRect(21, 64, 8, 2)
  ctx.fillStyle = '#9c7852'
  ctx.fillRect(21, 67, 5, 3)
  return canvas
}

let balloons: HTMLCanvasElement[] | undefined
const paintedValley: Route = {
  label: scroll => regionalCaption('valley', scroll / speed),
  paint(ctx, top) {
    // The bottom row is the start of the mission. At the far end the last
    // bluff fades into the seeded steppe, which continues under the boss.
    const start = Math.max(0, terrain.height - top)
    const dest = Math.max(0, top - terrain.height)
    const rows = Math.min(ctx.canvas.height - dest, terrain.height - start)
    if (rows > 0) ctx.drawImage(terrain, 0, start, terrain.width, rows, 0, dest, viewWidth, rows)
  },
  animate(ctx, time, scroll) {
    for (const [d, x, radius, design] of flight) {
      const y = viewHeight + scroll - d
      if (y < -60 || y > viewHeight + 50) continue
      balloons ??= fabrics.map((_, i) => envelope(i))
      const drift = x + 12 * Math.sin(time * .16 + d)
      const lift = Math.round(3 * Math.sin(time * .43 + x))
      ctx.fillStyle = '#47384148'
      ctx.beginPath()
      ctx.ellipse(drift + radius * 1.45, y + radius * 1.8, radius * .79, radius * .48, -.25, 0, Math.PI * 2)
      ctx.fill()
      ctx.drawImage(balloons[design], Math.round(drift - radius), Math.round(y - radius * 1.3) + lift,
        2 * radius, Math.round(radius * 76 / 24))
    }
  },
}

export function cappadociaRoute(fallback: Route) {
  void loadCappadocia()
  return terrain.complete && terrain.naturalWidth > 0 ? paintedValley : fallback
}
