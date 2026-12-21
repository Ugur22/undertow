import assert from 'node:assert/strict'
import test from 'node:test'
import { Combat, gateRow, laneX, columnRow, columnSites, runAim, runHeading, runPoint, perchY, waterline, bandSplit, currentSpeed, horizonBossDamage, horizonDuration, horizontal, lanceOffset, railHalfWidth, railPath, vertical } from './src/combat.ts'
import { autopilot } from './src/autopilot.ts'
import { phasePanel } from './src/hud.ts'
import { enterBoss, setPhase } from './src/playtest.ts'
import { JetAttitude, jetBodyPoint, jetWingPoint } from './src/jetMotion.ts'
import {
  buySupply, sellSupply, supplies, equipment, outfit, price, readPilot, sell, settle,
  slots, stages, isStowed, toggleStow, flightRack, tradeCandidate, trade,
} from './src/campaign.ts'

const tick = game => game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false })

test('equal time steering horizontally, vertically or diagonally covers the same screen distance', () => {
  const distance = (dx, dy) => {
    const game = new Combat('slug')
    const { x, y } = game.player
    for (let i = 0; i < 48; i++) game.step(1 / 120, { dx, dy, fire: false, bomb: false })
    return Math.hypot((game.player.x - x) * 600 / 480, (game.player.y - y) * 480 / 640)
  }
  const across = distance(1, 0)
  assert.ok(across > 0)
  assert.ok(Math.abs(distance(0, -1) - across) < .01)
  assert.ok(Math.abs(distance(Math.SQRT1_2, -Math.SQRT1_2) - across) < .01)
})

const fire = game => game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })

const bolts = game => game.shots.filter(s => s.kind === 'droneBolt')

test('Wingman Drones fly on both flanks, fire independently and converge on a distant threat', () => {
  const game = new Combat('drones')
  tick(game)
  assert.equal(bolts(game).length, 0)
  const target = opponent('lancer')
  game.enemies.push(target)
  tick(game)
  const [left, right] = bolts(game)
  assert.ok(left.x < game.player.x && left.vx > 0)
  assert.ok(right.x > game.player.x && right.vx < 0)
  assert.equal(game.shots.length, 2)
  for (let i = 0; i < 80; i++) tick(game)
  assert.ok(target.hp <= 98)
  assert.equal(game.cannonMount, 'wing')
  fire(game)
  assert.equal(game.shots.filter(s => s.kind === 'slug').length, 2)
})

test('Wingman Drones add twelve shots per second alongside the twin cannons', () => {
  const game = new Combat('drones')
  const target = opponent('lancer')
  game.enemies.push(target)
  for (let frame = 0; frame < 120; frame++) fire(game)
  const hp = target.hp
  for (let frame = 0; frame < 120; frame++) fire(game)
  assert.equal(hp - target.hp, 32)
})

test('banking steers both drones without bending shots already in flight', () => {
  for (const dx of [-1, 1]) {
    const game = new Combat('drones')
    const steer = dx => game.step(1 / 120, { dx, dy: 0, fire: true, bomb: false })
    for (let i = 0; i < 21; i++) steer(dx)
    const pair = bolts(game).slice(-2)
    assert.ok(pair.every(s => dx * s.vx > 0 && s.vy < 0))
    const velocities = pair.map(s => s.vx)
    for (let i = 0; i < 20; i++) steer(-dx)
    assert.deepEqual(pair.map(s => s.vx), velocities)
    assert.ok(bolts(game).slice(-2).every(s => dx * s.vx < 0))
    for (let i = 0; i < 150; i++) steer(-dx)
    assert.ok(game.drones.every(d => d.x >= 10 && d.x <= 470))
  }
})

test('each drone bolt intercepts just one guided missile, leaving regular rounds intact', () => {
  for (const reverse of [false, true]) {
    const game = new Combat('slug')
    const shot = { x: 220, y: 120, vx: 0, vy: 0 }
    const missile = { ...shot, kind: 'orb', weapon: 'missile', guidance: 0 }
    game.shots = [{ ...shot, kind: 'droneBolt' }, missile, { ...missile }, { ...shot, kind: 'orb', weapon: 'bullet' }]
    if (reverse) game.shots.reverse()
    tick(game)
    assert.equal(game.events.filter(e => e.kind === 'intercept').length, 1)
    assert.deepEqual(game.shots.map(s => s.weapon).sort(), ['bullet', 'missile'])
    assert.equal(game.credits, 0)
  }
})

test('switching weapons and Laser Surge dismiss the escort until it is active again', () => {
  const game = new Combat('drones')
  assert.equal(game.drones.length, 2)
  game.loadout = 'slug'
  fire(game)
  assert.equal(game.drones.length, 0)
  game.loadout = 'drones'
  assert.ok(game.activateSurge())
  fire(game)
  assert.equal(game.drones.length, 0)
  assert.equal(bolts(game).length, 0)
  for (let i = 0; i < 1200; i++) tick(game)
  assert.equal(game.drones.length, 2)
})

const missiles = game => game.shots.filter(s => s.kind === 'swarm')

test('Swarm paints five distinct targets ahead and launches from both wings every second', () => {
  const game = new Combat('swarm')
  const targets = [40, 100, 160, 320, 400].map(x => opponent('lancer', x))
  const behind = { ...opponent('lancer'), y: 610 }
  game.enemies = [...targets, behind]
  assert.equal(game.cannonMount, 'inner')
  for (let frame = 0; frame < 119; frame++) {
    fire(game)
    assert.equal(game.swarmLocks.length, 1 + Math.floor(frame / 24))
    assert.ok(!game.swarmLocks.includes(behind))
    assert.equal(missiles(game).length, 0)
  }
  assert.equal(new Set(game.swarmLocks).size, 5)
  fire(game)
  const volley = missiles(game)
  assert.equal(volley.length, 5)
  assert.deepEqual(volley.map(s => s.target), targets)
  assert.ok(volley.some(s => s.x < game.player.x && s.vx < 0))
  assert.ok(volley.some(s => s.x > game.player.x && s.vx > 0))
  assert.ok(game.shots.some(s => s.kind === 'slug'))
  for (let i = 0; i < 119; i++) fire(game)
  assert.deepEqual(targets.map(e => e.hp), [97, 97, 97, 97, 97])
  assert.equal(behind.hp, 100)
  assert.equal(missiles(game).length, 0)
  fire(game)
  assert.equal(missiles(game).length, 5)
})

test('Swarm stacks five locks on a moving boss and curves in from the far edge', () => {
  const game = new Combat('swarm')
  game.player.x = 26
  game.player.y = 598
  const boss = opponent('boss')
  game.enemies.push(boss)
  for (let i = 0; i < 120; i++) fire(game)
  const volley = missiles(game)
  assert.equal(volley.length, 5)
  assert.ok(volley.every(s => s.target === boss))
  const left = volley[0]
  assert.ok(left.vx < 0)
  game.loadout = 'slug'
  for (let i = 0; i < 32; i++) tick(game)
  assert.ok(left.vx > 0)
  for (let i = 0; i < 120; i++) tick(game)
  assert.equal(boss.hp, 85)
  assert.equal(missiles(game).length, 0)
})

test('Swarm redistributes locks as targets appear and redirects orphaned missiles', () => {
  const game = new Combat('swarm')
  const left = opponent('lancer', 60), right = opponent('lancer', 410)
  game.enemies = [left]
  for (let i = 0; i < 110; i++) fire(game)
  assert.ok(game.swarmLocks.every(e => e === left))
  game.enemies.push(right)
  for (let i = 0; i < 10; i++) fire(game)
  assert.equal(missiles(game).filter(s => s.target === right).length, 3)
  left.hp = 0
  tick(game)
  assert.ok(missiles(game).every(s => s.target === right))
  for (let i = 0; i < 120; i++) tick(game)
  assert.equal(right.hp, 85)
})

test('Swarm never fires blind and loses partial locks on release, switching or Surge', () => {
  for (const action of ['release', 'switch', 'surge', 'no targets']) {
    const game = new Combat('swarm')
    game.enemies = [opponent('lancer', 50)]
    for (let i = 0; i < 119; i++) fire(game)
    if (action === 'switch') game.loadout = 'slug'
    if (action === 'surge') game.activateSurge()
    if (action === 'no targets') game.enemies.length = 0
    if (action === 'release') tick(game)
    else fire(game)
    assert.equal(game.swarmLocks.length, 0)
    assert.equal(missiles(game).length, 0)
  }
})

const trigger = game => game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false, horizon: true })

test('Event Horizon is a permanent unlock with one activation per flight, independent of guns and nukes', () => {
  for (const run of ['campaign', 'arcade']) {
    const pilot = readPilot(run)
    const stage = run === 'campaign' ? stages[0] : undefined
    const fresh = new Combat('slug', stage, pilot)
    trigger(fresh)
    assert.equal(fresh.well, undefined)
    assert.ok(!slots.includes('horizon'))
    pilot.bank = supplies.horizon[run] - 1
    assert.equal(buySupply(pilot, run, 'horizon'), false)
    pilot.bank++
    assert.ok(buySupply(pilot, run, 'horizon'))
    assert.equal(pilot.bank, 0)
    pilot.bank = 5000
    assert.equal(buySupply(pilot, run, 'horizon'), false)
    assert.equal(pilot.bank, 5000)
    const saved = readPilot(run, JSON.stringify(pilot))
    const game = new Combat('slug', stage, saved)
    trigger(game)
    assert.ok(game.well)
    assert.equal(game.loadout, 'slug')
    assert.equal(game.bombs, pilot.bombs)
    game.loadout = 'swarm'
    let collapses = 0
    for (let i = 0; i < horizonDuration * 120 + 100; i++) {
      trigger(game)
      collapses += game.events.filter(e => e.kind === 'collapse').length
    }
    assert.equal(collapses, 1)
    assert.equal(game.well, undefined)
    assert.equal(game.horizonReady, false)
    assert.equal(new Combat('slug', stage, saved).horizonReady, true)
  }
})

test('the vortex swallows distant enemies and hostile shots but leaves player, repairs and friendly rounds alone', () => {
  const pilot = { ...readPilot('campaign'), horizon: true }
  const game = new Combat('slug', stages[0], pilot)
  const turret = { ...opponent('turret', 456), y: 545 }
  const orb = { kind: 'orb', x: 23, y: 25, vx: -110, vy: -200, guidance: .3 }
  const slug = { kind: 'slug', x: 55, y: 450, vx: 0, vy: -100 }
  game.enemies.push(turret)
  game.shots.push(orb, slug)
  game.repairs.push({x: 235, y: 170})
  const distance = p => Math.hypot((p.x - 240) * horizontal, (p.y - 280) * vertical)
  const start = [distance(turret), distance(orb)]
  trigger(game)
  for (let i = 0; i < 40; i++) tick(game)
  assert.ok(distance(turret) < start[0] - 50)
  assert.ok(distance(orb) < start[1] - 80)
  for (let i = 0; i < 150; i++) tick(game)
  assert.equal(game.enemies.length, 0)
  assert.deepEqual(game.shots, [slug])
  assert.equal(slug.x, 55)
  assert.equal(game.credits, 4)
  assert.equal(game.repairs[0].x, 235)
  assert.deepEqual(game.player, { x: 240, y: 536 })
})

test('bosses resist the pull and take one collapse hit, with no rails hanging over the player', () => {
  const game = new Combat('slug', undefined, { ...readPilot('campaign'), horizon: true })
  const boss = { ...opponent('boss'), hp: 200, maxHp: 550 }
  game.enemies.push(boss)
  tick(game)
  assert.ok(game.rails.length)
  trigger(game)
  for (let i = 1; i < horizonDuration * 120 - 1; i++) tick(game)
  assert.equal(game.rails.length, 0)
  assert.equal(boss.hp, 200)
  tick(game)
  assert.equal(boss.hp, 200 - horizonBossDamage)
  assert.equal(game.well, undefined)
  assert.equal(game.hp, 100)
})

test('legacy Horizon ownership migrates out of slot nine without losing credits or guns', () => {
  const pilot = readPilot('campaign', JSON.stringify({
    bank: 700, best: 96, equipped: 'horizon', owned: ['slug', 'horizon', 'spread'], cleared: 4,
  }))
  assert.deepEqual(pilot, { bank: 700, best: 96, equipped: 'slug', owned: ['slug', 'spread'], cleared: 4, bombs: 0, repair: false, shield: false, horizon: true })
  assert.deepEqual(readPilot('campaign', JSON.stringify(pilot)), pilot)
})

test('nukes cost credits, cap at five and stay spent across saves, losses and aborts', () => {
  for (const run of ['campaign', 'arcade']) {
    const pilot = readPilot(run)
    pilot.bombs = 0
    const cost = supplies.bomb[run]
    assert.equal(buySupply(pilot, run, 'bomb'), false)
    pilot.bank = cost * 6
    for (let i = 0; i < 5; i++) assert.ok(buySupply(pilot, run, 'bomb'))
    assert.equal(buySupply(pilot, run, 'bomb'), false)
    assert.equal(pilot.bank, cost)
    const stage = run === 'campaign' ? stages[4] : undefined
    for (const outcome of ['lost', 'aborted', 'won']) {
      const game = new Combat('slug', stage, pilot)
      game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: true })
      pilot.bombs = game.bombs
      settle(pilot, 0, outcome, stage)
    }
    assert.equal(readPilot(run, JSON.stringify(pilot)).bombs, 2)
    assert.equal(readPilot(run, JSON.stringify({ ...pilot, bombs: -1 })).bombs, 0)
    assert.equal(readPilot(run, JSON.stringify({ ...pilot, bombs: 99 })).bombs, 5)
  }
})

