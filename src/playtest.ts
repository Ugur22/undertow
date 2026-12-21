import { type Combat, type Input } from './combat.ts'
import { autopilot, type Pilot } from './autopilot.ts'

// Fast-forward through the empty approach, so scenery and mission clock match a real arrival.
export function enterBoss(game: Combat) {
  while (!game.enemies.some(e => e.kind === 'boss')) {
    game.enemies.length = game.shots.length = game.rails.length = game.pickups.length = 0
    game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false })
  }
  game.events.length = 0
}

export function setPhase(game: Combat, phase: 1 | 2 | 3) {
  const boss = game.enemies.find(e => e.kind === 'boss')
  if (boss) boss.hp = Math.min(boss.hp, Math.floor(boss.maxHp * [1, .5, .25][phase - 1]))
}

type Hooks = {
  game: () => Combat
  start: (place: string, gear: { loadout?: string; bombs?: number }) => void
  frame: (dt: number) => void
  refresh: () => void
}

// Console API, dev builds only: playtest.boss('reef'), .phase(2), .freeze(), .advance(1.5), .fly(), .hold({ dx: 1 }).
export function createPlaytest({ game, start, frame, refresh }: Hooks) {
  let pilot: ReturnType<typeof autopilot> | undefined
  let held: Input | undefined
  let log: { t: number; phase: number; event: string; hp: number }[] = []
  let arrived = 0
  const phaseOf = () => (game().enemies.find(e => e.kind === 'boss')?.level ?? 0) + 1
  const api = {
    frozen: false,
    get input() { return held ?? pilot?.(game()) },
    boss(place: string, gear: { loadout?: string; bombs?: number } = {}) {
      start(place, gear)
      log = []
      enterBoss(game())
      arrived = game().time
      api.advance(0)
      return api.state()
    },
    phase(phase: 1 | 2 | 3) { setPhase(game(), phase) },
    freeze() { api.frozen = true },
    resume() { api.frozen = false },
    fly(options: Pilot | false = {}) {
      held = undefined
      pilot = options ? autopilot(options) : undefined
    },
    // Steer by hand: the same stick position is held until the next call.
    hold(input?: Partial<Input>) { held = input && { dx: 0, dy: 0, fire: true, bomb: false, ...input } },
    // Runs exactly this much game time at 60 fps, then stays frozen on the last frame.
    advance(seconds: number, until?: (game: Combat) => boolean) {
      api.frozen = true
      const frames = Math.round(seconds * 60)
      if (!frames) refresh()
      for (let i = 0; i < frames; i++) {
        if (until?.(game())) break
        frame(1 / 60)
      }
      return api.state()
    },
    record() {
      for (const { kind, value } of game().events) {
        if (kind === 'hurt' || kind === 'enrage' || kind === 'shatter' || kind === 'cut' || kind === 'rewind' || kind === 'revive') {
          log.push({ t: +(game().time - arrived).toFixed(2), phase: phaseOf(), event: value ? kind + value : kind, hp: game().hp })
        }
      }
    },
    state() {
      const { time, hp, status, player, shots, rails, enemies } = game()
      const boss = enemies.find(e => e.kind === 'boss')
      return {
        t: +(time - arrived).toFixed(2), status, hp, x: Math.round(player.x), y: Math.round(player.y), shots: shots.filter(s => s.kind === 'orb').length,
        rails: rails.length, escorts: enemies.length - Number(!!boss),
        boss: boss && { hp: boss.hp, max: boss.maxHp, phase: phaseOf(), x: Math.round(boss.x), y: Math.round(boss.y), armored: !!boss.armored },
      }
    },
    get log() { return log },
    get game() { return game() },
  }
  return api
}
export type Playtest = ReturnType<typeof createPlaytest>
