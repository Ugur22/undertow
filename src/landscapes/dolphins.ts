import { primitives } from './drawing'

// Side profiles, from the flukes toward the beak. Each row gives the
// distance along the spine and the upper and lower contours in pixels.
const profile = [
  [-24, 0, 2], [-17, -2, 2], [-9, -5, 4], [1, -7, 6],
  [9, -7, 6], [16, -5, 4], [19, -2, 2], [26, -1, 1],
]

export function dolphins(ctx: CanvasRenderingContext2D, time: number) {
  // The opening pod is already on screen. A second group swims past
  // Maiden's Tower, clear of the island and the ferry approaches.
  const opening = time < 8
  const elapsed = opening ? time + 1.6 : time - 62
  if (elapsed < 0 || elapsed > 10) return
  const { oval, box, line } = primitives(ctx)
  const direction = opening ? -1 : 1
  for (const [offset, lag, size] of [[0, 0, 1.14], [-46, .74, .95], [41, 1.27, .83]]) {
    const t = elapsed - lag
    if (t < 0 || t > 8.8) continue
    const phase = t * 2.65 + .85
    const crest = Math.max(0, Math.sin(phase))
    const x = opening ? 470 - 5 * t + 12 * Math.sin(t) : 138 + 12 * t + 8 * Math.sin(t)
    const y = 510 - t * 63
    const tail = Math.round(5 * Math.sin(phase * 2))
    ctx.save()
    ctx.translate(Math.round(x + offset), Math.round(y))
    ctx.scale(direction * size, size)
    // Foamy wakes split at the shoulders and break up behind the tail.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const d = (Math.floor(50 * t) + i * 4) % 56
        const dx = side * (6 + Math.round(.24 * d + 2 * Math.sin(i))) - Math.round(d * .19)
        ctx.globalAlpha = (1 - d / 56) * (.55 + crest * .4)
        box(dx, d - 6, 3, 2, '#cdfff5')
        box(dx + side * 3, d - 3, 2, 1, '#8bdfdc')
      }
    }
    ctx.globalAlpha = .46
    oval(4, 6, 9, 23, '#003c54')
    ctx.globalAlpha = .83 + crest * .17
    ctx.translate(0, -Math.round(9 * crest))
    ctx.rotate(-1.32 + crest * .57 - Math.cos(phase) * .17)
    const dark = '#102f46'
    // Forked flukes and the swept dorsal fin.
    for (let i = 0; i < 10; i++) {
      const dx = Math.round(i * .6)
      for (const side of [-1, 1]) box(-26 - dx, tail + Math.round(4 * crest) + i * side, 8 - dx, 2, dark)
      box(-3 - dx, -5 - i, 11 - i, 1, dark)
    }
    for (let i = 1; i < profile.length; i++) {
      const [left, a, b] = profile[i - 1]
      const [right, c, d] = profile[i]
      for (let u = left; u < right; u++) {
        const f = (u - left) / (right - left)
        const bend = Math.round(Math.max(0, -u / 24) ** 2 * tail + crest * u * u / 135)
        const top = Math.round(a + (c - a) * f) + bend
        const bottom = Math.round(b + (d - b) * f) + bend
        box(u, top, 1, bottom - top + 1, dark)
        box(u, top + 1, 1, bottom - top - 1, '#527f96')
        if (bottom - top > 6) {
          box(u, top + 2, 1, 2, '#87b9c7')
          box(u, bottom - 3, 1, 3, '#c0deda')
        }
      }
    }
    line(7, 3, -2, 12, dark, 2)
    line(8, 3, 2, 10, dark, 3)
    box(14, Math.round(crest * 1.5) - 1, 2, 2, dark)
    ctx.restore()
  }
}