test('releasing a charged Eclipse gives more arcs and a faster recharge than holding fire', () => {
  function burst(manual) {
    const game = new Combat('eclipse')
    for (let i = 0; i < 240; i++) {
      game.step(1 / 120, { dx: 0, dy: 0, fire: !manual || i < 180, bomb: false })
      if (game.arcs.length) return { arcs: game.arcs.length, cooldown: game.eclipse.cooldown }
    }
    assert.fail('Expected a burst')
  }
  const manual = burst(true)
  const auto = burst(false)
  assert.equal(manual.arcs, 3)
  assert.equal(auto.arcs, 1)
  assert.ok(manual.cooldown < auto.cooldown)
})

test('only a manual Eclipse release can reach enemies outside the shield lane', () => {
  function fireAtFlank(manual) {
    const game = new Combat('eclipse')
    for (let i = 0; i < 180; i++) game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
    game.enemies.push({ kind: 'scout', x: 80, origin: 80, y: 120, hp: 3, age: 0, nextVolley: 2, flash: 0 })
    for (let i = 0; i < 36; i++) game.step(1 / 120, { dx: 0, dy: 0, fire: !manual, bomb: false })
    return game.credits
  }
  assert.equal(fireAtFlank(false), 0)
  assert.ok(fireAtFlank(true) > 0)
})

test('holding Eclipse at the starting position cannot clear Breakwater unaided', () => {
  const game = new Combat('eclipse')
  for (let i = 0; i < 180 * 120 && game.status === 'playing'; i++) {
    game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
  }
  assert.equal(game.status, 'lost')
})

test('cannon pairs carry momentum independently through a reversal and lose lateral speed', () => {
  const game = new Combat('slug')
  const move = dx => game.step(1 / 120, { dx, dy: 0, fire: true, bomb: false })
  for (let i = 0; i < 30; i++) move(1)
  const [left, right] = game.shots.slice(-2)
  const { x, vx } = left
  assert.ok(vx > 0)
  for (let i = 0; i < 30; i++) move(-1)
  assert.ok(left.x > x && left.vx > 0 && left.vx < vx)
  assert.ok(Math.abs(right.x - left.x - 31) < 1e-6)
  assert.ok(game.shots.at(-1).vx < 0)
  for (let i = 0; i < 13; i++) move(0)
  assert.equal(game.shots.at(-1).vx, 0)
})

test('holding a turn into a wall leaves newly fired rounds straight', () => {
  const game = new Combat('slug')
  game.player.x = 454
  game.step(1 / 120, { dx: 1, dy: 0, fire: true, bomb: false })
  assert.deepEqual(game.shots.map(s => s.vx), [0, 0])
})

test('Eclipse catches up to eight orbs, releases on demand, then leaves the jet exposed', () => {
  const game = new Combat('eclipse')
  const fire = () => game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
  for (let i = 0; i < 9; i++) game.shots.push({ x: 240, y: 460, kind: 'orb', vx: 0, vy: 150 })
  fire()
  assert.equal(game.eclipse.captured, 8)
  assert.equal(game.shots.filter(s => s.kind === 'orb').length, 1)
  assert.equal(game.hp, 100)
  tick(game)
  assert.equal(game.arcs.length, 9)
  assert.equal(game.eclipse.captured, 0)
  for (let i = 0; i < 70; i++) fire()
  assert.equal(game.hp, 88)
  assert.equal(game.eclipse.charge, 0)
})

test('holding fire repeatedly discharges Eclipse into actual enemy formations', () => {
  const game = new Combat('eclipse')
  let bursts = 0, reflected = 0
  for (let i = 0; i < 20 * 120; i++) {
    game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
    for (const event of game.events) {
      if (event.kind !== 'eclipse') continue
      bursts++
      if (event.value > 3 && game.arcs.some(arc => arc.to.y > 0)) reflected++
    }
  }
  assert.ok(bursts > 1)
  assert.ok(reflected > 0)
  assert.ok(game.credits > 0)
})

test('both portraits pay once and a gold S protects against one lethal hit', () => {
  const game = new Combat('slug')
  for (let frame = 0; frame < 850; frame++) tick(game)
  const bank = game.credits
  for (const item of game.pickups) {
    game.player = { x: item.x, y: item.y }
    tick(game)
  }
  tick(game)
  assert.equal(game.pickups.length, 0)
  assert.equal(game.credits, bank + 100)
  assert.equal(game.lives, 1)
  const hit = () => {
    game.shots.push({ ...game.player, kind: 'orb', vx: 0, vy: 0 })
    tick(game)
  }
  game.hp = 1
  game.invincible = 0
  hit()
  assert.equal(game.status, 'playing')
  assert.equal(game.lives, 0)
  assert.equal(game.hp, 100)
  assert.equal(game.invincible, 3)
  hit()
  assert.equal(game.hp, 100)
  game.invincible = 0
  game.hp = 1
  hit()
  assert.equal(game.status, 'lost')
})

test('a second press during the fuse combines two bombs, ignoring extra taps', () => {
  const game = new Combat('slug', undefined, { ...readPilot('arcade'), bombs: 5 })
  const events = []
  for (let frame = 0; frame < 118; frame++) {
    game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: [0, 40, 65].includes(frame) })
    events.push(...game.events.map(e => e.kind))
  }
  assert.equal(game.bombs, 3)
  assert.deepEqual(events, ['release', 'link', 'ignite'])
  game.enemies.push({ kind: 'boss', hp: 380, age: 2, nextVolley: 5, flash: 0 })
  game.shots.push({ kind: 'orb', x: 40, y: 120, vx: 0, vy: 0 })
  for (let i = 0; i < 10; i++) {
    tick(game)
    events.push(...game.events.map(e => e.kind))
  }
  assert.equal(events.filter(kind => kind === 'hyper').length, 1)
  assert.equal(events.includes('bomb'), false)
  assert.equal(game.enemies[0].hp, 316)
  assert.equal(game.shots.length, 0)
  assert.equal(game.bomb, undefined)
})

test('a lone remaining bomb cannot be upgraded by another press', () => {
  const game = new Combat('slug')
  game.bombs = 1
  const events = []
  for (let frame = 0; frame < 125; frame++) {
    game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: frame === 0 || frame === 85 })
    events.push(...game.events.map(e => e.kind))
  }
  assert.equal(game.bombs, 0)
  assert.deepEqual(events, ['release', 'ignite', 'bomb'])
})

test('a full stock holds five bombs and a sixth launch is ignored', () => {
  const game = new Combat('slug', undefined, { ...readPilot('arcade'), bombs: 5 })
  for (let i = 0; i < 6; i++) {
    game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: true })
    assert.equal(Boolean(game.bomb), i < 5)
    assert.equal(game.bombs, Math.max(0, 4 - i))
    for (let frame = 0; frame < 125; frame++) tick(game)
  }
})

test('holding fire pulses both blue beams three times a second', () => {
  const game = new Combat('laser')
  const pulses = []
  for (let frame = 0; frame < 240; frame++) {
    game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
    if (game.events.some(event => event.kind === 'laser')) {
      assert.equal(game.beams.length, 2)
      pulses.push(frame)
    }
  }
  assert.deepEqual(pulses, [0, 40, 80, 120, 160, 200])
})

test('Tracking laser acquires between volleys and pulses every 300 ms', () => {
  const game = new Combat('tracker')
  fire(game)
  game.enemies.push(opponent('lancer'))
  const pulses = []
  for (let i = 1; i < 120; i++) {
    fire(game)
    if (game.events.some(e => e.kind === 'tracker')) pulses.push(i)
  }
  assert.deepEqual(pulses, [1, 37, 73, 109])
})

test('one surge per flight fires both lasers automatically for ten seconds and restores rockets', () => {
  const game = new Combat('salvo')
  assert.ok(game.activateSurge())
  let pulses = 0, tracked = 0
  for (let i = 0; i < 1200; i++) {
    tick(game)
    if (i === 600) assert.equal(game.activateSurge(), false)
    if (game.events.some(event => event.kind === 'laser')) {
      assert.equal(i, pulses * 40)
      pulses++
      assert.equal(game.beams.filter(beam => !beam.to).length, 2)
      if (game.beams.some(beam => beam.to)) tracked++
    }
    if (i === 1198) assert.ok(game.surgeLeft > 0)
  }
  assert.equal(pulses, 30)
  assert.ok(tracked > 0)
  assert.equal(game.surgeLeft, 0)
  assert.equal(game.activateSurge(), false)
  game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
  assert.equal(game.beams.length, 0)
  assert.equal(game.shots.filter(shot => shot.kind === 'salvo').length, 2)
})

test('saved weapon purchases, selection and stowing migrate to their original slots', () => {
  const pilot = readPilot('campaign', JSON.stringify({
    bank: 123, best: 90, owned: ['slug', 'rocket', 'broadside'], equipped: 'broadside', stowed: ['rocket'],
  }))
  assert.deepEqual(pilot.owned, ['slug', 'drones', 'swarm'])
  assert.deepEqual(pilot.stowed, ['drones'])
  assert.equal(pilot.equipped, 'swarm')
  assert.deepEqual(readPilot('campaign', JSON.stringify(pilot)), pilot)
})

test('Rail Lance owners keep Wingman Drones in slot five across both saves', () => {
  assert.equal(slots[4], 'drones')
  for (const run of ['campaign', 'arcade']) {
    assert.equal(price(run, 'drones'), run === 'campaign' ? 350 : 750)
    for (const equipped of ['slug', 'railLance']) {
      const pilot = readPilot(run, JSON.stringify({
        bank: 100, best: 50, owned: ['slug', 'railLance'], equipped, stowed: ['railLance'],
      }))
      assert.ok(pilot.owned.includes('drones'))
      assert.equal(pilot.equipped, equipped === 'slug' ? 'slug' : 'drones')
      assert.equal(isStowed(pilot, 'drones'), equipped === 'slug')
      assert.equal(pilot.bank, 100)
    }
  }
})

test('Torch owners keep the replacement equipped or stowed in slot eight', () => {
  assert.equal(slots[7], 'swarm')
  assert.equal(price('campaign', 'swarm'), 500)
  for (const equipped of ['slug', 'torch']) {
    const pilot = readPilot('campaign', JSON.stringify({
      bank: 150, best: 30, owned: ['slug', 'torch'], stowed: ['torch'], equipped,
    }))
    assert.deepEqual(pilot.owned, ['slug', 'swarm'])
    assert.equal(pilot.equipped, equipped === 'slug' ? 'slug' : 'swarm')
    assert.equal(isStowed(pilot, 'swarm'), equipped === 'slug')
    assert.equal(pilot.bank, 150)
  }
})

test('shop supplies persist, auto-repair once and grant a Gold S revive in both modes', () => {
  for (const run of ['campaign', 'arcade']) {
    const pilot = readPilot(run)
    for (const item of ['repair', 'shield']) {
      const cost = supplies[item][run]
      pilot.bank = cost - 1
      assert.equal(buySupply(pilot, run, item), false)
      pilot.bank = cost * 2
      assert.ok(buySupply(pilot, run, item))
      assert.equal(buySupply(pilot, run, item), false)
      assert.equal(pilot.bank, cost)
    }
    const saved = readPilot(run, JSON.stringify(pilot))
    const game = new Combat('slug', run === 'campaign' ? stages[0] : undefined, saved)
    assert.equal(game.reserve, 0)
    assert.equal(game.lives, 1)
    assert.ok(game.repair)
    const hit = () => {
      game.invincible = 0
      game.shots.push({ ...game.player, kind: 'orb', vx: 0, vy: 0 })
      tick(game)
    }
    hit()
    hit()
    assert.equal(game.hp, 76)
    assert.ok(game.repair)
    hit()
    assert.equal(game.hp, 89)
    assert.equal(game.repair, false)
    assert.equal(game.events.find(e => e.kind === 'repair').value, 25)
    hit()
    hit()
    assert.equal(game.hp, 65)
    assert.equal(game.lives, 1)
    game.hp = 1
    hit()
    assert.equal(game.lives, 0)
    assert.equal(game.hp, 100)
    assert.equal(game.invincible, 3)
    assert.equal(game.events[0].kind, 'revive')
    game.hp = 1
    hit()
    assert.equal(game.status, 'lost')
  }
})

test('repair packs collect at the nose and wings, but not outside the jet', () => {
  for (const [dx, dy] of [[0, -38], [24, 30], [-24, 30], [0, 0]]) {
    const game = new Combat('slug')
    game.hp = 60
    game.repairs.push({ x: game.player.x + dx, y: game.player.y + dy })
    tick(game)
    assert.equal(game.hp, 85)
    assert.equal(game.events[0].value, 25)
    assert.equal(game.repairs.length, 0)
    tick(game)
    assert.equal(game.hp, 85)
  }
  const game = new Combat('slug')
  game.hp = 60
  game.repairs.push({ x: game.player.x, y: game.player.y + 70 })
  tick(game)
  assert.equal(game.hp, 60)
  assert.equal(game.repairs.length, 1)
})

test('campaign packs collect once even at full armor and still repair after damage', () => {
  const game = new Combat('slug', stages[0])
  for (const [hp, reserve, kind, value] of [
    [100, 25, 'armor', 0],
    [100, 13, 'armor', 12],
    [60, 0, 'repair', 25],
    [95, 0, 'repair', 5],
  ]) {
    game.hp = hp
    game.reserve = reserve
    game.repairs.push({ ...game.player })
    tick(game)
    assert.equal(game.repairs.length, 0)
    assert.equal(game.events[0].kind, kind)
    assert.equal(game.events[0].value, value)
    assert.equal(game.hp, Math.min(100, hp + 25))
    assert.equal(game.reserve, hp === 100 ? 25 : 0)
    tick(game)
    assert.equal(game.events.length, 0)
  }
})

