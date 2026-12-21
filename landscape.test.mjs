import assert from 'node:assert/strict'
import test from 'node:test'
import { Combat, gatekeeperArrival, scrollSpeed, vertical, viewHeight } from './src/combat.ts'
import { stages } from './src/campaign.ts'
import { caption, coast, focalOffset, sites } from './src/landscapes/istanbul.ts'
import { sectionCache, sectionHeight } from './src/landscapes/renderer.ts'

const speed = scrollSpeed * vertical

test('Istanbul passes each landmark once and finishes before Gatekeeper', () => {
  const game = new Combat('slug', stages[0])
  const shown = []
  let previous
  for (let tick = 0; tick < (gatekeeperArrival + 1) * 120; tick++) {
    game.invincible = 1
    game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false })
    const name = caption(game.scroll * vertical / speed)
    if (name && name !== previous) shown.push(name)
    previous = name
    if (game.events.some(event => event.kind === 'boss')) break
  }
  assert.ok(Math.abs(game.time - gatekeeperArrival) < 1 / 120)
  assert.deepEqual(shown, sites.map(([, name]) => name))
  assert.equal(new Set(shown).size, sites.length)
  const end = gatekeeperArrival - focalOffset / speed
  for (const t of [0, 1, 60, 600, 3600]) {
    assert.equal(caption(gatekeeperArrival + t), undefined)
    for (const bank of [false, true]) assert.equal(coast(end + t, end, bank), 0)
  }
})

test('shorelines stay connected across district and cache boundaries', () => {
  const end = gatekeeperArrival - focalOffset / speed
  for (const bank of [false, true]) {
    let last = coast(-focalOffset / speed, end, bank)
    for (let d = 1; d <= gatekeeperArrival * speed; d++) {
      const width = coast((d - focalOffset) / speed, end, bank)
      assert.ok(Math.abs(width - last) <= 3, 'shore jump at ' + d)
      last = width
    }
    assert.equal(last, 0)
  }
})

test('cached sections cover every visible row exactly once, including on seeks and retries', () => {
  const builds = []
  const render = sectionCache(function* (top) {
    builds.push(top)
    yield
    yield
    return top
  })
  function frame(scroll) {
    const rows = new Uint8Array(viewHeight)
    render(scroll, viewHeight, (top, offset) => {
      for (let y = Math.max(0, offset); y < Math.min(viewHeight, offset + sectionHeight); y++) {
        assert.equal(top - (y - offset), scroll + viewHeight - y)
        rows[y]++
      }
    })
    assert.ok(rows.every(n => n === 1))
  }
  for (let d = 0; d < 5000; d++) frame(d)
  assert.equal(builds.length, new Set(builds).size)
  frame(100000)
  frame(0)
  assert.equal(builds.filter(top => top === sectionHeight).length, 2)
})

test('each regional itinerary plays once before its mission boss, including on retry', async () => {
  const { regionalCaption, stops } = await import('./src/landscapes/regionalPlans.ts')
  const { bossArrival } = await import('./src/combat.ts')
  for (const stage of stages.slice(1)) {
    const region = stage.terrain
    const game = new Combat('slug', stage)
    const seen = []
    let previous
    while (game.time < bossArrival(region) + 1) {
      game.invincible = 1
      game.step(1 / 120, { dx: 0, dy: 0, fire: false, bomb: false })
      const name = regionalCaption(region, game.scroll * vertical / speed)
      if (name && name !== previous) seen.push(name)
      previous = name
      if (game.events.some(event => event.kind === 'boss')) break
    }
    assert.ok(Math.abs(game.time - bossArrival(region)) < 1 / 120)
    assert.deepEqual(seen, stops[region].map(([, , name]) => name))
    assert.equal(new Set(seen).size, seen.length)
    assert.equal(regionalCaption(region, game.time), undefined)
    assert.equal(regionalCaption(region, game.time + 120), undefined)
    assert.equal(regionalCaption(region, 0), seen[0])
  }
})

test('regional shorelines change continuously and clear the boss viewport', async () => {
  const { shoreWidth } = await import('./src/landscapes/regionalPlans.ts')
  const { bossArrival } = await import('./src/combat.ts')
  for (const region of ['reef', 'city', 'lake']) {
    for (const right of [false, true]) {
      let last = shoreWidth(region, -focalOffset / speed, right)
      for (let d = 1; d <= bossArrival(region) * speed + viewHeight; d++) {
        const w = shoreWidth(region, (d - focalOffset) / speed, right)
        assert.ok(Math.abs(w - last) <= 4, region + ' shoreline jump at ' + d)
        if (d >= bossArrival(region) * speed) assert.equal(w, 0)
        last = w
      }
    }
  }
})
