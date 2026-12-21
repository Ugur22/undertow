import { type Combat, type Input, horizontal, vertical, lanceOffset, railHalfWidth, railPath, runPoint } from './combat.ts'

export type Pilot = { reaction?: number; noise?: number; seed?: number; evade?: boolean }

// The bot behind the balance tests and the dev playtest. It rethinks its heading every `reaction` ticks of 1/120 s.
export function autopilot({ reaction = 10, noise = 0, seed = 1, evade = true }: Pilot = {}) {
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  let dx = 0, dy = 0, frame = 0, next = 0
  return (game: Combat): Input => {
    if (frame === next) {
      next += noise ? Math.max(1, Math.round(reaction * (.7 + random() * .6))) : reaction
      const p = game.player
      const boss = game.enemies.find(e => e.kind === 'boss' && e.y > 0)
      // While Nightfall is shielded, the way to hurt him is to fly through his nearest safe uplink.
      const wire = boss?.armored && game.uplink?.links
        .filter(l => !l.cut && !game.linkArmed(l))
        .map(({ head, anchor }) => ({ x: head.x + (anchor.x - head.x) * (p.y - head.y) / (anchor.y - head.y) }))
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
      const run = boss?.run
      const target = wire || (run ? undefined : boss ?? game.enemies.filter(e => e.y > -10 && e.y < p.y - 35).sort((a, b) => b.y - a.y)[0])
      if (!evade) {
        const delta = (target?.x ?? 240) - p.x + (random() * 2 - 1) * noise
        dx = Math.abs(delta) > 17 ? Math.sign(delta) : 0
        dy = 0
      } else {
        const err = (random() * 2 - 1) * noise
        const pack = game.repairs[0] ?? game.pickups[0]
        const look = (reaction + 8) / 120
        // Water carries the jet and unguided rounds alike, so only the difference between them matters.
        const flow = game.drift(p.x, p.y)
        let best = -Infinity
        for (const [cx, cy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1], [Math.SQRT1_2, -Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2]]) {
          const nx = Math.max(32, Math.min(448, p.x + (cx * 330 / horizontal + flow.x) * look))
          const ny = Math.max(160, Math.min(585, p.y + (cy * 330 / vertical + flow.y) * look))
          let score = -Math.abs(ny - 520) * .08
          if (pack && (game.hp < 85 || 'kind' in pack && pack.kind === 'life')) score -= Math.hypot(nx - pack.x, ny - pack.y) * .45
          else if (target) score -= Math.abs(nx - (target.x + err)) * .24
          else score -= Math.abs(nx - 240) * .1
          for (const s of game.shots) {
            if (s.kind !== 'orb') continue
            const water = s.guidance ? 0 : game.drift(s.x, s.y).x
            for (const h of [.06, .15, .26]) {
              const px = Math.max(32, Math.min(448, p.x + (cx * 330 / horizontal + flow.x) * h))
              const py = Math.max(160, Math.min(585, p.y + (cy * 330 / vertical + flow.y) * h))
              const d = Math.hypot(px - (s.x + (s.vx + water) * h), py - (s.y + s.vy * h))
              if (d < 46) score -= (46 - d) * (s.guidance ? 22 : 15)
            }
          }
          for (const r of game.rails) {
            if (r.countdown > .75) continue
            const { x, y, ux, uy } = railPath(r)
            const rdx = nx * horizontal - x, rdy = ny * vertical - y
            const across = Math.abs(rdx * uy - rdy * ux)
            if (rdx * ux + rdy * uy > -20 && across < railHalfWidth + 28) {
              score -= (railHalfWidth + 28 - across) * (r.countdown < .35 ? 48 : 22)
            }
          }
          // Kestrel marks his run before he flies it: clear the next second of the path, not just where he is now.
          if (run) for (let i = 0; i < 12; i++) {
            const u = Math.max(0, Math.min(1, (Math.max(boss.age, run.at) + i * .09 - run.at) / run.time))
            const at = runPoint(run, u * u * (3 - 2 * u))
            const gap = Math.hypot((nx - at.x) * horizontal, (ny - at.y) * vertical)
            if (gap < 100) score -= (100 - gap) * 6
          }
          for (const e of game.enemies) {
            if (e.kind === 'lancer' && (e.windup > 0 || e.age >= e.nextVolley) && ny > e.y) {
              const ld = Math.abs(Math.abs(nx - e.x) - lanceOffset)
              if (ld < 24) score -= (24 - ld) * 30
            }
            const cd = Math.hypot(nx - e.x, ny - e.y)
            if (cd < 64) score -= (64 - cd) * 20
          }
          if (score > best) {
            best = score
            dx = cx
            dy = cy
          }
        }
      }
    }
    frame++
    const boss = game.enemies.find(e => e.kind === 'boss')
    if (evade && boss && boss.hp <= boss.maxHp * .5 && game.surgeReady) game.activateSurge()
    const horizon = evade && Boolean(boss && boss.hp <= boss.maxHp * .32 && game.horizonReady)
    return { dx, dy, fire: true, bomb: game.hp < 42 && !game.invincible && !game.bomb, horizon }
  }
}