test('full hull collects once and reserve armor absorbs damage before hull', () => {
  const game = new Combat('slug')
  game.repairs.push({ ...game.player })
  tick(game)
  assert.equal(game.events[0].kind, 'armor')
  assert.equal(game.repairs.length, 0)
  assert.equal(game.reserve, 25)
  tick(game)
  assert.equal(game.events.length, 0)
  for (const [reserve, hp] of [[13, 100], [1, 100], [0, 89]]) {
    game.invincible = 0
    game.shots.push({ ...game.player, kind: 'orb', vx: 0, vy: 0 })
    tick(game)
    assert.equal(game.reserve, reserve)
    assert.equal(game.hp, hp)
  }
})

for (const firing of [true, false]) {
  test('collect the first enemy drop with fire ' + (firing ? 'held' : 'released'), () => {
    const game = new Combat('slug')
    for (let frame = 0; frame < 120 * 20; frame++) {
      const pack = game.repairs[0]
      const target = pack ?? game.enemies.filter(e => e.y < game.player.y - 40).sort((a, b) => b.y - a.y)[0]
      const dx = target ? Math.sign(target.x - game.player.x) : 0
      const fire = firing || !pack
      const hp = game.hp
      game.step(1 / 120, { dx, dy: 0, fire, bomb: false })
      const event = game.events.find(e => e.kind === 'repair')
      if (!event) continue
      assert.equal(fire, firing)
      assert.equal(game.repairs.length, 0)
      assert.ok(game.hp > hp)
      assert.equal(game.hp, Math.min(100, hp + 25))
      assert.equal(event.value, game.hp - hp)
      return
    }
    assert.fail('No repair collected in the opening waves')
  })
}

test('twin side weapons shift normal bullets inward while firing side weapons outside them', () => {
  for (const loadout of ['laser', 'salvo', 'spread']) {
    const game = new Combat(loadout)
    game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
    assert.equal(game.cannonMount, 'inner')
    const slugs = game.shots.filter(s => s.kind === 'slug')
    assert.equal(slugs.length, 2)
    const slugOffset = Math.abs(slugs[0].x - game.player.x)
    assert.ok(slugOffset > 0 && slugOffset < 10)
    assert.ok(Math.abs(slugs[0].x + slugs[1].x - 2 * game.player.x) < 1e-6)
    if (loadout === 'laser') {
      assert.equal(game.beams.length, 2)
      for (const beam of game.beams) assert.ok(Math.abs(beam.offset) > slugOffset)
    } else {
      const sideShots = game.shots.filter(s => s.kind === loadout)
      assert.equal(sideShots.length, 2)
      for (const shot of sideShots) assert.ok(Math.abs(shot.x - game.player.x) > slugOffset)
    }
  }
})

test('single central weapons fire from the centerline with normal bullets on the wings', () => {
  for (const loadout of ['tracker', 'eclipse']) {
    const game = new Combat(loadout)
    game.enemies.push({ kind: 'turret', x: 240, origin: 240, y: 120, hp: 13, maxHp: 13, age: 0, nextVolley: 2, flash: 0, windup: 0, volleys: 0 })
    game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
    assert.equal(game.cannonMount, 'wing')
    const slugs = game.shots.filter(s => s.kind === 'slug')
    assert.equal(slugs.length, 2)
    const slugOffset = Math.abs(slugs[0].x - game.player.x)
    assert.ok(slugOffset > 12)
    if (loadout === 'tracker') {
      assert.equal(game.beams.length, 1)
      assert.equal(game.beams[0].offset, 0)
    }
  }
})

test('switching weapons and activating laser surge dynamically reposition bullets and beams', () => {
  const game = new Combat('tracker')
  game.enemies.push({ kind: 'scout', x: 240, origin: 240, y: 120, hp: 30, maxHp: 30, age: 0, nextVolley: 2, flash: 0, windup: 0, volleys: 0 })
  game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
  const wingOffset = Math.abs(game.shots.find(s => s.kind === 'slug').x - game.player.x)

  game.loadout = 'laser'
  for (let i = 0; i < 12; i++) game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
  const innerOffset = Math.abs(game.shots.filter(s => s.kind === 'slug').at(-1).x - game.player.x)
  assert.ok(innerOffset < wingOffset)

  game.loadout = 'tracker'
  assert.ok(game.activateSurge())
  for (let i = 0; i < 12; i++) game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: false })
  assert.equal(game.cannonMount, 'inner')
  const surgeSlugOffset = Math.abs(game.shots.filter(s => s.kind === 'slug').at(-1).x - game.player.x)
  const centerBeam = game.beams.find(b => b.to)
  const sideBeams = game.beams.filter(b => !b.to)
  assert.equal(centerBeam.offset, 0)
  assert.equal(sideBeams.length, 2)
  assert.ok(surgeSlugOffset > 0 && surgeSlugOffset < Math.abs(sideBeams[0].offset))

  for (let i = 0; i < 1200; i++) tick(game)
  assert.equal(game.surgeLeft, 0)
  assert.equal(game.cannonMount, 'wing')
})

test('a fresh campaign starts with cannons and a single nuke, separately from old Arcade saves', () => {
  const pilot = readPilot('campaign')
  assert.deepEqual(pilot, { bank: 0, owned: ['slug'], equipped: 'slug', best: 0, cleared: 0, bombs: 1, repair: false, shield: false, horizon: false })
  assert.equal(readPilot('arcade').bombs, 0)
  const legacy = readPilot('arcade', JSON.stringify({ bank: 150, best: 250, owned: ['rocket'], equipped: 'rocket' }))
  assert.equal(legacy.owned.length, 6)
  assert.equal(legacy.equipped, 'drones')
  assert.equal(price('arcade', 'tracker'), 1000)
  assert.deepEqual(readPilot('campaign', '{'), pilot)
  assert.deepEqual(readPilot('campaign', JSON.stringify({ ...pilot, cleared: 99, owned: ['missing'], equipped: 'missing' })), pilot)
  const game = new Combat('slug', stages[0], pilot)
  assert.equal(game.activateSurge(), false)
  game.step(1 / 120, { dx: 0, dy: 0, fire: true, bomb: true })
  assert.ok(game.bomb)
  assert.equal(game.bombs, 0)
  assert.equal(readPilot('campaign', JSON.stringify({ ...pilot, bombs: game.bombs })).bombs, 0)
  assert.deepEqual(game.shots.map(s => s.kind), ['slug', 'slug'])
})

test('progress only adds purchased weapons to the flight rack', () => {
  const pilot = readPilot('campaign')
  for (const stage of stages) {
    settle(pilot, 200, 'won', stage)
    assert.deepEqual(flightRack(pilot), ['slug'])
    assert.ok(!('loan' in stage))
  }
  assert.ok(outfit(pilot, 'campaign', 'swarm'))
  assert.deepEqual(flightRack(pilot), ['slug', 'swarm'])
})

test('a boss kill awards credits once and clears combat effects for the victory sequence', () => {
  const game = new Combat('slug', stages[0])
  const boss = opponent('boss')
  boss.hp = 1
  game.enemies.push(boss)
  game.shots.push({ x: 240, y: 120, vx: 0, vy: -600, kind: 'slug' })
  game.beams.push({ offset: 0, life: .2 })
  game.arcs.push({ from: game.player, to: boss, bend: 30, life: .2 })
  game.pickups.push({ x: 50, y: 50, at: 0, kind: 'credit' })
  game.repairs.push({ x: 90, y: 90 })
  tick(game)
  assert.equal(game.status, 'won')
  assert.equal(game.events.filter(e => e.target === 'boss' && e.kind === 'explode').length, 1)
  for (const items of [game.shots, game.beams, game.arcs, game.pickups, game.repairs]) assert.equal(items.length, 0)
  tick(game)
  assert.equal(game.credits, 50)
  assert.equal(game.events.length, 0)
})

test('defeat keeps half, abort pays nothing, and Arcade keeps the full payout', () => {
  const pilot = readPilot('campaign')
  assert.deepEqual(settle(pilot, 191, 'lost', stages[0]), { paid: 95, bonus: 0 })
  assert.deepEqual(settle(pilot, 400, 'aborted', stages[0]), { paid: 0, bonus: 0 })
  assert.equal(pilot.cleared, 0)
  assert.equal(pilot.bank, 95)
  assert.equal(pilot.best, 95)
  const arcade = readPilot('arcade')
  for (const outcome of ['won', 'lost', 'aborted']) settle(arcade, 191, outcome)
  assert.equal(arcade.bank, 573)
})

test('old credits cannot skip mission requirements and purchased gear remains available', () => {
  const pilot = readPilot('campaign', JSON.stringify({ bank: 1625, cleared: 1, owned: ['slug'], equipped: 'slug', best: 1275 }))
  for (const name of slots.slice(2)) assert.equal(outfit(pilot, 'campaign', name), false)
  assert.equal(outfit(pilot, 'campaign', 'salvo'), true)
  assert.equal(outfit(pilot, 'campaign', 'slug'), true)
  assert.equal(outfit(pilot, 'campaign', 'salvo'), true)
  assert.equal(pilot.bank, 1475)
  assert.deepEqual(pilot.owned, ['slug', 'salvo'])
  assert.deepEqual(readPilot('campaign', JSON.stringify(pilot)), pilot)
  const legacy = readPilot('campaign', JSON.stringify({ ...pilot, owned: ['slug', 'tracker'], bank: 0 }))
  assert.ok(outfit(legacy, 'campaign', 'tracker'))
  assert.equal(legacy.bank, 0)
})

test('all paid campaign weapons cost more to buy back than they sell for', () => {
  for (const name of slots) {
    const cost = price('campaign', name)
    if (!cost) continue
    const pilot = { ...readPilot('campaign'), bank: cost, cleared: stages.length }
    assert.ok(outfit(pilot, 'campaign', name))
    assert.ok(sell(pilot, 'campaign', name))
    assert.equal(pilot.bank, Math.floor(cost * .8))
    assert.equal(outfit(pilot, 'campaign', name), false)
  }
})

test('selling an equipped weapon returns 80% once and saves the cannon fallback', () => {
  const pilot = readPilot('campaign', JSON.stringify({ bank: 720, owned: ['slug', 'salvo'], equipped: 'salvo', best: 200, cleared: 3 }))
  assert.ok(sell(pilot, 'campaign', 'salvo'))
  assert.equal(sell(pilot, 'campaign', 'salvo'), false)
  assert.equal(sell(pilot, 'campaign', 'slug'), false)
  assert.deepEqual(readPilot('campaign', JSON.stringify(pilot)), {
    bank: 840, bombs: 0, repair: false, shield: false, horizon: false, owned: ['slug'], equipped: 'slug', best: 200, cleared: 3,
  })
  assert.ok(outfit(pilot, 'campaign', 'salvo'))
  assert.equal(pilot.bank, 690)
})

test('selling a spare laser preserves the loadout and disables Surge until repurchased', () => {
  const pilot = { ...readPilot('campaign'), bank: 625, cleared: 4 }
  const surge = () => new Combat(pilot.equipped, stages[4], pilot).surgeReady
  assert.ok(outfit(pilot, 'campaign', 'laser'))
  assert.ok(outfit(pilot, 'campaign', 'tracker'))
  assert.ok(surge())
  assert.ok(sell(pilot, 'campaign', 'laser'))
  assert.equal(pilot.equipped, 'tracker')
  assert.equal(surge(), false)
  assert.equal(pilot.bank, 220)
  assert.equal(outfit(pilot, 'campaign', 'laser'), false)
  pilot.bank += 55
  assert.ok(outfit(pilot, 'campaign', 'laser'))
  assert.ok(surge())
  assert.equal(pilot.bank, 0)
})

test('Arcade weapons cannot be sold', () => {
  const pilot = { ...readPilot('arcade'), bank: 500 }
  assert.ok(outfit(pilot, 'arcade', 'spread'))
  assert.equal(sell(pilot, 'arcade', 'spread'), false)
  assert.equal(pilot.bank, 0)
  assert.ok(pilot.owned.includes('spread'))
})

test('a full wallet unlocks the shop in stages and exact prices are enforced', () => {
  const tiers = [['salvo'], [], ['spread', 'drones'], ['laser', 'swarm'], ['tracker', 'eclipse']]
  const available = new Set()
  for (const [cleared, tier] of tiers.entries()) {
    tier.forEach(name => available.add(name))
    for (const name of slots.slice(1)) {
      const cost = price('campaign', name)
      const pilot = { ...readPilot('campaign'), cleared, bank: cost - 1 }
      assert.equal(outfit(pilot, 'campaign', name), false)
      pilot.bank++
      assert.equal(outfit(pilot, 'campaign', name), available.has(name))
      assert.equal(pilot.bank, available.has(name) ? 0 : cost)
    }
  }
})

test('a completed five-mission save continues at Van and keeps its purchases', () => {
  const saved = { ...readPilot('campaign'), cleared: 5, bank: 142, owned: ['slug', 'swarm'], equipped: 'swarm' }
  const pilot = readPilot('campaign', JSON.stringify(saved))
  assert.deepEqual(pilot, saved)
  const van = stages[pilot.cleared]
  assert.equal(van.place, 'Van')
  assert.equal(settle(pilot, 0, 'won', van).bonus, van.bonus)
  const finished = readPilot('campaign', JSON.stringify(pilot))
  assert.equal(finished.cleared, stages.length)
  assert.equal(settle(finished, 0, 'won', van).bonus, 0)
  assert.equal(finished.bank, saved.bank + van.bonus)
})

test('only the next mission advances progress and pays a first-clear bonus', () => {
  const pilot = readPilot('campaign')
  assert.equal(settle(pilot, 0, 'won', stages[1]).bonus, 0)
  assert.equal(pilot.cleared, 0)
  for (const [i, stage] of stages.entries()) {
    const before = pilot.bank
    assert.equal(settle(pilot, 700, 'won', stage).bonus, stage.bonus)
    assert.equal(settle(pilot, 500, 'won', stage).bonus, 0)
    assert.equal(pilot.cleared, i + 1)
    assert.equal(pilot.bank, before + 1200 + stage.bonus)
  }
  assert.deepEqual(readPilot('campaign', JSON.stringify(pilot)), pilot)
})

test('progress grants no free bombs, armor is capped, and surge needs both lasers', () => {
  const game = owned => new Combat('slug', stages[1], { ...readPilot('campaign'), owned })
  for (const stage of [...stages, undefined]) assert.equal(new Combat('slug', stage).bombs, 0)
  assert.equal(game(['laser']).activateSurge(), false)
  assert.equal(game(['tracker']).activateSurge(), false)
  assert.equal(game(['laser', 'tracker']).activateSurge(), true)
  for (const sim of [game(['slug']), new Combat('slug')]) {
    sim.repairs.push({ ...sim.player }, { ...sim.player })
    tick(sim)
    assert.equal(sim.reserve, sim.stage ? 25 : 50)
  }
})

function opponent(kind, x = 240) {
  return { kind, x, origin: x, y: 120, hp: 100, maxHp: 100, age: 2, nextVolley: 10, volleys: 0, flash: 0, windup: 0 }
}

test('interceptors lead moving players and commit to the dive, skimmers evade incoming fire once', () => {
  const game = new Combat('slug', stages[1])
  const jet = opponent('interceptor', 80)
  jet.age = 1
  jet.nextVolley = 1.15
  game.enemies.push(jet)
  for (let n = 0; n < 20; n++) game.step(1 / 120, { dx: 1, dy: 0, fire: false, bomb: false })
  const shot = game.shots[1]
  assert.ok(shot.x + shot.vx * (game.player.y - shot.y) / shot.vy > game.player.x + 50)
  for (let n = 0; n < 124; n++) tick(game)
  const target = jet.diveX
  assert.ok(target > jet.x)
  game.player.x = 40
  tick(game)
  assert.equal(jet.diveX, target)
  const skimmer = opponent('skimmer')
  game.enemies.push(skimmer)
  tick(game)
  assert.equal(skimmer.x, 240)
  game.shots.push({ x: 240, y: 270, kind: 'slug', vx: 0, vy: -690 })
  for (let n = 0; n < 50; n++) tick(game)
  assert.equal(skimmer.x, 322)
  game.shots.push({ x: 322, y: 260, kind: 'slug', vx: 0, vy: -690 })
  tick(game)
  assert.equal(skimmer.x, 322)
})

test('hunter missiles steer toward the player then stop tracking at close range', () => {
  const game = new Combat('slug', stages[2])
  const hunter = opponent('hunter', 140)
  hunter.nextVolley = 2
  game.enemies.push(hunter)
  game.player.x = 430
  tick(game)
  assert.ok(hunter.x > 140)
  const missile = game.shots[0]
  assert.ok(missile.guidance > 0)
  const initial = missile.vx
  game.player.x = 40
  for (let n = 0; n < 40; n++) tick(game)
  assert.ok(missile.vx < initial)
  missile.y = game.player.y - 100
  tick(game)
  assert.equal(missile.guidance, 0)
  const final = missile.vx
  game.player.x = 430
  tick(game)
  assert.equal(missile.vx, final)
})

test('each boss activates a distinct second phase at half hull and an overdrive third phase at quarter hull', () => {
  // Nightfall is shielded for about half his fight, so his hull is lower than his place on the route suggests.
  const hulls = stages.filter(stage => stage.boss !== 'Nightfall').map(stage => stage.hp)
  assert.deepEqual(hulls, [...hulls].sort((a, b) => a - b))
  assert.equal(new Set(hulls).size, hulls.length)
  // Campaign bosses have their own phase tests below; this covers the arcade Dreadnought.
  const game = new Combat('slug')
  const boss = opponent('boss')
  game.enemies.push(boss)
  tick(game)
  assert.equal(boss.nextSpecial, undefined)
  boss.hp = 50
  tick(game)
  assert.ok(boss.nextSpecial > boss.age)
  const phaseTwoCooldown = boss.nextSpecial - boss.age
  assert.deepEqual([game.rails.length, game.shots.filter(s => s.guidance).length], [2, 1])
  const next = boss.nextSpecial
  tick(game)
  assert.equal(boss.nextSpecial, next)

  const overdriveGame = new Combat('slug')
  const critical = { ...opponent('boss'), hp: 25 }
  overdriveGame.enemies.push(critical)
  tick(overdriveGame)
  assert.deepEqual([overdriveGame.rails.length, overdriveGame.shots.filter(s => s.guidance).length], [3, 2])
  assert.ok(critical.nextSpecial - critical.age < phaseTwoCooldown)
})

test('a moving boss aims through the original target without chasing a dodge', () => {
  for (const dodge of [true, false]) {
    const game = new Combat('slug')
    const boss = opponent('boss')
    game.enemies.push(boss)
    game.rails.push({ boss, target: { ...game.player }, gun: 0, warning: 1.05, countdown: 1.05 })
    tick(game)
    if (dodge) game.player.x += 50
    for (let i = 0; i < 115; i++) tick(game)
    assert.equal(game.hp, 100)
    assert.deepEqual(game.rails[0].target, { x: 240, y: 536 })
    for (let i = 0; i < 60; i++) tick(game)
    assert.equal(game.hp, dodge ? 100 : 82)
    assert.equal(game.rails.length, 0)
  }
})

test('all three Dreadnought beams stay on their gun ports while the boss moves', () => {
  const game = new Combat('slug')
  const boss = { ...opponent('boss'), hp: 25 }
  game.enemies.push(boss)
  for (let i = 0; i < 130; i++) {
    tick(game)
    assert.equal(game.rails.length, 3)
    for (const [j, rail] of game.rails.entries()) {
      const { x, y, ux, uy } = railPath(rail)
      assert.equal(x, (boss.x + [59, 0, -59][j]) * horizontal)
      assert.equal(y, boss.y * vertical + (j === 1 ? 54 : 31))
      const aimX = x + (536 * vertical - y) * ux / uy
      assert.ok(Math.abs(aimX - [240, 174, 108][j] * horizontal) < .001)
    }
  }
})

test('a diagonal rail hits along its visible path only after the tip arrives', () => {
  for (const position of ['behind', 'midpoint', 'target', 'below target x']) {
    const game = new Combat('slug')
    const boss = opponent('boss')
    game.enemies.push(boss)
    game.advanceBoss = () => {}
    game.player.x = 100
    game.rails.push({ boss, target: { ...game.player }, gun: 0, warning: 1.05, countdown: 1.05 })
    for (let i = 0; i < 126; i++) tick(game)
    const muzzleY = boss.y + 54 / vertical
    if (position === 'behind') Object.assign(game.player, { x: boss.x, y: muzzleY - 8 })
    if (position === 'midpoint') Object.assign(game.player, { x: (boss.x + 100) / 2, y: (muzzleY + 536) / 2 })
    if (position === 'below target x') game.player.y = 598
    for (let i = 0; i < 4; i++) tick(game)
    assert.equal(game.hp, position === 'midpoint' ? 82 : 100, position)
    for (let i = 0; i < 6; i++) tick(game)
    assert.equal(game.hp, ['midpoint', 'target'].includes(position) ? 82 : 100, position)
  }
})

test('a perfect Istanbul clear funds rockets without skipping the next shop tier', () => {
  const game = new Combat('slug', stages[0])
  let total = 0
  game.invincible = 200
  for (let frame = 0; frame < 120 * 120 && game.status === 'playing'; frame++) {
    if (game.pickups.length) Object.assign(game.player, game.pickups[0])
    for (const enemy of game.enemies) {
      enemy.hp = 1
      if (enemy.y > 0) game.shots.push({ kind: 'slug', x: enemy.x, y: enemy.y, vx: 0, vy: 0 })
    }
    tick(game)
    for (const e of game.events) {
      if (e.kind === 'credit' || e.kind === 'explode') total += e.value
    }
  }
  assert.equal(game.status, 'won')
  assert.equal(game.credits, total)
  const payout = total + stages[0].bonus
  assert.equal(payout, 439)
  assert.ok(payout < supplies.horizon.campaign)
  const pilot = readPilot('campaign')
  settle(pilot, total, 'won', stages[0])
  assert.equal(outfit(pilot, 'campaign', 'spread'), false)
  assert.ok(outfit(pilot, 'campaign', 'salvo'))
})

test('two failed Istanbul runs reaching late waves fund Twin rockets before clearing Mission 1', () => {
  const pilot = readPilot('campaign')
  settle(pilot, 155, 'lost', stages[0])
  assert.equal(pilot.cleared, 0)
  assert.equal(outfit(pilot, 'campaign', 'salvo'), false)
  settle(pilot, 155, 'lost', stages[0])
  assert.equal(pilot.cleared, 0)
  assert.ok(outfit(pilot, 'campaign', 'salvo'))
  assert.equal(pilot.equipped, 'salvo')
  assert.ok(sell(pilot, 'campaign', 'salvo'))
  assert.equal(pilot.bank, 124)
})

test('each first clear funds a new weapon from an empty bank even with only the boss kill', () => {
  const pilot = readPilot('campaign')
  for (const [i, stage] of stages.entries()) {
    const game = new Combat(pilot.equipped, stage, pilot)
    game.enemies.push({ ...opponent('boss'), hp: 1 })
    game.shots.push({ kind: 'slug', x: 240, y: 120, vx: 0, vy: 0 })
    tick(game)
    assert.equal(game.status, 'won')
    pilot.bank = 0
    settle(pilot, game.credits, game.status, stage)
    const name = ['salvo', 'spread', 'laser', 'tracker', 'eclipse', 'swarm'][i]
    assert.equal(buySupply(pilot, 'campaign', 'horizon'), false)
    assert.ok(outfit(pilot, 'campaign', name), stage.place)
  }
})

test('an existing pilot can buy double laser and Wingman Drones before Amman and surge in Dubai', () => {
  const pilot = readPilot('campaign', JSON.stringify({ bank: 720, owned: ['slug', 'salvo'], equipped: 'salvo', best: 200, cleared: 3 }))
  assert.ok(outfit(pilot, 'campaign', 'laser'))
  assert.ok(outfit(pilot, 'campaign', 'drones'))
  assert.equal(pilot.bank, 95)
  assert.equal(outfit(pilot, 'campaign', 'tracker'), false)
  settle(pilot, 50, 'won', stages[3])
  assert.ok(outfit(pilot, 'campaign', 'tracker'))
  assert.ok(new Combat(pilot.equipped, stages[4], pilot).surgeReady)
})

test('every weapon exposes combat telemetry and marks the Laser Surge pair', () => {
  const surgeSlots = []
  for (const name of slots) {
    const item = equipment[name]
    assert.ok(item.role.length > 0 && item.dps.length > 0 && item.mount.length > 0)
    if (item.surge) surgeSlots.push(name)
  }
  assert.deepEqual(surgeSlots, ['laser', 'tracker'])
})

test('stowing spare weapons trims the Q/E flight rack while preserving Laser Surge and save cleanliness', () => {
  const pilot = readPilot('campaign', JSON.stringify({
    bank: 400, best: 300, cleared: 4, bombs: 2, horizon: false,
    owned: ['slug', 'salvo', 'laser', 'tracker', 'swarm'], equipped: 'laser',
  }))
  assert.equal(toggleStow(pilot, 'laser'), false)
  assert.equal(toggleStow(pilot, 'eclipse'), false)
  assert.ok(toggleStow(pilot, 'slug'))
  assert.ok(toggleStow(pilot, 'salvo'))
  assert.ok(toggleStow(pilot, 'tracker'))
  assert.deepEqual(pilot.stowed, ['slug', 'salvo', 'tracker'])
  assert.deepEqual(flightRack(pilot), ['laser', 'swarm'])
  assert.ok(new Combat(pilot.equipped, stages[4], pilot).surgeReady)

  const loaded = readPilot('campaign', JSON.stringify({
    ...pilot, stowed: ['slug', 'laser', 'eclipse', 'tracker', 'invalid'],
  }))
  assert.deepEqual(loaded.stowed, ['slug', 'tracker'])

  // Equipping a stowed weapon returns it to the active flight rack
  assert.ok(outfit(loaded, 'campaign', 'tracker'))
  assert.equal(isStowed(loaded, 'tracker'), false)
  assert.deepEqual(loaded.stowed, ['slug'])

  // Selling the equipped weapon falls back to Twin cannon and unstows it, leaving no empty stowed key
  assert.ok(sell(loaded, 'campaign', 'tracker'))
  assert.equal(loaded.equipped, 'slug')
  assert.equal(isStowed(loaded, 'slug'), false)
  assert.equal('stowed' in loaded, false)
})

test('unused campaign nukes sell for 20 CR each without affecting Arcade or Event Horizon', () => {
  const campaign = readPilot('campaign')
  campaign.bombs = 0
  campaign.bank = 75
  assert.equal(sellSupply(campaign, 'campaign', 'bomb'), false)
  assert.ok(buySupply(campaign, 'campaign', 'bomb'))
  assert.ok(buySupply(campaign, 'campaign', 'bomb'))
  assert.equal(campaign.bombs, 2)
  assert.equal(campaign.bank, 25)
  assert.ok(sellSupply(campaign, 'campaign', 'bomb'))
  assert.equal(campaign.bombs, 1)
  assert.equal(campaign.bank, 45)
  campaign.horizon = true
  assert.equal(sellSupply(campaign, 'campaign', 'horizon'), false)

  const arcade = readPilot('arcade')
  arcade.bank = 200
  assert.ok(buySupply(arcade, 'arcade', 'bomb'))
  assert.equal(sellSupply(arcade, 'arcade', 'bomb'), false)
  assert.equal(arcade.bombs, 1)
})

test('campaign trade-in uses discounted resale value, preserves Laser Surge partners, and respects mission locks', () => {
  const pilot = readPilot('campaign', JSON.stringify({
    bank: 150, best: 200, cleared: 3, bombs: 0, horizon: false,
    owned: ['slug', 'drones'], equipped: 'drones',
  }))
  // Locked tier 4 weapons cannot be traded into early
  assert.equal(tradeCandidate(pilot, 'campaign', 'eclipse'), undefined)
  assert.equal(trade(pilot, 'campaign', 'eclipse'), undefined)
  const before = structuredClone(pilot)
  assert.equal(tradeCandidate(pilot, 'campaign', 'swarm'), undefined)
  assert.equal(trade(pilot, 'campaign', 'swarm'), undefined)
  assert.deepEqual(pilot, before)
  pilot.bank = 220
  assert.equal(tradeCandidate(pilot, 'campaign', 'swarm'), 'drones')
  assert.deepEqual(trade(pilot, 'campaign', 'swarm'), { from: 'drones', net: -220 })
  assert.equal(pilot.equipped, 'swarm')
  assert.equal(pilot.bank, 0)
  assert.deepEqual(pilot.owned, ['slug', 'swarm'])

  assert.deepEqual(trade(pilot, 'campaign', 'spread'), { from: 'swarm', net: 175 })
  assert.equal(pilot.equipped, 'spread')
  assert.equal(pilot.bank, 175)

  // Buying Tracking laser while owning Double laser + Wingman Drones prefers trading Wingman Drones so Surge unlocks
  const surgePilot = readPilot('campaign', JSON.stringify({
    bank: 130, best: 400, cleared: 4, bombs: 0, horizon: false,
    owned: ['slug', 'laser', 'drones'], equipped: 'laser',
  }))
  assert.equal(tradeCandidate(surgePilot, 'campaign', 'tracker'), 'drones')
  assert.deepEqual(trade(surgePilot, 'campaign', 'tracker'), { from: 'drones', net: -70 })
  assert.equal(surgePilot.bank, 60)
  assert.ok(new Combat(surgePilot.equipped, stages[4], surgePilot).surgeReady)
})

function fly(game, reaction = 10, noise = 0, seed = 1, evade = true) {
  const pilot = autopilot({ reaction, noise, seed, evade })
  let bossCount = 0
  for (let frame = 0; frame < 300 * 120 && game.status === 'playing'; frame++) {
    game.step(1 / 120, pilot(game))
    if (game.events.some(e => e.kind === 'boss')) bossCount++
  }
  return bossCount
}

test('the playtest shortcut reaches every boss with the arena clear and the pilot untouched', () => {
  for (const stage of stages) {
    const game = new Combat('slug', stage)
    enterBoss(game)
    assert.deepEqual(game.enemies.map(e => e.kind), ['boss'], stage.boss)
    assert.equal(game.enemies[0].hp, stage.hp)
    assert.equal(game.hp, 100)
    assert.equal(game.shots.length, 0)
    for (const phase of [2, 3]) {
      setPhase(game, phase)
      for (let i = 0; i < 12; i++) tick(game)
      assert.equal(game.enemies.find(e => e.kind === 'boss').level, phase - 1, stage.boss)
    }
  }
})

test('every phase label fits its panel and clears the score, spare lives and hull readouts', () => {
  for (const stage of stages) for (const overdrive of [false, true]) for (const lives of [0, 1]) {
    const { text, x, width } = phasePanel(stage, overdrive, lives)
    assert.ok(text.length * 13 * .6 + 12 <= width, text)
    assert.ok(x - width / 2 >= (lives ? 184 : 130), text)
    assert.ok(x + width / 2 <= 502, text)
  }
})

test('Kestrel and his shadow share one heading that follows the flight path of every run', () => {
  const from = { x: 110, y: perchY }, to = { x: 370, y: perchY }, via = { x: 240, y: 480 }
  for (const kind of ['stoop', 'weave', 'lasso']) {
    const run = { kind, at: 1, time: 2, from, to, via }
    for (const age of [1.5, 1.9, 2.4, 2.7]) {
      const ease = u => u * u * (3 - 2 * u)
      const u = (age - 1) / 2, a = runPoint(run, ease(u - .001)), b = runPoint(run, ease(u + .001))
      const turn = runHeading(run, age), dx = (b.x - a.x) * horizontal, dy = (b.y - a.y) * vertical
      // At heading 0 the nose points down the screen.
      const along = (-Math.sin(turn) * dx + Math.cos(turn) * dy) / Math.hypot(dx, dy)
      assert.ok(along > .98, `${kind} at ${age}: ${along}`)
    }
  }
})

test('Echo punishes a parked jet in phase one, wherever it parks', () => {
  for (let x = 30; x <= 450; x += 42) for (const y of [360, 536, 598]) {
    const game = new Combat('slug', stages[5])
    enterBoss(game)
    game.player = { x, y }
    let hits = 0
    for (let i = 0; i < 45 * 120; i++) {
      game.hp = 100
      tick(game)
      if (game.hp < 100) hits++
    }
    assert.ok(hits > 0, `parked at ${x},${y}`)
  }
})

test('Echo swaps sides with every tape and still retraces each one without a jump', () => {
  const game = new Combat('slug', stages[5])
  enterBoss(game)
  const echo = game.enemies[0]
  const far = []
  let tape, last = echo.x
  while (echo.age < 32) {
    game.invincible = 1
    tick(game)
    assert.ok(Math.abs(echo.x - last) < 4)
    last = echo.x
    if (game.tape && game.tape !== tape) {
      tape = game.tape
      far.push(0)
    }
    if (tape && Math.abs(echo.x - 240) > Math.abs(far.at(-1))) far[far.length - 1] = echo.x - 240
  }
  assert.ok(far.length >= 4)
  far.slice(0, 4).forEach((x, i) => assert.ok(i % 2 ? x < -100 : x > 100, far.join()))
})

test('every enemy class — including all six enemies in Mission 1 — uses its own distinct weapon', () => {
  const spawn = (kind, stage = stages[0]) => {
    const game = new Combat('slug', stage)
    const enemy = { ...opponent(kind, 200), y: 120, age: 2, nextVolley: 2 }
    game.enemies.push(enemy)
    return { game, enemy }
  }

  // 1. Scout (Mission 1): twin parallel 20mm wing-root machine-gun burst
  {
    const { game, enemy } = spawn('scout', stages[0])
    tick(game)
    assert.deepEqual(game.shots.map(s => s.weapon), ['bullet', 'bullet'])
    assert.ok(game.shots[0].x < enemy.x && game.shots[1].x > enemy.x)
    const heading = Math.atan2(game.shots[0].vx, game.shots[0].vy)
    for (let i = 0; i < 18; i++) tick(game)
    assert.equal(game.shots.length, 4)
    assert.ok(Math.abs(Math.atan2(game.shots[0].vx, game.shots[0].vy) - heading) < 1e-9)
  }

  // 2. Interceptor (Mission 1): predictive high-velocity AP sabot needles
  {
    const { game } = spawn('interceptor', stages[0])
    tick(game)
    assert.equal(game.shots.length, 3)
    assert.ok(game.shots.every(s => s.weapon === 'sabot'))
  }

  // 3. Wing Spaceship (Mission 1): twin violet ion-blaster bolts from both wings
  {
    const { game, enemy } = spawn('wing', stages[0])
    tick(game)
    assert.equal(game.shots.length, 2)
    assert.ok(game.shots.every(s => s.weapon === 'energy'))
    assert.ok(game.shots[0].x < enemy.x && game.shots[1].x > enemy.x)
  }

  // 4. Attack Helicopter (Mission 1): rippled stub-wing Hydra pod rockets that accelerate straight
  {
    const { game } = spawn('heli', stages[0])
    tick(game)
    assert.equal(game.shots.length, 1)
    assert.equal(game.shots[0].weapon, 'dumbfire')
    const [r0] = game.shots
    const initialHeading = Math.atan2(r0.vx, r0.vy)
    const initialSpeed = Math.hypot(r0.vx, r0.vy)
    for (let i = 0; i < 45; i++) tick(game)
    const rockets = game.shots.filter(s => s.weapon === 'dumbfire')
    assert.equal(rockets.length, 3)
    assert.ok(Math.hypot(r0.vx, r0.vy) > initialSpeed + 45)
    assert.ok(Math.abs(Math.atan2(r0.vx, r0.vy) - initialHeading) < 1e-9)
  }

  // 5. Surface Turret (Mission 1): target-locked azure laser beam right from Istanbul
  {
    const { game, enemy } = spawn('turret', stages[0])
    tick(game)
    assert.equal(game.rails.length, 1)
    assert.equal(game.rails[0].tint, 'cyan')
    assert.ok(game.rails[0].halfWidth < railHalfWidth)
    enemy.hp = 0
    tick(game)
    assert.equal(game.rails.length, 0)
  }

  // 6. Heavy Gunship (Mission 1): heavy red plasma fireballs
  {
    const { game } = spawn('heavy', stages[0])
    tick(game)
    assert.ok(game.shots.length >= 2)
    assert.ok(game.shots.every(s => s.weapon === 'plasma'))
  }

  // 7. Skimmer (Mission 2+): straight 3-way Tsunami pulse wavefronts
  {
    const { game } = spawn('skimmer', stages[1])
    tick(game)
    assert.equal(game.shots.length, 3)
    assert.ok(game.shots.every(s => s.weapon === 'pulse'))
    const vxBefore = game.shots[0].vx
    for (let i = 0; i < 20; i++) tick(game)
    assert.equal(game.shots[0].vx, vxBefore)
  }

  // 8. Hunter (Mission 3+): dedicated AIM air-to-air homing missile platform
  {
    const { game } = spawn('hunter', stages[2])
    tick(game)
    assert.equal(game.shots.length, 1)
    assert.equal(game.shots[0].weapon, 'missile')
    assert.ok(game.shots[0].guidance > 0)
  }

  // 9. Lancer (Mission 3+): twin continuous vertical thermal lances + plasma core
  {
    const { game } = spawn('lancer', stages[2])
    for (let i = 0; i < 90; i++) tick(game)
    assert.equal(game.shots[0].weapon, 'plasma')
  }
})

test('every campaign boss flies a distinct trajectory, uses unique Raptor weaponry and lasers from phase one, and has themed deathrays', () => {
  const signatures = []
  const trajectories = []
  const railThemes = new Map()
  for (const stage of stages) {
    const game = new Combat('slug', stage)
    const boss = { ...opponent('boss'), age: 2.5, nextVolley: 2.5, hp: stage.hp, maxHp: stage.hp }
    game.enemies.push(boss)
    const weapons = new Set()
    for (let i = 0; i < 650; i++) {
      tick(game)
      for (const s of game.shots) weapons.add(s.weapon ?? 'orb')
      for (const r of game.rails) weapons.add('laser:' + (r.tint ?? 'crimson'))
    }
    trajectories.push(`${ boss.x.toFixed(2) },${ boss.y.toFixed(2) }`)
    signatures.push([...weapons].sort().join('+'))
    assert.equal(weapons.has('orb'), false, stage.boss + ' should not fire generic orbs')

    game.rails.length = 0
    boss.hp = Math.floor(boss.maxHp / 2)
    tick(game)
    if (game.rails.length) railThemes.set(stage.terrain, game.rails[0].tint)
  }
  assert.equal(new Set(trajectories).size, stages.length)
  assert.equal(new Set(signatures).size, stages.length)
  assert.equal(railThemes.get('strait'), 'crimson')
  assert.equal(railThemes.get('hills'), 'amber')
})

test('the Istanbul ceiling strike warns first, allows an escape and punishes staying put', () => {
  for (const escape of [true, false]) {
    const game = new Combat('slug', stages[0])
    game.waves.length = 0
    game.player = { x: 60, y: 42 }
    for (let i = 0; i < 350; i++) tick(game)
    assert.equal(game.shots.length, 0)
    for (let i = 0; i < 20; i++) tick(game)
    assert.equal(game.shots[0].land.x, 60)
    assert.ok(game.shots[0].fuse > 1)
    if (escape) game.player.y = 220
    for (let i = 0; i < 152; i++) tick(game)
    assert.equal(game.hp, escape ? 100 : 84)
  }
})

test('chasing targets blindly without dodging enemy fire cannot clear Istanbul', () => {
  const game = new Combat('slug', stages[0])
  fly(game, 15, 0, 1, false)
  assert.equal(game.status, 'lost')
})

test('a fresh pilot who dodges hazards can complete the route with upgrades funded by earlier flights', () => {
  const pilot = readPilot('campaign')
  for (const [index, stage] of stages.entries()) {
    const name = ['slug', 'salvo', 'drones', 'laser', 'tracker', 'swarm'][index]
    assert.ok(outfit(pilot, 'campaign', name))
    buySupply(pilot, 'campaign', 'horizon')
    for (let attempt = 0; attempt < 12 && pilot.cleared === index; attempt++) {
      while (pilot.bombs < Math.min(5, index + 1) && pilot.bank >= supplies.bomb.campaign) buySupply(pilot, 'campaign', 'bomb')
      const game = new Combat(pilot.equipped, stage, pilot)
      const bosses = attempt ? fly(game, 8, 3, attempt) : fly(game)
      assert.notEqual(game.status, 'playing')
      if (game.status === 'won') assert.equal(bosses, 1)
      pilot.bombs = game.bombs
      settle(pilot, game.credits, game.status, stage)
    }
    assert.equal(pilot.cleared, index + 1, stage.place)
  }
  assert.equal(pilot.cleared, stages.length)
})

test('player velocity tracks actual flight motion across axes and levels out at screen edges', () => {
  const game = new Combat('slug')
  game.step(1 / 120, { dx: 1, dy: 0, fire: false, bomb: false })
  assert.ok(Math.abs(game.playerVelocity.x - 1) < 1e-6)
  assert.equal(game.playerVelocity.y, 0)

  game.step(1 / 120, { dx: 0, dy: -1, fire: false, bomb: false })
  assert.equal(game.playerVelocity.x, 0)
  assert.ok(Math.abs(game.playerVelocity.y + 1) < 1e-6)

  game.step(1 / 120, { dx: -Math.SQRT1_2, dy: Math.SQRT1_2, fire: false, bomb: false })
  assert.ok(Math.abs(game.playerVelocity.x + Math.SQRT1_2) < 1e-6)
  assert.ok(Math.abs(game.playerVelocity.y - Math.SQRT1_2) < 1e-6)

  game.player = { x: 454, y: 42 }
  game.step(1 / 120, { dx: 1, dy: -1, fire: false, bomb: false })
  assert.deepEqual(game.playerVelocity, { x: 0, y: 0 })
})

test('jet attitude smoothly banks, yaws and pitches in response to horizontal, vertical and diagonal motion', () => {
  const attitude = new JetAttitude()
  const level = attitude.pose()
  assert.equal(level.roll, 0)
  assert.equal(level.pitch, 0)
  assert.equal(level.yaw, 0)
  assert.ok(Math.abs(level.scaleX - 1.13) < 1e-6)
  assert.ok(Math.abs(level.scaleY - 1.12) < 1e-6)
  assert.equal(level.throttle, 1)

  // Bank right: positive roll & yaw, foreshortened span, raised left wing wider than dipped right wing.
  for (let i = 0; i < 60; i++) attitude.update(1, 0, 1 / 60)
  const right = attitude.pose()
  assert.ok(right.roll > 0.9 && right.yaw > 0.24)
  assert.ok(right.scaleX < level.scaleX)
  assert.ok(right.leftWingScale > right.rightWingScale)
  assert.ok(right.wingSkewY > 0 && right.canopyDx > 0 && right.finTipDx > 0)
  assert.ok(right.vapor > 0.5)

  // Surge up: negative pitch, elongated silhouette, roaring afterburner throttle, forward canopy/fin shift.
  for (let i = 0; i < 60; i++) attitude.update(0, -1, 1 / 60)
  const up = attitude.pose()
  assert.ok(up.pitch < -0.9 && Math.abs(up.yaw) < 0.02)
  assert.ok(up.scaleY > level.scaleY)
  assert.ok(up.throttle > 1.7)
  assert.ok(up.canopyDy < 0 && up.finTipDy < 0 && up.shadowDy < level.shadowDy)

  // Pull down: positive nose-up pitch, foreshortened length, cut throttle, aft canopy/fin parallax.
  for (let i = 0; i < 60; i++) attitude.update(0, 1, 1 / 60)
  const down = attitude.pose()
  assert.ok(down.pitch > 0.9)
  assert.ok(down.scaleY < level.scaleY * 0.82)
  assert.ok(down.throttle < 0.45)
  assert.ok(down.canopyDy > 0 && down.finTipDy > 0 && down.shadowDy > level.shadowDy)

  // Down-left combat flare couples roll, pitch and a wider yaw angle than up-left climb.
  const climb = new JetAttitude()
  const flare = new JetAttitude()
  for (let i = 0; i < 60; i++) {
    climb.update(-Math.SQRT1_2, -Math.SQRT1_2, 1 / 60)
    flare.update(-Math.SQRT1_2, Math.SQRT1_2, 1 / 60)
  }
  assert.ok(climb.pose().yaw < 0 && flare.pose().yaw < climb.pose().yaw)
  assert.ok(climb.pose().scaleY > flare.pose().scaleY)
  assert.ok(climb.pose().throttle > flare.pose().throttle)

  // Releasing controls smoothly returns to level flight, even across coarse frame deltas.
  for (let i = 0; i < 20; i++) attitude.update(0, 0, 0.1)
  const settled = attitude.pose()
  assert.ok(Math.abs(settled.roll) < 1e-3 && Math.abs(settled.pitch) < 1e-3 && Math.abs(settled.yaw) < 1e-3)

  // Hardpoint projection stays symmetric when level and tracks bank/yaw when turning.
  const leftLevel = jetWingPoint(level, 300, 360, -15.5, -11.5)
  const rightLevel = jetWingPoint(level, 300, 360, 15.5, -11.5)
  assert.ok(Math.abs(leftLevel.x + rightLevel.x - 600) < 1e-6)
  assert.ok(Math.abs(leftLevel.y - rightLevel.y) < 1e-6)
  const noseRight = jetBodyPoint(right, 300, 360, 0, -23.5)
  assert.ok(noseRight.x > 300)
})

if (process.env.CAMPAIGN_BALANCE) test('campaign balance across reaction speeds', () => {
  for (const [i, stage] of stages.entries()) {
    const wins = []
    const weapon = ['slug', 'salvo', 'drones', 'laser', 'tracker', 'swarm'][i]
    const owned = ['slug', 'salvo', 'drones', 'laser', 'tracker', 'swarm'].slice(0, i + 1)
    for (const [reaction, noise] of [[34, 24], [18, 12], [8, 3]]) {
      for (let seed = 1; seed <= 20; seed++) {
        const game = new Combat(weapon, stage, { owned, bombs: Math.min(4, i), horizon: i >= 4 })
        fly(game, reaction, noise, seed)
        if (game.status === 'won') wins.push(game.credits + stage.bonus)
      }
    }
    wins.sort((a, b) => a - b)
    const median = wins.length ? (wins[Math.floor((wins.length - 1) / 2)] + wins[Math.floor(wins.length / 2)]) / 2 : 0
    console.log(stage.place, weapon, wins.length + '/60 clears, median', median, 'CR')
    assert.ok(wins.length > 0)
  }
})

test('bosses glide through the half and quarter hull phase changes instead of jumping', () => {
  for (const stage of [...stages, undefined]) {
    const game = new Combat('slug', stage)
    const boss = { ...opponent('boss'), y: -59, age: 0, hp: 1000, maxHp: 1000, nextVolley: Infinity }
    let largest = 0
    for (let i = 0; i < 120 * 40; i++) {
      boss.hp = i < 120 * 20 ? 1000 : i < 120 * 30 ? 480 : 240
      const { x, y } = boss
      boss.age += 1 / 120
      game.advanceBoss(boss, 1 / 120)
      game.rails.length = game.shots.length = 0
      if (i > 120 * 2.2) largest = Math.max(largest, Math.hypot(boss.x - x, boss.y - y))
    }
    // Kestrel's runs are fast by design; a teleport would still be far beyond this.
    const limit = stage?.terrain === 'valley' ? 10 : 4
    assert.ok(largest < limit, `${stage?.place ?? 'Arcade'} boss moved ${largest.toFixed(1)}px in one frame`)
  }
})

const idle = game => game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false })

test('boss armor turns away every gun and beam, but nukes and the Horizon collapse breach it', () => {
  for (const loadout of ['slug', 'laser', 'tracker', 'swarm', 'drones', 'spread', 'salvo']) {
    const game = new Combat(loadout)
    const boss = { ...opponent('boss'), hp: 500, maxHp: 500, armored: true, nextVolley: Infinity }
    game.enemies.push(boss)
    game.advanceBoss = () => {}
    let deflected = 0
    for (let i = 0; i < 240; i++) {
      fire(game)
      deflected += game.events.filter(e => e.kind === 'deflect').length
    }
    assert.equal(boss.hp, 500, loadout)
    assert.ok(deflected > 0, loadout)
  }
  const game = new Combat('slug', stages[0], { ...readPilot('campaign'), bombs: 1 })
  const boss = { ...opponent('boss'), hp: 500, maxHp: 500, armored: true, nextVolley: Infinity }
  game.enemies.push(boss)
  game.advanceBoss = () => {}
  game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: true })
  for (let i = 0; i < 130; i++) idle(game)
  assert.equal(boss.hp, 468)
})

test('barriers stop rounds from both sides and cut beams short, while lobbed shells fly over', () => {
  const wall = { x: 240, y: 330, w: 60, h: 16, style: 'column' }
  const game = new Combat('laser')
  game.barriers.push(wall)
  const boss = { ...opponent('boss'), hp: 500, maxHp: 500, nextVolley: Infinity }
  game.enemies.push(boss)
  game.advanceBoss = () => {}
  for (let i = 0; i < 120; i++) fire(game)
  assert.equal(boss.hp, 500)
  assert.ok(game.beams.every(b => b.stop === wall.y + wall.h))
  game.shots.push({ kind: 'orb', weapon: 'bullet', x: 240, y: 250, vx: 0, vy: 260 })
  game.shots.push({ kind: 'orb', weapon: 'plasma', x: 240, y: 250, vx: 0, vy: 260, lobbed: true })
  for (let i = 0; i < 60; i++) idle(game)
  const left = game.shots.filter(s => s.kind === 'orb')
  assert.equal(left.length, 1)
  assert.equal(left[0].lobbed, true)
  game.barriers.length = 0
  for (let i = 0; i < 60; i++) fire(game)
  assert.ok(boss.hp < 500)
})

test('a free segment rail strikes only along its own span', () => {
  for (const [x, y, hurt] of [[200, 400, true], [300, 400, false], [200, 560, false]]) {
    const game = new Combat('slug', stages[1])
    const boss = { ...opponent('boss'), nextVolley: Infinity }
    game.enemies.push(boss)
    game.advanceBoss = () => {}
    Object.assign(game.player, { x, y })
    game.rails.push({ boss, from: { x: 100, y: 400 }, target: { x: 260, y: 400 }, segment: true, gun: 0, halfWidth: 8, warning: .2, countdown: .2 })
    for (let i = 0; i < 40; i++) idle(game)
    assert.equal(game.hp < 100, hurt, `${x},${y}`)
  }
})

test('a boss that dives below the screen stays in the fight with its rails armed', () => {
  const game = new Combat('slug', stages[1])
  const boss = { ...opponent('boss'), y: 720, nextVolley: Infinity }
  game.enemies.push(boss)
  game.advanceBoss = () => {}
  game.rails.push({ boss, from: { x: 100, y: 300 }, target: { x: 300, y: 300 }, segment: true, gun: 0, warning: .5, countdown: .5 })
  for (let i = 0; i < 30; i++) idle(game)
  assert.ok(game.enemies.includes(boss))
  assert.equal(game.rails.length, 1)
})

const gatekeeper = (hp = 410) => {
  const game = new Combat('slug', stages[0])
  const boss = { ...opponent('boss'), y: -59, age: 0, hp, maxHp: 410, nextVolley: Infinity }
  game.enemies.push(boss)
  return { game, boss }
}

test('Gatekeeper closes five shutters, parks over the open lane and keeps the jet below the row', () => {
  const { game, boss } = gatekeeper()
  for (let i = 0; i < 120 * 4; i++) game.step(1 / 120, { dx: 0, dy: -1, fire: false, bomb: false })
  assert.deepEqual(game.tollGate.open, [2])
  assert.equal(game.barriers.length, 5)
  assert.ok(game.barriers.every(b => b.style === 'shutter' && b.y === gateRow))
  assert.ok(Math.abs(boss.x - laneX(2)) < 1)
  assert.ok(game.player.y >= gateRow + 44)
})

test('Gatekeeper only takes damage through the open lane', () => {
  for (const lane of [2, 4]) {
    const { game, boss } = gatekeeper()
    for (let i = 0; i < 120 * 4; i++) tick(game)
    game.player.x = laneX(lane)
    for (let i = 0; i < 120; i++) fire(game)
    assert.equal(boss.hp < 410, lane === 2, 'lane ' + lane)
  }
})

test('Gatekeeper lamps warn before the gate moves, and he arrives as it opens', () => {
  const { game, boss } = gatekeeper()
  let warned
  for (let i = 0; i < 120 * 8.2 && !warned; i++) {
    tick(game)
    if (game.tollGate?.next) warned = { at: boss.age, lane: game.tollGate.next[0] }
  }
  assert.ok(warned)
  assert.deepEqual(game.tollGate.open, [2])
  assert.notEqual(Math.abs(warned.lane - 2), 1)
  while (game.tollGate.next) tick(game)
  assert.deepEqual(game.tollGate.open, [warned.lane])
  assert.ok(boss.age - warned.at >= 1.29)
  assert.ok(Math.abs(boss.x - laneX(warned.lane)) < 12)
})

test('in phase two the shutters fire down the lane the jet hides in, never an open lane', () => {
  for (const lane of [0, 2]) {
    const { game, boss } = gatekeeper()
    for (let i = 0; i < 120 * 4; i++) tick(game)
    boss.hp = 200
    game.player.x = laneX(lane)
    game.rails.length = 0
    tick(game)
    const beams = game.rails.filter(r => r.from)
    assert.equal(beams.length, lane === 2 ? 0 : 1)
    if (beams.length) assert.equal(beams[0].target.x, laneX(lane))
  }
})

test('in overdrive two lanes open and a toll boat plugs the one Gatekeeper covers', () => {
  const { game, boss } = gatekeeper()
  for (let i = 0; i < 120 * 4; i++) tick(game)
  boss.hp = 90
  for (let i = 0; i < 120 * 6; i++) tick(game)
  assert.equal(game.tollGate.open.length, 2)
  const tug = game.enemies.find(e => e.kind === 'tug')
  assert.ok(tug)
  assert.ok(game.tollGate.open.some(lane => Math.abs(laneX(lane) - tug.x) < 30))
})

test('in overdrive Gatekeeper stays over the lane he warned about, and every shift opens a new pair', () => {
  const { game, boss } = gatekeeper(90)
  game.invincible = 1000
  let shifts = 0
  for (let i = 0; i < 120 * 40; i++) {
    const before = game.tollGate && [...game.tollGate.open]
    idle(game)
    if (!before || before.join() === game.tollGate.open.join()) continue
    shifts++
    assert.ok(Math.abs(boss.x - laneX(game.tollGate.open[0])) < 12)
    if (before.length > 1) assert.notDeepEqual([...before].sort(), [...game.tollGate.open].sort())
  }
  assert.ok(shifts > 6)
})

test('the red-nose rail always finishes before the gate moves', () => {
  for (const hp of [410, 200]) {
    const { game, boss } = gatekeeper(hp)
    boss.nextVolley = 2.2
    game.invincible = 1000
    game.waves.length = 0
    let fired = 0
    for (let i = 0; i < 120 * 60; i++) {
      idle(game)
      for (const rail of game.rails) {
        if (rail.boss !== boss || rail.from) continue
        fired++
        assert.ok(!game.tollGate.next)
        assert.ok(Math.abs(boss.x - rail.target.x) < 4)
      }
    }
    assert.ok(fired > 0)
  }
})

test('the gate and columns ease the jet aside instead of teleporting it', () => {
  for (const [stage, x, y] of [[0, 240, 100], [3, columnSites[0], columnRow]]) {
    const game = new Combat('slug', stages[stage])
    game.enemies.push({ ...opponent('boss'), y: -59, age: 0, nextVolley: Infinity })
    game.invincible = 1000
    Object.assign(game.player, { x, y })
    let largest = 0
    for (let i = 0; i < 120 * 3; i++) {
      const last = { ...game.player }
      idle(game)
      largest = Math.max(largest, Math.hypot(game.player.x - last.x, game.player.y - last.y))
    }
    assert.ok(largest > 0 && largest < 6, String(largest))
  }
})

test('the open wing beam still hits when a barrier cuts the nearer one, and hugging a barrier blocks it', () => {
  for (const [wallX, hit] of [[260, true], [240, false]]) {
    const game = new Combat('laser')
    const boss = { ...opponent('boss'), x: 245, hp: 500, maxHp: 500, nextVolley: Infinity }
    game.enemies.push(boss)
    game.advanceBoss = () => {}
    game.barriers.push({ x: wallX, y: hit ? 330 : 520, w: hit ? 14 : 20, h: 30, style: 'shutter' })
    game.fireLaser('laser')
    assert.equal(boss.hp, hit ? 497 : 500)
  }
})

test('Eclipse arcs cannot reach Gatekeeper through closed shutters', () => {
  for (const lane of [2, 4]) {
    const { game, boss } = gatekeeper()
    game.waves.length = 0
    for (let i = 0; i < 120 * 4; i++) idle(game)
    game.player.x = laneX(lane)
    game.loadout = 'eclipse'
    game.eclipse.charge = 1.8
    idle(game)
    assert.equal(boss.hp < 410, lane === 2)
  }
})

const sandstorm = (hp = 960) => {
  const game = new Combat('slug', stages[3], { ...readPilot('campaign'), bombs: 1 })
  const boss = { ...opponent('boss'), y: -59, age: 0, hp, maxHp: 960, nextVolley: Infinity }
  game.enemies.push(boss)
  for (let i = 0; i < 120 * 2.5; i++) idle(game)
  return { game, boss }
}

test('four Citadel columns shelter the jet from curtain fire and cannot be flown through', () => {
  const { game } = sandstorm()
  assert.deepEqual(game.barriers.map(b => b.x), columnSites)
  game.player.x = columnSites[1]
  game.player.y = 536
  game.shots.push({ kind: 'orb', weapon: 'bullet', x: columnSites[1], y: 250, vx: 0, vy: 200 })
  for (let i = 0; i < 180; i++) idle(game)
  assert.equal(game.hp, 100)
  for (let i = 0; i < 120; i++) game.step(1 / 120, { dx: 0, dy: -1, fire: false, bomb: false })
  assert.ok(game.player.y >= columnRow + 30 + 18)
})

test('Sandstorm leads the jet with a single extra phase-one mortar at twelve seconds', () => {
  const { game, boss } = sandstorm()
  game.waves.length = 0
  while (boss.age < 11.8) idle(game)
  assert.equal(game.shots.length, 0)
  for (let i = 0; i < 36; i++) game.step(1 / 120, { dx: .5, dy: 0, fire: false, bomb: false })
  assert.equal(game.shots.length, 1)
  assert.ok(game.shots[0].land.x > game.player.x)
})

test('Sandstorm mortars arc over the columns and only burst where they land', () => {
  const { game, boss } = sandstorm()
  game.player.x = columnSites[1]
  boss.nextVolley = boss.age
  idle(game)
  game.shots = game.shots.filter(s => s.lobbed)
  const shell = game.shots[0]
  assert.ok(shell)
  assert.ok(Math.abs(shell.land.x - columnSites[1]) < 1)
  let landed = false
  for (let i = 0; i < 120 * 1.3; i++) {
    const before = game.hp
    idle(game)
    if (game.hp < before) assert.ok(game.events.some(e => e.kind === 'mortar'))
    landed ||= game.events.some(e => e.kind === 'mortar')
  }
  assert.ok(landed)
  assert.equal(game.hp, 84)
})

test('the demolition beam brings down the column nearest the jet and leaves two standing, then one in overdrive', () => {
  const { game, boss } = sandstorm()
  boss.hp = 400
  game.invincible = 100
  for (let i = 0; i < 120 * 20; i++) {
    game.player.x = game.barriers[0]?.x ?? 240
    idle(game)
  }
  assert.equal(game.barriers.length, 2)
  assert.equal(game.rubble.length, 2)
  boss.hp = 200
  for (let i = 0; i < 120 * 12; i++) idle(game)
  assert.equal(game.barriers.length, 1)
})

test('a nuke cancels the demolition and saves the column', () => {
  const { game, boss } = sandstorm()
  boss.hp = 400
  idle(game)
  assert.ok(game.barriers.some(b => b.doomed !== undefined))
  game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: true })
  for (let i = 0; i < 130; i++) idle(game)
  assert.equal(game.rails.length, 0)
  assert.ok(game.barriers.every(b => b.doomed === undefined))
  assert.equal(game.barriers.length, 4)
})

const kestrel = (hp = 560) => {
  const game = new Combat('slug', stages[1])
  const boss = { ...opponent('boss'), y: -59, age: 0, hp, maxHp: 560, nextVolley: Infinity }
  game.enemies.push(boss)
  game.invincible = 1000
  return { game, boss }
}

test('Kestrel perches open to fire, marks its run, then rips through it armored', () => {
  const { game, boss } = kestrel()
  for (let i = 0; i < 120 * 2.5; i++) fire(game)
  assert.ok(boss.hp < 560)
  assert.ok(Math.abs(boss.y - perchY) < 6)
  while (!boss.run) tick(game)
  const { at, from } = boss.run
  assert.ok(at - boss.age >= .79)
  while (boss.age < at - .01) tick(game)
  assert.ok(Math.hypot(boss.x - from.x, boss.y - from.y) < 1)
  for (let i = 0; i < 30; i++) tick(game)
  assert.ok(boss.armored)
  const hp = boss.hp
  game.player.x = boss.x
  for (let i = 0; i < 20; i++) fire(game)
  assert.equal(boss.hp, hp)
  while (boss.run) tick(game)
  assert.ok(!boss.armored)
  assert.ok(Math.abs(boss.x - (from.x < 240 ? 370 : 110)) < 1)
})

test('the contrail ignites a fuse after Kestrel passes and burns only along its path', () => {
  const { game, boss } = kestrel()
  game.invincible = 0
  game.player.x = 60
  game.player.y = 590
  while (!boss.run || boss.age < boss.run.at + .3) tick(game)
  const segments = game.rails.filter(r => r.segment)
  assert.ok(segments.length >= 3)
  assert.ok(segments.every(r => r.countdown > 0 && r.warning === 1.25))
  const hot = segments[2]
  const mid = { x: (hot.from.x + hot.target.x) / 2, y: (hot.from.y + hot.target.y) / 2 }
  Object.assign(game.player, mid)
  boss.run.at += 100
  for (let i = 0; i < 120 * 1.3; i++) {
    const before = game.hp
    tick(game)
    if (game.hp < before) assert.ok(hot.countdown <= 0)
  }
  assert.ok(game.hp < 100)
})

test('Kestrel stoops in phase one, weaves in phase two and lassos the jet in overdrive on a shorter fuse', () => {
  const kinds = []
  for (const hp of [560, 260, 120]) {
    const { game, boss } = kestrel(hp)
    const seen = new Set()
    let fuse
    for (let i = 0; i < 120 * 14; i++) {
      tick(game)
      if (boss.run) seen.add(boss.run.kind)
      fuse ??= game.rails.find(r => r.segment)?.warning
    }
    kinds.push([[...seen].sort().join('+'), fuse])
  }
  assert.deepEqual(kinds, [['stoop', 1.25], ['weave', 1.05], ['lasso+weave', .9]])
})

const riptide = (hp = 740) => {
  const game = new Combat('slug', stages[2])
  const boss = { ...opponent('boss'), y: -59, age: 0, hp, maxHp: 740, nextVolley: Infinity }
  game.enemies.push(boss)
  game.invincible = 1000
  return { game, boss }
}

test('Riptide warns a sustained pursuer before the three-shot counterattack', () => {
  const { game, boss } = riptide()
  game.waves.length = 0
  const follow = frames => {
    for (let i = 0; i < frames; i++) {
      game.player.x = boss.x
      idle(game)
    }
  }
  follow(280)
  assert.equal(boss.aligned, undefined)
  follow(250)
  assert.ok(boss.aligned >= 2)
  game.player.x = 40
  idle(game)
  assert.equal(boss.aligned, 0)
  follow(315)
  assert.equal(game.shots.length, 0)
  follow(5)
  assert.equal(game.shots.filter(s => s.weapon === 'plasma').length, 3)
})

test('Riptide drags the jet and hostile rounds sideways, but only below the waterline', () => {
  const { game } = riptide()
  for (let i = 0; i < 120 * 2.5; i++) idle(game)
  game.player.x = 240
  const deep = { kind: 'orb', weapon: 'pulse', x: 100, y: waterline + 40, vx: 0, vy: 0 }
  const dry = { ...deep, y: waterline - 40 }
  game.shots.push(deep, dry)
  for (let i = 0; i < 60; i++) idle(game)
  assert.ok(Math.abs(game.player.x - 240 - currentSpeed / 2) < 2)
  assert.ok(Math.abs(deep.x - 100 - currentSpeed / 2) < 2)
  assert.equal(dry.x, 100)
})

test('a jet can hold its position against the current', () => {
  const { game } = riptide()
  for (let i = 0; i < 120 * 2.5; i++) idle(game)
  const { x } = game.player
  for (let i = 0; i < 60; i++) game.step(1 / 120, { dx: -1, dy: 0, fire: false, bomb: false })
  assert.ok(game.player.x < x - 50)
})

test('the current warns before it turns and eases through the flip', () => {
  const { game } = riptide()
  while (!game.tide?.next) idle(game)
  const { age, dirs } = game.tide
  const flow = () => game.drift(240, 500).x
  let last = flow(), jolt = 0
  while (game.tide.next) idle(game)
  assert.ok(game.tide.age - age >= .79)
  assert.equal(game.tide.dirs[0], -dirs[0])
  for (let i = 0; i < 90; i++) {
    idle(game)
    jolt = Math.max(jolt, Math.abs(flow() - last))
    last = flow()
  }
  assert.ok(jolt < 5)
  assert.equal(Math.sign(last), -dirs[0])
})

test('Riptide opposes two bands in phase two, then opens a rip that feeds a beam down the channel', () => {
  const { game, boss } = riptide(370)
  while (game.tide?.dirs.length !== 2) idle(game)
  for (let i = 0; i < 80; i++) idle(game)
  assert.equal(Math.sign(game.drift(240, bandSplit - 20).x), -Math.sign(game.drift(240, bandSplit + 20).x))
  const beams = () => game.rails.filter(r => r.boss === boss)
  assert.equal(beams().length, 0)
  boss.hp = 180
  while (!game.tide.rip) idle(game)
  for (let i = 0; i < 80; i++) idle(game)
  assert.ok(game.drift(80, 500).x > 0 && game.drift(400, 500).x < 0)
  assert.ok(game.drift(240, 500).y < 0)
  while (!beams().length) idle(game)
  assert.equal(beams()[0].tint, 'cyan')
  assert.equal(beams()[0].target.x, 240)
  for (let i = 0; i < 120 * 8; i++) idle(game)
  assert.ok(game.tide.rip)
})

const nightfall = (hp = stages[4].hp, bombs = 0) => {
  const game = new Combat('slug', stages[4], { ...readPilot('campaign'), bombs })
  const boss = { ...opponent('boss'), y: -59, age: 0, hp, maxHp: stages[4].hp, nextVolley: Infinity }
  game.enemies.push(boss)
  // Keep escorts and seekers out so only the uplinks can touch the jet.
  game.bossEscort = game.bossSpecial = () => {}
  game.waves.length = 0
  game.invincible = 1000
  game.player.x = 140
  while (!game.uplink) idle(game)
  return { game, boss, links: () => game.uplink.links }
}
const wireX = (game, { head, anchor }) => head.x + (anchor.x - head.x) * (game.player.y - head.y) / (anchor.y - head.y)
const riseLinks = game => { for (let i = 0; i < 120 * .85; i++) idle(game) }
const cutLinks = game => {
  for (let i = 0; i < 120 * 10 && game.uplink.links.some(l => !l.cut); i++) {
    const safe = game.uplink.links.find(l => !l.cut && !game.linkArmed(l))
    game.player.x = safe ? wireX(game, safe) : 140
    idle(game)
  }
}

test('Nightfall stays shielded until the jet has flown through every uplink', () => {
  const { game, boss, links } = nightfall()
  riseLinks(game)
  for (let i = 0; i < 60; i++) {
    game.player.x = 140
    fire(game)
  }
  assert.ok(boss.armored)
  assert.ok(links().every(l => !l.cut))
  game.player.x = wireX(game, links()[0])
  idle(game)
  assert.deepEqual(links().map(l => !!l.cut), [true, false])
  assert.ok(game.events.some(e => e.kind === 'cut'))
  assert.ok(boss.armored)
  cutLinks(game)
  assert.equal(boss.armored, false)
  const { hp } = boss
  for (let i = 0; i < 120; i++) {
    game.player.x = boss.x
    fire(game)
  }
  assert.ok(boss.hp < hp)
})

test('an uplink that is still rising cannot be cut', () => {
  const { game, links } = nightfall()
  for (let i = 0; i < 60; i++) {
    game.player.x = wireX(game, links()[0])
    idle(game)
  }
  assert.ok(links().every(l => !l.cut))
  for (let i = 0; i < 60; i++) {
    game.player.x = wireX(game, links()[0])
    idle(game)
  }
  assert.ok(links()[0].cut)
})

test('a live uplink cannot be cut and burns whoever sits on it when it fires', () => {
  const { game, links } = nightfall()
  while (!links().some(l => game.linkArmed(l))) idle(game)
  const live = links().find(l => game.linkArmed(l))
  game.invincible = 0
  while (live.rail.countdown > 0) {
    assert.equal(game.hp, 100)
    game.player.x = wireX(game, live)
    idle(game)
  }
  for (let i = 0; i < 20; i++) {
    game.player.x = wireX(game, live)
    idle(game)
  }
  assert.equal(game.hp, 84)
  assert.ok(!live.cut)
})

test('a nuke disarms a live uplink, which can then be cut', () => {
  const { game, links } = nightfall(stages[4].hp, 1)
  while (!links().some(l => game.linkArmed(l))) idle(game)
  const live = links().find(l => game.linkArmed(l))
  live.rail.countdown = live.rail.warning = 5
  game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: true })
  while (game.bomb) idle(game)
  assert.ok(!game.linkArmed(live))
  game.player.x = wireX(game, live)
  idle(game)
  assert.ok(live.cut)
})

test('Nightfall raises more uplinks each phase and always leaves one safe while several stand', () => {
  for (const [hp, count, open] of [[stages[4].hp, 2, 10], [stages[4].hp / 2, 3, 8.5], [stages[4].hp / 4, 4, 8]]) {
    const { game, boss, links } = nightfall(hp)
    assert.equal(links().length, count)
    let armed = 0
    for (let i = 0; i < 120 * 12; i++) {
      game.player.x = 140
      game.player.y = 330
      idle(game)
      const standing = links().filter(l => !l.cut)
      const live = standing.filter(l => game.linkArmed(l)).length
      armed = Math.max(armed, live)
      if (standing.length > 1) assert.ok(live < standing.length)
    }
    assert.equal(armed, count === 4 ? 2 : 1)
    game.player.y = 536
    cutLinks(game)
    assert.equal(boss.armored, false)
    const { age } = boss
    while (!boss.armored) idle(game)
    assert.ok(Math.abs(boss.age - age - open) < .05)
    assert.equal(links().length, count)
    assert.ok(links().every(l => !l.cut))
  }
})

const echo = (hp = stages[5].hp, gear) => {
  const game = new Combat('slug', stages[5], gear)
  game.waves.length = 0
  const boss = { ...opponent('boss'), y: -59, age: 0, hp, maxHp: stages[5].hp, nextVolley: 2.2 }
  game.enemies.push(boss)
  game.invincible = 1000
  return { game, boss }
}
const recorded = game => game.shots.filter(s => s.tape !== undefined)

test('Echo is armored while he records and only opens his core for the rewind', () => {
  const { game, boss } = echo()
  while (boss.age < 2.3) idle(game)
  assert.ok(!boss.armored)
  while (!game.tape) idle(game)
  game.player.x = 240
  for (let i = 0; i < 120 * 14; i++) {
    game.player.x = boss.x
    const { hp } = boss
    fire(game)
    assert.equal(!boss.armored, game.tape.rewinding)
    if (boss.hp < hp) assert.ok(game.tape.rewinding)
  }
  assert.ok(boss.hp < boss.maxHp)
})

test('recorded rounds retrace their path into the guns, some from below the screen, while Echo flies his own path back', () => {
  const { game, boss } = echo()
  const path = []
  while (!recorded(game).length) {
    idle(game)
    if (game.tape) path.push({ t: game.tape.t, x: boss.x })
  }
  const [round] = recorded(game)
  const start = { x: round.x, y: round.y }
  while (!game.tape.rewinding) {
    path.push({ t: game.tape.t, x: boss.x })
    idle(game)
  }
  const { vx, vy } = round
  assert.ok(vy < 0)
  assert.ok(recorded(game).some(s => s.y > 658))
  let nearest = Infinity
  while (game.tape.rewinding) {
    const then = path.reduce((a, b) => Math.abs(a.t - game.tape.t) < Math.abs(b.t - game.tape.t) ? a : b)
    assert.ok(Math.abs(then.x - boss.x) < 2)
    if (game.shots.includes(round)) nearest = Math.hypot(round.x - start.x, round.y - start.y)
    assert.deepEqual([round.vx, round.vy], [vx, vy])
    idle(game)
  }
  assert.ok(nearest < 6)
  assert.equal(recorded(game).length, 0)
})

test('a phase two rail burns again in violet on the line it was recorded on', () => {
  const { game } = echo(stages[5].hp / 2)
  const strikes = { jade: [], violet: [] }
  while (!game.tape) idle(game)
  while (!game.tape.rewinding || game.tape.t > .1) {
    idle(game)
    if (game.events.some(e => e.kind === 'rail')) {
      const rail = game.rails.find(r => r.countdown <= 0)
      const { x, ux, uy } = railPath(rail)
      strikes[rail.tint].push({ x, slope: ux / uy, t: game.tape.t, warning: rail.warning })
    }
  }
  assert.equal(strikes.jade.length, 1)
  assert.equal(strikes.violet.length, 1)
  const [first, second] = [strikes.jade[0], strikes.violet[0]]
  assert.ok(Math.abs(first.t - second.t) < .05)
  assert.ok(Math.abs(first.x - second.x) < 6)
  assert.ok(Math.abs(first.slope - second.slope) < .03)
  assert.equal(second.warning, first.warning)
})

test('in overdrive Echo records more rails and fires live sabots over the rewind', () => {
  const { game } = echo(stages[5].hp / 4)
  while (!game.tape) idle(game)
  while (!game.tape.rewinding) idle(game)
  assert.ok(game.tape.cues.length + game.rails.filter(r => r.tint === 'violet').length >= 3)
  let live = false
  while (game.tape.rewinding) {
    idle(game)
    live ||= game.shots.some(s => s.kind === 'orb' && s.tape === undefined && s.weapon === 'sabot' && s.vy > 0)
  }
  assert.ok(live)
})

test('Echo leaves enough warning to replay each overdrive rail on its own line', () => {
  const { game } = echo(stages[5].hp / 4)
  while (!game.tape) idle(game)
  const strikes = []
  while (!game.tape.rewinding || game.tape.t > .1) {
    idle(game)
    for (const rail of game.rails) {
      if (rail.countdown > 0 || rail.countdown <= -1 / 120) continue
      assert.equal(rail.warning, 1.01)
      const path = railPath(rail)
      if (rail.tint === 'jade') strikes.push(path)
      else {
        const original = strikes.pop()
        assert.ok(Math.abs(path.x - original.x) < 6)
        assert.ok(Math.abs(path.ux - original.ux) < .03)
      }
    }
  }
  assert.equal(strikes.length, 0)
})

test('a nuke wipes the tape, so nothing it cleared comes back in the rewind', () => {
  const { game, boss } = echo(stages[5].hp / 2, { ...readPilot('campaign'), bombs: 1 })
  while (!game.tape || game.tape.t < .9) idle(game)
  assert.ok(recorded(game).length && game.tape.cues.length)
  game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: true })
  while (game.bomb) idle(game)
  assert.equal(boss.hp, stages[5].hp / 2 - 32)
  assert.equal(game.tape.cues.length, 0)
  assert.equal(recorded(game).length, 0)
  while (!game.tape.rewinding) idle(game)
  while (game.tape.rewinding) {
    idle(game)
    assert.ok(game.rails.every(r => r.tint !== 'violet'))
  }
})

test('the Horizon and Eclipse take recorded rounds for good', () => {
  const { game } = echo(stages[5].hp, { ...readPilot('campaign'), horizon: true })
  while (!game.tape || game.tape.t < 1.5) idle(game)
  game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false, horizon: true })
  while (game.well) idle(game)
  assert.equal(recorded(game).length, 0)
  const again = echo()
  while (!again.game.tape?.rewinding) idle(again.game)
  const round = recorded(again.game).find(s => s.y < 600 && s.y > 100 && s.x > 40 && s.x < 440)
  again.game.loadout = 'eclipse'
  again.game.player.x = round.x
  again.game.player.y = round.y
  fire(again.game)
  assert.ok(again.game.eclipse.captured > 0)
  assert.ok(!again.game.shots.includes(round))
})

test('Riptide leaves the gap where the water carries it beside the jet', () => {
  for (const hp of [740, 370]) {
    for (const x of [120, 240, 360]) {
      const { game, boss } = riptide(hp)
      game.waves.length = 0
      game.bossEscort = () => {}
      boss.nextVolley = 2.2
      const curtains = []
      let known = new Set()
      for (let i = 0; i < 120 * 24; i++) {
        Object.assign(game.player, { x, y: 536 })
        const volley = boss.volleys
        idle(game)
        const fresh = game.shots.filter(s => s.weapon === 'pulse' && !known.has(s))
        known = new Set(game.shots)
        if (fresh.length) curtains.push({ gap: x + (volley % 2 ? 46 : -46), shots: fresh, nearest: Infinity })
        for (const c of curtains) {
          for (const s of c.shots) if (Math.abs(s.y - 536) < 1.5) c.nearest = Math.min(c.nearest, Math.abs(s.x - c.gap))
        }
      }
      assert.ok(curtains.length > 10)
      const open = curtains.filter(c => c.nearest > 20).length
      assert.ok(open / curtains.length > .9, `${hp} at ${x}: ${open} of ${curtains.length}`)
    }
  }
})

test('the rip beam reaches a jet that lets the channel lift it', () => {
  const { game } = riptide(180)
  while (!game.tide?.rip) idle(game)
  game.player.x = 240
  for (let i = 0; i < 120 * 8; i++) idle(game)
  assert.ok(game.player.y < waterline + 1)
  game.bossVolley = game.bossEscort = () => {}
  game.shots.length = game.waves.length = 0
  game.enemies = game.enemies.filter(e => e.kind === 'boss')
  game.invincible = 0
  for (let i = 0; i < 120 * 6; i++) idle(game)
  assert.ok(game.hp < 100)
})

test('the middle of a lasso is a refuge', () => {
  for (const x of [150, 240, 330]) {
    const { game, boss } = kestrel(120)
    game.waves.length = 0
    game.bossEscort = () => {}
    while (boss.run?.kind !== 'lasso') {
      Object.assign(game.player, { x, y: 430 })
      idle(game)
    }
    game.invincible = 0
    Object.assign(game.player, boss.run.via)
    while (boss.run) idle(game)
    for (let i = 0; i < 120 * 1.3; i++) idle(game)
    assert.equal(game.hp, 100)
  }
})

test('the Horizon breaks off a run and Kestrel climbs back without jumping', () => {
  for (const lead of [-.3, .7]) {
    const game = new Combat('slug', stages[1], { ...readPilot('campaign'), horizon: true })
    const boss = { ...opponent('boss'), y: -59, age: 0, hp: 560, maxHp: 560, nextVolley: Infinity }
    game.enemies.push(boss)
    game.waves.length = 0
    while (!boss.run || boss.age < boss.run.at + lead) idle(game)
    game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false, horizon: true })
    let largest = 0
    while (game.well || !boss.run) {
      const { x, y } = boss
      idle(game)
      largest = Math.max(largest, Math.hypot(boss.x - x, boss.y - y))
      if (game.well) assert.ok(!boss.run && !boss.armored && !game.rails.length)
    }
    assert.ok(largest < 10, String(largest))
    assert.ok(Math.abs(boss.run.from.y - perchY) < 8)
  }
})

test('Kestrel never charges his guns for a run and always warns before the first volley after it', () => {
  const { game, boss } = kestrel()
  boss.nextVolley = 2.2
  let landed = 0, ran = false
  for (let i = 0; i < 120 * 40; i++) {
    const { volleys } = boss
    idle(game)
    if (boss.run) {
      assert.equal(boss.windup, 0)
      ran = true
      landed = boss.age
    }
    if (ran && boss.volleys > volleys) assert.ok(boss.age - landed >= .5)
  }
  assert.ok(ran)
})
