/// <reference types="vite/client" />
import Phaser from 'phaser'
import { briefings, comms, defeats, preloadComms, radio, tips, transmit, victories, type Line } from './radio'
import { drawAirframe, sprite, weapon } from './art'
import { sound, enableAudio, toggleMute, setMusic, stopRadio, radioBusy } from './audio'
import { campaignPortraitReward, Combat, horizontal, vertical, portraitReward, swarmSize, surgeDuration, type Loadout } from './combat'
import { FlightView, screenWidth, screenHeight, rail } from './render'
import {
  bombCapacity, buySupply, supplyFull, sellSupply, supplies, equipment, slots, stages, storageKeys, price,
  readPilot, outfit, requiredMission, sell, settle, isStowed, toggleStow, flightRack,
  resalePercent, resalePrice, tradeCandidate, trade, type Run,
} from './campaign'

type Mode = 'title' | 'flight' | 'paused' | 'result' | 'hangar' | 'help' | 'record' | 'route' | 'reset'
const slotRange = '1–' + slots.length
function load(run: Run) {
  try { return readPilot(run, localStorage.getItem(storageKeys[run])) }
  catch { return readPilot(run) }
}
const pilots = { campaign: load('campaign'), arcade: load('arcade') }
let run: Run = 'campaign'
let pilot = pilots.campaign
let selected = 0
let storageAvailable = true
let playtest: import('./playtest').Playtest | undefined
function save() {
  // A playtest flies a throwaway pilot and must never overwrite the real one.
  if (playtest) return
  try { localStorage.setItem(storageKeys[run], JSON.stringify(pilot)) }
  catch { storageAvailable = false }
}

const el = (id: string) => document.getElementById(id)!
const keys = new Set<string>()
let pointer: { id: number; x: number; y: number; lastX: number; lastY: number } | undefined
let bombPresses = 0
let horizonPressed = false
let mode: Mode = 'title'
let game: Combat
let view: FlightView
let context: CanvasRenderingContext2D
let remaining = 0
let finish = 0
let noticeTimer: number | undefined

function syncMusic() {
  if (document.hidden) setMusic('off')
  else if (mode === 'flight' && game.status === 'playing') setMusic(game.enemies.some(e => e.kind === 'boss') ? 'boss' : 'flight')
  else if (mode !== 'flight' && mode !== 'paused' && mode !== 'result') setMusic('title')
  else setMusic('off')
}

function changeMode(next: Mode) {
  stopRadio()
  mode = next
  syncMusic()
  document.body.dataset.mode = mode
  el('dialog').hidden = mode === 'title' || mode === 'flight'
  el('pause').hidden = mode !== 'flight'
  if (mode === 'title') updateTitle()
  el('armament').hidden = mode !== 'flight'
  clearWeaponNotice()
  if (mode === 'flight') {
    showWeapon()
    horizonButton.prepend(weapon('horizon'))
    showSupplies()
    surgeButton.hidden = !game.hasSurge
    showSurge()
  }
  keys.clear()
  pointer = undefined
  bombPresses = 0
  horizonPressed = false
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

function updateTitle() {
  const { bank, cleared, owned } = pilots.campaign
  el('campaign').textContent = cleared || bank || owned.length > 1 ? 'Continue campaign' : 'Campaign'
}
updateTitle()

function panel(next: Mode, heading: string, label: string, actions: [string, string][]) {
  changeMode(next)
  const terminal = next === 'route' || (next === 'hangar' && run === 'campaign')
  el('terminal').hidden = !terminal
  el('heading').hidden = terminal
  el('dialog').scrollTop = 0
  for (const tab of el('terminal').querySelectorAll('button')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.action === (next === 'route' ? 'route' : 'shop')))
  }
  el('eyebrow').textContent = label + (storageAvailable ? '' : ' · Session only')
  el('bank').textContent = pilot.bank.toLocaleString() + ' CR'
  el('heading').textContent = heading
  el('content').replaceChildren()
  el('actions').replaceChildren()
  for (const [action, title] of actions) {
    const button = document.createElement('button')
    button.dataset.action = action
    button.textContent = title
    if (!el('actions').childElementCount) button.className = 'primary'
    el('actions').append(button)
  }
}

function equip(name: Loadout) {
  if (!outfit(pilot, run, name)) return
  save()
  sound('select')
}

function showWeapon() {
  const { loadout } = game
  el('weapon-icon').replaceChildren(weapon(loadout))
  el('weapon-name').textContent = loadout === 'swarm' ? 'Swarm' : equipment[loadout].name
  el('weapon-slot').textContent = String(slots.indexOf(loadout) + 1)
  showWeaponState()
}

function showWeaponState() {
  const { charge, cooldown, captured } = game.eclipse
  let state = 'Equipped'
  if (game.surgeLeft) state = 'After surge'
  else if (game.loadout === 'swarm') state = game.swarmLocks.length ? 'Locks ' + game.swarmLocks.length + '/' + swarmSize : 'Scanning'
  else if (game.loadout === 'drones') state = 'Bank to aim'
  else if (game.loadout === 'eclipse') {
    if (cooldown > 0) state = 'Recharging'
    else if (!charge) state = 'Hold fire'
    else state = game.eclipseArcs === 3 ? 'Release now' : 'Caught ' + captured + '/8'
  }
  const label = el('weapon-state')
  if (label.textContent !== state) label.textContent = state
  const button = el('switch')
  const charging = game.loadout === 'eclipse' && cooldown > 0 && !game.surgeLeft
  if (charging) button.style.setProperty('--ready', (100 - 100 * cooldown / game.eclipse.rechargeTime) + '%')
  else button.style.removeProperty('--ready')
}

const bombButton = el('bomb') as HTMLButtonElement
const horizonButton = el('horizon') as HTMLButtonElement
function showSupplies() {
  bombButton.disabled = !game.bombs
  el('bomb-count').textContent = '×' + game.bombs
  horizonButton.hidden = !game.hasHorizon
  horizonButton.disabled = !game.horizonReady
  horizonButton.dataset.state = game.well ? 'active' : game.horizonReady ? 'ready' : 'spent'
  const status = game.well ? 'Active' : game.horizonReady ? '×1' : 'Used'
  el('horizon-state').textContent = status
  horizonButton.setAttribute('aria-label', 'Event Horizon · ' + status)
}

const surgeButton = el('surge') as HTMLButtonElement
function showSurge() {
  const left = game.surgeLeft
  const state = game.surgeReady ? 'ready' : left > 0 ? 'active' : 'spent'
  if (state !== surgeButton.dataset.state) {
    surgeButton.dataset.state = state
    surgeButton.disabled = !game.surgeReady
    showWeaponState()
  }
  const label = game.surgeReady ? surgeDuration + 's' : left > 0 ? Math.ceil(left) + 's' : 'Used'
  if (el('surge-time').textContent !== label) el('surge-time').textContent = label
  if (left > 0) surgeButton.style.setProperty('--charge', (100 * left / surgeDuration) + '%')
}

function activateSurge() {
  if (mode !== 'flight' || !game.activateSurge()) return
  clearWeaponNotice()
  showSurge()
}

function clearWeaponNotice() {
  window.clearTimeout(noticeTimer)
  el('weapon-notice').textContent = ''
}

function switchWeapon(name: Loadout) {
  if (mode !== 'flight' || game.status !== 'playing') return
  clearWeaponNotice()
  if (name === game.loadout) return
  if (!pilot.owned.includes(name)) {
    const item = equipment[name]
    const mission = requiredMission(pilot, run, name)
    el('weapon-notice').textContent = item.name + ' · ' + (mission ? 'Clear ' + mission.place : price(run, name) + ' CR')
    noticeTimer = window.setTimeout(clearWeaponNotice, 1800)
    return
  }
  equip(name)
  game.loadout = name
  showWeapon()
}

function cycleWeapon(direction: number) {
  const index = slots.indexOf(mode === 'flight' ? game.loadout : pilot.equipped)
  const rack = flightRack(pilot)
  for (let i = 1; i < slots.length; i++) {
    const name = slots[(index + direction * i + slots.length) % slots.length]
    if (!rack.includes(name)) continue
    if (mode === 'hangar') {
      equip(name)
      return refreshHangar(undefined, name, 'equip-' + name)
    }
    return switchWeapon(name)
  }
}

function route(announce = true) {
  const stage = stages[selected]
  panel('route', 'Flight plan', 'Hangar computer', [['launch', 'Launch · ' + stage.place], ['title', 'Main menu']])
  const list = document.createElement('div')
  list.className = 'missions'
  const chart = document.createElement('div')
  chart.className = 'chart'
  chart.append((el('chart') as HTMLTemplateElement).content.cloneNode(true))
  const points = [
    [109, 45, 13, -10, 'start'],
    [173, 80, 10, -12, 'start'],
    [128, 104, -13, 14, 'end'],
    [186, 168, 14, -5, 'start'],
    [400, 256, 13, 12, 'start'],
    [273, 80, 14, 3, 'start'],
  ] as const
  const course = chart.querySelector('#course')!
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i]
    const [x2, y2] = points[i + 1]
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    const trim = 9.5
    const cleared = i < pilot.cleared
    const inbound = cleared && selected === i + 1
    const stroke = inbound ? '#ff944e' : cleared ? '#74e6e9' : '#7ba4b8'
    const mx = ((x1 + x2) / 2).toFixed(1)
    const my = ((y1 + y2) / 2).toFixed(1)
    const angle = (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1)
    course.insertAdjacentHTML('beforeend', `<line x1="${(x1 + dx / len * trim).toFixed(1)}" y1="${(y1 + dy / len * trim).toFixed(1)}" x2="${(x2 - dx / len * trim).toFixed(1)}" y2="${(y2 - dy / len * trim).toFixed(1)}" stroke="${stroke}" stroke-width="${inbound ? 2.3 : cleared ? 2 : 1.5}"${cleared ? '' : ' stroke-dasharray="4 3.5"'}/>
      <path transform="translate(${mx} ${my}) rotate(${angle})" d="M5 0L-4-3.8-2 0-4 3.8Z" fill="${stroke}" stroke="#061523" stroke-width="1" paint-order="stroke"/>`)
  }
  stages.forEach(({ place, region }, i) => {
    const button = document.createElement('button')
    const locked = i > pilot.cleared
    const active = selected === i
    button.disabled = locked
    button.setAttribute('aria-pressed', String(active))
    button.innerHTML = `<b>0${i + 1}</b><span>${place}<small>${region}</small></span><em>${locked ? 'Locked' : i < pilot.cleared ? 'Clear' : 'Next'}</em>`
    const pick = () => {
      selected = i
      sound('select')
      route()
      el('actions').querySelector('button')?.focus({ preventScroll: true })
    }
    button.onclick = pick
    list.append(button)
    const [x, y, lx, ly, anchor] = points[i]
    const color = active ? '#ff944e' : locked ? '#8eaab9' : '#82e9fc'
    course.insertAdjacentHTML('beforeend', `<g class="waypoint${locked ? '' : ' unlocked'}" transform="translate(${x} ${y})" fill="${color}">
      ${active ? '<circle r="13.5" fill="#ff944e1c" stroke="#ff944e" stroke-width="1.8"/>' : ''}
      <circle r="8.2" fill="${active ? '#241816' : '#071928'}" stroke="${color}" stroke-width="${active ? 2 : 1.7}"/>
      <text class="num" y="3.5" text-anchor="middle">${i + 1}</text>
      <text class="place" x="${lx}" y="${ly}" text-anchor="${anchor}">${place}</text></g>`)
    if (!locked) (course.lastElementChild as SVGGElement).onclick = pick
  })
  const brief = document.createElement('div')
  brief.className = 'brief'
  brief.innerHTML = `<b>Target · ${stage.boss}</b><strong>${selected < pilot.cleared ? 'Replay' : '+' + stage.bonus + ' CR first clear'}</strong>
    <p class="dispatch">${stage.objective}</p>
    <p>${stage.briefing}</p>`
  const station = document.createElement('div')
  station.className = 'station'
  station.innerHTML = '<span class="dialogue" lang="tr"></span>'
  brief.append(station)
  preloadComms(comms[selected])
  radio(brief, startAudio)(briefings[selected], announce ? 'play' : 'ready')
  chart.append(brief)
  const loadout = document.createElement('button')
  loadout.className = 'loadout'
  loadout.dataset.action = 'shop'
  loadout.append(weapon(pilot.equipped), equipment[pilot.equipped].name)
  const change = document.createElement('small')
  change.textContent = 'Change ›'
  loadout.append(change)
  list.append(loadout)
  el('content').append(list, chart)
}

function openRun(next: Run) {
  run = next
  pilot = pilots[run]
  selected = Math.min(pilot.cleared, stages.length - 1)
  if (run === 'campaign') route()
  else hangar()
}

function shopHint(receipt?: string) {
  if (run === 'arcade') {
    const controls = window.matchMedia('(pointer: coarse)').matches
      ? 'Laser Surge · Both lasers for 10s, once per flight.'
      : 'Select with ' + slotRange + ' or Q / E. Press C for 10s of both lasers once per flight.'
    return receipt ? receipt + ' · ' + controls : controls
  }
  const lasers = pilot.owned.includes('laser') && pilot.owned.includes('tracker')
  const tip = pilot.cleared < 2 ? 'Defeat pays half. Aborting pays nothing.'
    : lasers ? 'Laser Surge ready once per flight.' : 'Own both lasers to unlock Laser Surge.'
  return (receipt ?? resalePercent + '% resale on guns and nukes') + ' · ' + tip
}

function shopMonitor(receipt?: string, reply: Line = 'welcome') {
  const template = el('shop-radio') as HTMLTemplateElement
  const screen = template.content.firstElementChild!.cloneNode(true) as HTMLElement
  screen.querySelector('small')!.textContent = shopHint(receipt)
  const say = radio(screen, startAudio)
  const advice: Line[] = run === 'campaign'
    ? [tips[selected], pilot.equipped, briefings[selected]]
    : [pilot.equipped, ...pilot.owned.filter(name => name !== pilot.equipped)]
  let turn = 0
  screen.querySelector<HTMLButtonElement>('.talk')!.onclick = () => say(advice[turn++ % advice.length])
  say(reply)

  const bay = document.createElement('div')
  bay.className = 'airframe'
  const head = document.createElement('div')
  head.className = 'airframe-head'
  const state = document.createElement('span')
  state.className = 'airframe-state'
  const dps = document.createElement('b')
  dps.className = 'airframe-dps'
  head.append(state, dps)

  const scopeWrap = document.createElement('div')
  scopeWrap.className = 'airframe-view'
  const canvas = document.createElement('canvas')
  canvas.className = 'airframe-scope'
  canvas.setAttribute('aria-hidden', 'true')
  const mount = document.createElement('small')
  mount.className = 'airframe-mount'
  scopeWrap.append(canvas, mount)

  const rackBar = document.createElement('div')
  rackBar.className = 'rack-bar'
  const rackLabel = document.createElement('span')
  rackLabel.textContent = 'Q/E'
  const pips = document.createElement('div')
  pips.className = 'rack-pips'
  for (const [i, slot] of slots.entries()) {
    const pip = document.createElement('i')
    const owned = pilot.owned.includes(slot)
    const stowed = owned && isStowed(pilot, slot)
    pip.textContent = String(i + 1)
    pip.dataset.state = slot === pilot.equipped ? 'equipped' : stowed ? 'stowed' : owned ? 'cycle' : 'empty'
    pip.title = (i + 1) + ' · ' + equipment[slot].name + (slot === pilot.equipped ? ' (Equipped)'
      : stowed ? ' (Stowed · skipped by Q/E)' : owned ? ' (In Q/E cycle)' : '')
    pips.append(pip)
  }
  rackBar.append(rackLabel, pips)
  bay.append(head, scopeWrap, rackBar)
  screen.append(bay)

  const hasSurge = run === 'arcade' || (pilot.owned.includes('laser') && pilot.owned.includes('tracker'))
  function preview(target?: Loadout | 'horizon') {
    if (target === 'horizon') {
      state.textContent = pilot.horizon ? 'Installed' : 'Preview'
      state.dataset.preview = String(!pilot.horizon)
      dps.textContent = '90 BOSS · CLEAR'
      mount.textContent = 'Singularity · 1× / flight'
      drawAirframe(canvas, pilot.equipped, { horizon: pilot.horizon, surge: hasSurge, previewHorizon: true })
      return
    }
    const loadout = target ?? pilot.equipped
    const item = equipment[loadout]
    const isPreview = loadout !== pilot.equipped
    state.textContent = (isPreview ? 'Preview #' : 'Equipped #') + (slots.indexOf(loadout) + 1)
    state.dataset.preview = String(isPreview)
    dps.textContent = item.dps
    mount.textContent = item.mount
    drawAirframe(canvas, loadout, { horizon: pilot.horizon, surge: hasSurge })
  }
  preview()
  return { screen, preview }
}

function refreshHangar(receipt?: string, reply?: Line, focusKey?: string) {
  const scroll = el('dialog').scrollTop
  const keepFocus = document.body.classList.contains('gamepad') || Boolean(document.querySelector(':focus-visible'))
  hangar(receipt, reply)
  el('dialog').scrollTop = scroll
  if (!keepFocus || !focusKey) return
  const target = el('content').querySelector<HTMLButtonElement>(`[data-focus="${focusKey}"]:enabled`)
    ?? el('actions').querySelector<HTMLButtonElement>('button:enabled')
  target?.focus({ preventScroll: true })
}

function supplyRack(preview: (target?: Loadout | 'horizon') => void) {
  const rack = document.createElement('div')
  rack.className = 'supplies'
  for (const item of ['bomb', 'horizon', 'repair', 'shield'] as const) {
    const cost = supplies[item][run]
    const nuke = item === 'bomb'
    const permanent = item === 'horizon'
    const full = supplyFull(pilot, item)
    const card = document.createElement('div')
    card.className = 'supply-item'
    card.dataset.supply = item
    const caption = document.createElement('span')
    caption.className = 'supply-copy'
    const info = document.createElement('small')
    caption.textContent = nuke ? 'Nukes · ' + pilot.bombs + '/' + bombCapacity : supplies[item].name
    info.textContent = supplies[item].info
    caption.append(info)

    const actions = document.createElement('div')
    actions.className = 'supply-actions'
    if (nuke && run === 'campaign' && pilot.bombs > 0) {
      const payout = resalePrice('bomb')
      const unload = document.createElement('button')
      unload.type = 'button'
      unload.className = 'supply-btn sell'
      unload.dataset.focus = 'sell-bomb'
      unload.textContent = '−1 · +' + payout
      unload.title = 'Sell 1 unused nuke (+' + payout + ' CR)'
      unload.setAttribute('aria-label', 'Sell 1 nuke for ' + payout + ' CR')
      unload.onclick = e => {
        e.stopPropagation()
        if (!sellSupply(pilot, run, 'bomb')) return
        save()
        sound('select')
        refreshHangar('Nuke sold (+' + payout + ' CR)', 'sold', pilot.bombs ? 'sell-bomb' : 'buy-bomb')
      }
      actions.append(unload)
    }

    const buy = document.createElement('button')
    buy.type = 'button'
    buy.className = 'supply-btn buy'
    buy.dataset.focus = 'buy-' + item
    buy.disabled = full || pilot.bank < cost
    const status = permanent ? 'Installed' : nuke ? 'Full' : 'Loaded'
    buy.textContent = full ? status : (permanent ? 'Unlock · ' : '+1 · ') + cost + ' CR'
    buy.setAttribute('aria-label', supplies[item].name + ' · ' + buy.textContent)
    buy.onclick = e => {
      e.stopPropagation()
      if (!buySupply(pilot, run, item)) return
      save()
      sound('select')
      refreshHangar(supplies[item].name + (permanent ? ' installed' : ' loaded') + ' (−' + cost + ' CR)',
        nuke && pilot.bombs > 1 ? 'ammo' : item, 'buy-' + item)
    }
    actions.append(buy)

    const icon = permanent ? weapon('horizon') : sprite(nuke ? 'warhead' : item === 'shield' ? 'life' : 'repair')
    card.append(icon, caption, actions)
    if (!buy.disabled) {
      card.dataset.clickable = 'true'
      card.onclick = () => buy.click()
    }
    if (permanent) {
      card.onpointerenter = () => preview('horizon')
      card.onpointerleave = () => preview()
      card.addEventListener('focusin', () => preview('horizon'))
      card.addEventListener('focusout', () => preview())
    }
    rack.append(card)
  }
  return rack
}

function hangar(receipt?: string, reply?: Line) {
  const campaign = run === 'campaign'
  if (campaign) panel('hangar', 'Karahan’s shop', 'Hangar computer', [['route', 'Flight plan'], ['launch', 'Launch · ' + stages[selected].place]])
  else panel('hangar', 'Choose weapon', 'Arcade · Breakwater', [['launch', 'Launch mission'], ['title', 'Main menu']])
  const { screen, preview } = shopMonitor(receipt, reply)
  if (campaign) preloadComms(comms[selected])
  el('content').append(screen, supplyRack(preview))
  const lasersOwned = Number(pilot.owned.includes('laser')) + Number(pilot.owned.includes('tracker'))

  for (const [index, name] of slots.entries()) {
    const cost = price(run, name)
    const item = equipment[name]
    const { info, name: title, role, dps } = item
    const owned = pilot.owned.includes(name)
    const stowed = owned && isStowed(pilot, name)
    const mission = requiredMission(pilot, run, name)
    const active = name === pilot.equipped
    const swapFrom = !owned && !mission && pilot.bank < cost ? tradeCandidate(pilot, run, name) : undefined
    const isSurgeGun = 'surge' in item

    const card = document.createElement('article')
    card.className = 'gear-card'
    card.dataset.slot = name
    card.dataset.active = String(active)
    card.dataset.owned = String(owned)
    card.dataset.stowed = String(stowed)
    if (mission) card.dataset.locked = 'true'
    card.onpointerenter = () => preview(name)
    card.onpointerleave = () => preview()
    card.addEventListener('focusin', () => preview(name))
    card.addEventListener('focusout', () => preview())

    const head = document.createElement('div')
    head.className = 'gear-head'
    const titleWrap = document.createElement('div')
    titleWrap.className = 'gear-heading'
    const nameEl = document.createElement('strong')
    nameEl.className = 'gear-name'
    nameEl.textContent = (index + 1) + ' · ' + title

    const tags = document.createElement('div')
    tags.className = 'gear-tags'
    const roleTag = document.createElement('span')
    roleTag.className = 'tag-role'
    roleTag.textContent = role
    const dpsTag = document.createElement('span')
    dpsTag.className = 'tag-dps'
    dpsTag.textContent = dps
    tags.append(roleTag, dpsTag)
    if (campaign && isSurgeGun) {
      const surgeTag = document.createElement('span')
      surgeTag.className = 'tag-surge'
      surgeTag.dataset.ready = String(lasersOwned === 2)
      surgeTag.textContent = lasersOwned === 2 ? '⚡ Surge' : lasersOwned === 1 ? '⚡ 1/2' : '⚡ Pair'
      surgeTag.title = lasersOwned === 2
        ? 'Laser Surge unlocked (press C in flight)'
        : 'Own Double laser + Tracking laser to unlock Laser Surge'
      tags.append(surgeTag)
    }
    titleWrap.append(nameEl, tags)
    head.append(weapon(name), titleWrap)

    const desc = document.createElement('p')
    desc.className = 'gear-desc'
    desc.textContent = info

    const actions = document.createElement('div')
    actions.className = 'gear-actions'
    let primaryAction: HTMLButtonElement | undefined

    if (owned) {
      const equipBtn = document.createElement('button')
      equipBtn.type = 'button'
      equipBtn.className = 'gear-btn equip'
      equipBtn.dataset.focus = 'equip-' + name
      equipBtn.disabled = active
      equipBtn.textContent = active ? 'Equipped' : 'Equip'
      equipBtn.onclick = e => {
        e.stopPropagation()
        equip(name)
        refreshHangar(title + ' equipped', name, campaign && cost ? 'sell-' + name : 'equip-' + name)
      }
      actions.append(equipBtn)
      if (!active) {
        primaryAction = equipBtn
        const stowBtn = document.createElement('button')
        stowBtn.type = 'button'
        stowBtn.className = 'gear-btn stow'
        stowBtn.dataset.focus = 'stow-' + name
        stowBtn.dataset.stowed = String(stowed)
        stowBtn.setAttribute('aria-pressed', String(!stowed))
        stowBtn.textContent = stowed ? 'Stowed' : 'Q/E ✓'
        stowBtn.title = stowed
          ? 'Skipped by Q / E cycle · Still owned in hangar (click to include)'
          : 'In Q / E weapon cycle (click to stow)'
        stowBtn.onclick = e => {
          e.stopPropagation()
          if (!toggleStow(pilot, name)) return
          save()
          sound('select')
          refreshHangar(title + (stowed ? ' added to Q/E cycle' : ' stowed from Q/E cycle'), undefined, 'stow-' + name)
        }
        actions.append(stowBtn)
      }
      if (campaign && cost > 0) {
        const breaksSurge = isSurgeGun && lasersOwned === 2
        const payout = resalePrice(name)
        const resale = document.createElement('button')
        resale.type = 'button'
        resale.className = 'gear-btn sell'
        resale.dataset.focus = 'sell-' + name
        if (breaksSurge) resale.dataset.surgeLoss = 'true'
        resale.textContent = 'Sell +' + payout
        resale.title = 'Sell ' + title + ' for ' + payout + ' CR' + (breaksSurge ? ' (disables Laser Surge)' : '')
        resale.setAttribute('aria-label', resale.title)
        resale.onclick = e => {
          e.stopPropagation()
          if (!sell(pilot, run, name)) return
          save()
          sound('select')
          const note = title + ' sold (+' + payout + ' CR)'
            + (active ? ' · Twin cannon equipped' : '')
            + (breaksSurge ? ' · Surge offline' : '')
          refreshHangar(note, active ? 'reset' : 'sold', 'equip-' + name)
        }
        actions.append(resale)
      }
    } else if (mission) {
      const locked = document.createElement('button')
      locked.type = 'button'
      locked.className = 'gear-btn locked'
      locked.disabled = true
      locked.textContent = 'Clear ' + mission.place + ' · ' + cost + '\u00a0CR'
      actions.append(locked)
    } else if (pilot.bank >= cost) {
      const buyBtn = document.createElement('button')
      buyBtn.type = 'button'
      buyBtn.className = 'gear-btn buy'
      buyBtn.dataset.focus = 'equip-' + name
      buyBtn.textContent = 'Buy · ' + cost + ' CR'
      buyBtn.onclick = e => {
        e.stopPropagation()
        const hadSurge = lasersOwned === 2
        equip(name)
        const unlockedSurge = campaign && !hadSurge && pilot.owned.includes('laser') && pilot.owned.includes('tracker')
        refreshHangar(
          title + ' equipped (−' + cost + ' CR)' + (unlockedSurge ? ' · Laser Surge unlocked' : ''),
          name,
          campaign && cost ? 'sell-' + name : 'equip-' + name,
        )
      }
      primaryAction = buyBtn
      actions.append(buyBtn)
    } else if (swapFrom) {
      const payout = resalePrice(swapFrom)
      const net = payout - cost
      const delta = net >= 0 ? '+' + net : '−' + Math.abs(net)
      const swapBtn = document.createElement('button')
      swapBtn.type = 'button'
      swapBtn.className = 'gear-btn swap'
      swapBtn.dataset.focus = 'equip-' + name
      swapBtn.textContent = 'Swap ' + equipment[swapFrom].name + ' · ' + delta + '\u00a0CR'
      swapBtn.title = 'Trade in ' + equipment[swapFrom].name + ' (+' + payout + ' CR) for ' + title + ' (' + cost + ' CR)'
      swapBtn.onclick = e => {
        e.stopPropagation()
        const res = trade(pilot, run, name)
        if (!res) return
        save()
        sound('select')
        refreshHangar(
          title + ' equipped · Traded ' + equipment[res.from].name + ' (' + delta + ' CR)',
          name,
          'sell-' + name,
        )
      }
      primaryAction = swapBtn
      actions.append(swapBtn)
    } else {
      const shortBtn = document.createElement('button')
      shortBtn.type = 'button'
      shortBtn.className = 'gear-btn locked'
      shortBtn.disabled = true
      shortBtn.textContent = cost + ' CR · ' + (cost - pilot.bank) + ' short'
      actions.append(shortBtn)
    }

    if (primaryAction) {
      card.dataset.clickable = 'true'
      card.onclick = () => primaryAction.click()
    }
    card.append(head, desc, actions)
    el('content').append(card)
  }
}

function rows(items: string[][]) {
  for (const [name, value] of items) {
    const row = document.createElement('div')
    row.className = 'stat'
    const amount = document.createElement('b')
    amount.textContent = value
    row.append(name, amount)
    el('content').append(row)
  }
}

function missionLabel() {
  return game.stage ? 'Mission 0' + (selected + 1) + ' · ' + game.stage.place : 'Arcade · Breakwater'
}

function stats(paid?: number) {
  rows([
    ['Armament', equipment[game.loadout].name],
    ['Nukes remaining', String(game.bombs)],
    ['Flight credits', game.credits + ' CR'],
    ['Best sortie', pilot.best + ' CR'],
  ])
  if (game.stage && paid !== undefined && game.status !== 'won') {
    rows([[game.status === 'lost' ? 'Defeat · 50% kept' : 'Aborted', '+' + paid + ' CR']])
  }
}

function pause() {
  if (mode !== 'flight' || game.status !== 'playing') return
  panel('paused', 'Paused', missionLabel(), [['resume', 'Resume'], ['abort', game.stage ? 'Abort · 0 CR' : 'End sortie']])
  stats()
}

let defeatTurn = 0
let chatter: { line: Line; at: number }[] = []
function debrief(id: Line, report: string | undefined, mode: 'play' | 'ready' | 'victory') {
  const template = el('debrief') as HTMLTemplateElement
  const screen = template.content.firstElementChild!.cloneNode(true) as HTMLElement
  if (report) screen.querySelector('small')!.textContent = report
  else screen.querySelector('small')!.remove()
  el('content').append(screen)
  radio(screen, startAudio)(id, mode)
}

function result() {
  const won = game.status === 'won'
  if (won) sound('won')
  const { paid, bonus } = settle(pilot, game.credits, game.status === 'playing' ? 'aborted' : game.status, game.stage)
  save()
  const complete = bonus && pilot.cleared === stages.length
  const heading = complete ? 'Campaign complete' : won ? 'Mission clear' : game.status === 'lost' ? 'Jet down' : 'Returned to base'
  const actions: [string, string][] = game.stage
    ? [['campaign', bonus && !complete ? 'Next mission' : 'Flight plan'], ['shop', 'Karahan’s shop'], ['launch', won ? 'Replay mission' : 'Retry mission']]
    : [['hangar', 'Hangar'], ['launch', 'Fly again'], ['title', 'Main menu']]
  panel('result', heading, missionLabel(), actions)
  if (won || game.status === 'lost') {
    const badge = new Image()
    badge.src = document.querySelector<HTMLImageElement>('img.portrait')!.src
    badge.alt = ''
    if (!won) badge.className = 'down'
    el('heading').append(badge)
  }
  if (won) debrief(game.stage ? victories[selected] : 'breakwater', game.stage?.report, 'victory')
  else if (game.status === 'lost') debrief(defeats[defeatTurn++ % defeats.length], game.stage?.briefing, 'play')
  stats(paid)
  if (bonus) {
    rows([['First clear', '+' + bonus + ' CR']])
    const unlocked = slots.filter(name => equipment[name].unlock === pilot.cleared && !pilot.owned.includes(name))
    if (unlocked.length) rows([['Now for sale', unlocked.map(name => equipment[name].name).join(' · ')]])
    if (!complete) rows([['Next mission', stages[pilot.cleared].place]])
    else rows([['Route complete', 'All missions cleared'], ['Free flight', 'Replay any mission or fly arcade']])
  }
  if (game.stage) {
    const ready = slots.filter(name => !pilot.owned.includes(name) && !requiredMission(pilot, run, name)
      && pilot.bank >= price(run, name) && (!bonus || equipment[name].unlock < pilot.cleared))
    if (ready.length) rows([['Shop ready', ready.map(name => equipment[name].name).join(' · ')]])
  }
  if (game.stage && won) rows([['Banked', '+' + (paid + bonus) + ' CR']])
}

function startAudio() {
  enableAudio()
  if (el('theme').hidden) return
  el('theme').hidden = true
  el('audio').setAttribute('aria-label', 'Mute')
  el('audio').title = 'Sound (M)'
  syncMusic()
}

function act(action: string) {
  startAudio()
  sound(action === 'launch' ? 'launch' : 'select')
  switch (action) {
    case 'launch': {
      if (run === 'campaign' && selected > pilot.cleared) return
      const stage = run === 'campaign' ? stages[selected] : undefined
      game = new Combat(pilot.equipped, stage, pilot)
      if (pilot.shield) {
        pilot.shield = false
        save()
      }
      view = new FlightView(context)
      remaining = finish = 0
      changeMode('flight')
      view.draw(game, 0)
      chatter = stage ? [{ line: comms[selected].launch, at: .9 }] : []
      break
    }
    case 'pause': pause(); break
    case 'resume': changeMode('flight'); break
    case 'abort': result(); break
    case 'title': changeMode('title'); break
    case 'campaign': openRun('campaign'); break
    case 'arcade': openRun('arcade'); break
    case 'route': route(false); break
    case 'shop':
      if (mode === 'result' && game.status === 'won') selected = Math.min(pilot.cleared, stages.length - 1)
      hangar()
      break
    case 'hangar': hangar(); break
    case 'record':
      run = 'campaign'
      pilot = pilots.campaign
      panel('record', 'Pilot record', 'Campaign', [['title', 'Main menu'], ['campaign', 'Flight plan'], ['reset', 'Reset campaign']])
      rows([
        ['Missions cleared', pilot.cleared + ' / ' + stages.length],
        ['Arcade best', pilots.arcade.best.toLocaleString() + ' CR'],
        ['Best sortie', pilot.best.toLocaleString() + ' CR'],
        ['Weapons owned', pilot.owned.length + ' / ' + slots.length],
        ['Equipped', equipment[pilot.equipped].name],
      ])
      break
    case 'reset':
      panel('reset', 'Start over?', 'Campaign', [['record', 'Cancel'], ['confirm-reset', 'Erase campaign']])
      el('content').innerHTML = '<p>This erases campaign credits, weapons, records and mission progress. Arcade stays intact.</p>'
      break
    case 'confirm-reset':
      pilots.campaign = pilot = readPilot('campaign')
      save()
      openRun('campaign')
      break
    case 'help':
      panel('help', 'Flight controls', 'Flight manual', [['advanced', 'Advanced systems'], ['title', 'Main menu']])
      rows([
        ['Move', 'WASD / Arrows'], ['Fire', 'Space / Z'], ['Steer & fire', 'Hold & drag'],
        ['Switch weapon', 'Q / E / Right click'], ['Select slot', slotRange], ['Nuke', 'X / Shift'],
        ['Pause', 'Esc / P'], ['Sound', 'M'], ['Fullscreen', 'F'],
        ['Controller', 'Stick / D-pad move · ✕ or R2 fire · ○ nuke'],
        ['', 'L1 / R1 switch · Options pause'],
      ])
      break
    case 'advanced':
      panel('help', 'Advanced systems', 'Flight manual', [['help', 'Flight controls'], ['title', 'Main menu']])
      rows([
        ['Nukes', 'Carry up to 5 · Restock in the shop'],
        ['Wingman Drones', 'Auto-fire · Steer left or right to aim'],
        ['Swarm', 'Hold fire · Five guided missiles per salvo'],
        ['Repair kit', 'Auto-repairs 25 at 75 hull or less'],
        ['Event Horizon', 'H · Unlock once, use once per flight'],
        ['Hyper blast', 'Launch two nukes within 1s'],
        ['Pepe with çay', '+25 hull or armor'], ['Şahin portrait', '+' + campaignPortraitReward + ' CR · Arcade +' + portraitReward], ['Gold S shield', '+1 life · Shop or pickup'],
        ['Laser surge', 'C · 10s · Own both lasers'],
        ['Controller', '□ surge · △ Event Horizon'],
      ])
      break
  }
}

const menu = Array.from(document.querySelectorAll<HTMLButtonElement>('.menu button'))
function highlight(button: HTMLButtonElement) {
  for (const item of menu) item.classList.toggle('primary', item === button)
}
for (const button of menu) {
  button.onfocus = () => highlight(button)
  button.onpointerenter = () => {
    if (document.activeElement?.matches('.menu button')) button.focus()
    else highlight(button)
  }
}

document.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-action]')
  if (button?.dataset.action) act(button.dataset.action)
  else if (mode === 'title' && !el('theme').hidden) startAudio()
})
el('pause').onclick = pause
surgeButton.onclick = activateSurge
el('switch').onclick = () => cycleWeapon(1)
bombButton.onclick = () => { bombPresses++ }
horizonButton.onclick = () => { horizonPressed = true }
el('audio').onclick = () => {
  if (!el('theme').hidden) return startAudio()
  enableAudio()
  const muted = toggleMute()
  const listen = document.querySelector<HTMLButtonElement>('.listen')
  if (listen) listen.disabled = muted
  el('audio').classList.toggle('muted', muted)
  el('audio').setAttribute('aria-label', muted ? 'Unmute' : 'Mute')
  if (!muted) sound('select')
}
el('fullscreen').hidden = !document.fullscreenEnabled
el('fullscreen').onclick = () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen()
}
window.addEventListener('blur', () => { if (!playtest) pause() })
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopRadio()
    if (!playtest) pause()
  }
  syncMusic()
})
window.addEventListener('keyup', e => keys.delete(e.code))
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  if (mode === 'title' && !el('theme').hidden && (e.code.startsWith('Arrow') || e.code === 'KeyM')) startAudio()
  if (mode === 'title' && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) {
    e.preventDefault()
    const index = menu.findIndex(button => button.classList.contains('primary'))
    menu[(index + (e.code === 'ArrowUp' ? -1 : 1) + menu.length) % menu.length].focus()
    return
  }
  if (mode === 'flight' && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault()
  if (e.repeat) return
  if (e.code === 'KeyM') el('audio').click()
  if (e.code === 'KeyF') el('fullscreen').click()
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'paused') act('resume')
    else if (mode === 'flight') pause()
    else if (mode === 'hangar' && run === 'campaign' && e.code === 'Escape') act('route')
    else if (e.code === 'Escape') act('title')
    return
  }
  if (mode === 'route' && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
    e.preventDefault()
    const missions = document.querySelectorAll<HTMLButtonElement>('.missions button[aria-pressed]:enabled')
    missions[(selected + (e.code === 'ArrowDown' ? 1 : -1) + missions.length) % missions.length].click()
    return
  }
  if (mode !== 'flight' && e.code.startsWith('Arrow')) {
    e.preventDefault()
    return focusStep(e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1)
  }
  const slot = e.code.startsWith('Digit') ? slots[Number(e.code.slice(5)) - 1] : undefined
  if ((mode === 'flight' || mode === 'hangar') && (e.code === 'KeyQ' || e.code === 'KeyE')) {
    return cycleWeapon(e.code === 'KeyQ' ? -1 : 1)
  }
  if (mode === 'flight') {
    if (e.code === 'KeyC') activateSurge()
    if (e.code === 'KeyH') horizonPressed = true
    if (slot) switchWeapon(slot)
    keys.add(e.code)
    if (e.code === 'KeyX' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') bombPresses++
  } else if (mode === 'hangar' && slot && pilot.owned.includes(slot)) {
    equip(slot)
    refreshHangar(equipment[slot].name + ' equipped', slot, run === 'campaign' && price(run, slot) ? 'sell-' + slot : 'equip-' + slot)
  } else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
    if (mode === 'title') menu.find(button => button.classList.contains('primary'))?.click()
    else el('actions').querySelector('button')?.click()
  }
})

const field = el('field')
field.oncontextmenu = e => {
  e.preventDefault()
  cycleWeapon(1)
}
for (const surface of [field, el('pad')]) {
  surface.onpointerdown = e => {
    if (pointer || mode !== 'flight' || e.button !== 0) return
    surface.setPointerCapture(e.pointerId)
    pointer = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, ...game.player }
    if (e.pointerType === 'mouse' && surface === field) movePointer(e)
  }
  surface.onpointermove = movePointer
  surface.onlostpointercapture = e => {
    if (pointer?.id === e.pointerId) pointer = undefined
  }
}
function movePointer(e: PointerEvent) {
  if (!pointer || e.pointerId !== pointer.id) return
  const area = field.getBoundingClientRect()
  const scaleX = 480 / (area.width * (1 - 2 * rail / screenWidth))
  const scaleY = 640 / area.height
  if (e.pointerType === 'mouse' && e.currentTarget === field) {
    pointer.x = (e.clientX - area.left - area.width * rail / screenWidth) * scaleX
    pointer.y = (e.clientY - area.top) * scaleY
  } else {
    pointer.x = Phaser.Math.Clamp(pointer.x + (e.clientX - pointer.lastX) * scaleX * 1.4, 26, 454)
    pointer.y = Phaser.Math.Clamp(pointer.y + (e.clientY - pointer.lastY) * scaleY * 1.4, 42, 598)
    pointer.lastX = e.clientX
    pointer.lastY = e.clientY
  }
}
function focusStep(step: number) {
  const buttons = Array.from(el('dialog').querySelectorAll<HTMLButtonElement>('button'))
    .filter(button => !button.disabled && button.offsetParent)
  if (!buttons.length) return
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  buttons[index < 0 ? (step > 0 ? 0 : buttons.length - 1) : Phaser.Math.Wrap(index + step, 0, buttons.length)].focus()
}
const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
function controls() {
  const scripted = playtest?.input
  if (scripted) return scripted
  let dx = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
  let dy = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp')
  if (pointer) {
    dx = (pointer.x - game.player.x) * horizontal / 3
    dy = (pointer.y - game.player.y) * vertical / 3
  }
  if (!pointer && Math.hypot(pad.dx, pad.dy) > Math.hypot(dx, dy)) {
    dx = pad.dx
    dy = pad.dy
  }
  const length = Math.max(1, Math.hypot(dx, dy))
  return { dx: dx / length, dy: dy / length, fire: !!pointer || pad.fire || keys.has('Space') || keys.has('KeyZ'), bomb: bombPresses > 0, horizon: horizonPressed }
}

// Standard Gamepad mapping, which DualShock 4 / DualSense report over Bluetooth
const Pad = { Cross: 0, Circle: 1, Square: 2, Triangle: 3, L1: 4, R1: 5, R2: 7, Options: 9, Up: 12, Down: 13, Left: 14, Right: 15 }
const anyModeKeys: Record<number, string> = {
  [Pad.Options]: 'Escape', [Pad.L1]: 'KeyQ', [Pad.R1]: 'KeyE',
  [Pad.Up]: 'ArrowUp', [Pad.Down]: 'ArrowDown', [Pad.Left]: 'ArrowLeft', [Pad.Right]: 'ArrowRight',
}
const flightKeys: Record<number, string> = { [Pad.Circle]: 'KeyX', [Pad.Square]: 'KeyC', [Pad.Triangle]: 'KeyH' }
const pad = { dx: 0, dy: 0, fire: false }
let padMask = 0
const tap = (code: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const deadzone = (value = 0) => Math.abs(value) < .2 ? 0 : (value - Math.sign(value) * .2) / .8
function padPress(button: number) {
  document.body.classList.add('gamepad')
  const code = anyModeKeys[button] ?? (mode === 'flight' ? flightKeys[button] : undefined)
  if (code) tap(code)
  else if (mode === 'flight') return
  else if (button === Pad.Cross) {
    // Synthetic events target window, so Enter can't activate the focused button itself
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click()
    else tap('Enter')
  } else if (button === Pad.Circle) tap('Escape')
}
function pollPad() {
  const gamepad = navigator.getGamepads().find(Boolean)
  if (!gamepad) {
    pad.dx = pad.dy = padMask = 0
    pad.fire = false
    return
  }
  let mask = 0
  for (let i = 0; i < gamepad.buttons.length; i++) if (gamepad.buttons[i].pressed) mask |= 1 << i
  const stickX = deadzone(gamepad.axes[0]), stickY = deadzone(gamepad.axes[1])
  const held = (button: number) => (mask >> button) & 1
  pad.dx = stickX + held(Pad.Right) - held(Pad.Left)
  pad.dy = stickY + held(Pad.Down) - held(Pad.Up)
  pad.fire = !!(held(Pad.Cross) | held(Pad.R2))
  // The stick doubles as a d-pad in menus, so it needs a firmer push than the flight deadzone
  if (Math.abs(stickX) > .6) mask |= 1 << (stickX < 0 ? Pad.Left : Pad.Right)
  if (Math.abs(stickY) > .6) mask |= 1 << (stickY < 0 ? Pad.Up : Pad.Down)
  const edges = mask & ~padMask
  padMask = mask
  for (let i = 0; edges >> i; i++) if ((edges >> i) & 1) padPress(i)
}
window.addEventListener('pointerdown', () => document.body.classList.remove('gamepad'))

const pixelRatio = Math.min(3, Math.max(2, Math.ceil(
  Math.min(innerWidth / screenWidth, innerHeight / screenHeight) * window.devicePixelRatio
)))
const renderWidth = screenWidth * pixelRatio, renderHeight = screenHeight * pixelRatio

function advanceFrame(dt: number) {
  if (game.status !== 'playing') {
    finish += dt
    view.draw(game, dt)
    if (finish >= view.resultDelay) result()
    return
  }
  remaining += dt
  const tick = 1 / 120
  while (remaining >= tick && game.status === 'playing') {
    const input = controls()
    game.step(tick, input)
    playtest?.record()
    if (bombPresses) bombPresses--
    horizonPressed = false
    if (game.bombs !== pilot.bombs || game.repair !== pilot.repair) {
      pilot.repair = game.repair
      pilot.bombs = game.bombs
      save()
      showSupplies()
    }
    remaining -= tick
    for (const event of game.events) {
      if (event.kind === 'horizon' || event.kind === 'collapse') showSupplies()
      if (event.kind === 'boss') setMusic('boss')
      const line = !game.stage ? undefined
        : event.kind === 'boss' ? comms[selected].arrival
        : event.kind === 'enrage' && event.value === 1 ? comms[selected].enrage
        : undefined
      if (line) chatter.push({ line, at: game.time })
      if (event.kind === 'explode' && event.target === 'boss') setMusic('off')
      view.event(event)
    }
  }
  // Lines wait their turn on the game clock, so pause holds them and none talks over another.
  if (chatter[0] && game.time >= chatter[0].at && !radioBusy()) transmit(chatter.shift()!.line)
  if (surgeButton.dataset.state === 'active') showSurge()
  if (game.loadout === 'eclipse' || game.loadout === 'swarm') showWeaponState()
  if (!game.hp) view.burst(game.player.x, game.player.y, 74, .75)
  view.draw(game, dt)
}

class Mission extends Phaser.Scene {
  create() {
    const texture = this.textures.createCanvas('flight', renderWidth, renderHeight)!
    context = texture.context
    this.add.image(0, 0, 'flight').setOrigin(0)
  }

  update(_now: number, delta: number) {
    pollPad()
    if (mode !== 'flight' || playtest?.frozen) return
    advanceFrame(Math.min(delta / 1000, .1))
  }
}

const previewStage = import.meta.env.DEV && stages.find(stage =>
  stage.place.toLowerCase() === new URLSearchParams(location.search).get('landscape'))
if (previewStage) {
  void import('./landscapes/preview').then(({ preview }) => preview(previewStage))
} else {
  new Phaser.Game({
    type: Phaser.CANVAS, width: renderWidth, height: renderHeight, parent: field,
    scene: Mission, pixelArt: false, banner: false,
    input: { mouse: false, touch: false, keyboard: false },
    audio: { noAudio: true },
  })
}

// ?playtest exposes window.playtest; ?playtest=antalya also starts at that boss on autopilot.
const playtestPlace = import.meta.env.DEV ? new URLSearchParams(location.search).get('playtest') : null
if (playtestPlace !== null) {
  void import('./playtest').then(({ createPlaytest }) => {
    playtest = createPlaytest({
      game: () => game,
      start(place, gear) {
        run = 'campaign'
        pilot = readPilot('campaign')
        pilot.cleared = stages.length
        selected = Math.max(0, stages.findIndex(stage => stage.place.toLowerCase() === place.toLowerCase()))
        // The guns the balance test brings to each mission.
        const guns = (['slug', 'salvo', 'drones', 'laser', 'tracker', 'swarm'] as const).slice(0, selected + 1)
        pilot.equipped = slots.find(name => name === gear.loadout) ?? guns[selected]
        pilot.owned = slots.filter(name => name === pilot.equipped || (guns as readonly string[]).includes(name))
        pilot.bombs = gear.bombs ?? 0
        act('launch')
        chatter = []
      },
      frame(dt) { if (mode === 'flight') advanceFrame(dt) },
      refresh() { view.draw(game, 0) },
    })
    Object.assign(window, { playtest })
    if (playtestPlace) {
      const begin = () => {
        if (!context) return void setTimeout(begin, 50)
        playtest!.boss(playtestPlace)
        playtest!.fly()
        playtest!.resume()
      }
      begin()
    }
  })
}

if (import.meta.env.DEV && location.search === '?debrief=istanbul') {
  panel('result', 'Mission clear', 'Istanbul · Preview', [['title', 'Main menu']])
  debrief('win1', stages[0].report, 'ready')
}

if (import.meta.env.DEV && location.search === '?radio') {
  const samples: [Line, string, string][] = [
    ['win1', 'win1 · Istanbul Victory (112 Hz)', 'Deep & muffled · H1-H2 +0.8 dB, 1.14 kHz 95% rolloff'],
    ['loss3', 'loss3 · Defeat 3 (87 Hz)', 'Deepest chest register · 947 Hz 95% rolloff'],
    ['loss1', 'loss1 · Defeat 1 (90 Hz)', 'Clean sigh knee + firm 90 Hz chest authority'],
    ['laser', 'laser · Double Laser (117 Hz)', 'Deep shop clip · sustained phrase ending'],
    ['tip1', 'tip1 · Shop Tip 1 (179 Hz)', 'Darkened 2.15 kHz comms LPF + 45.8% low-chest body'],
    ['welcome', 'welcome · Shop Greeting (178 Hz)', 'Default shop greeting · dark hangar radio'],
    ['vatan', 'vatan · Van Briefing', 'Final mission briefing'],
    ['ammo', 'ammo · Extra Nuke Bought', 'Shop reply from the second nuke on'],
    ['brief1', 'brief1 · Istanbul Briefing (210 Hz)', 'Mission 1 briefing · dark 2.15 kHz comms LPF'],
    ['win6', 'win6 · Campaign finale', 'Leveled dual-register finale debrief'],
  ]
  let current: Line = 'win1'
  function openRadioPreview(autoPlay = false) {
    panel('hangar', 'Hangar radio preview', 'Cockpit comms · Locked in', [['shop', 'Karahan’s shop'], ['title', 'Main menu']])
    el('terminal').hidden = true
    const template = el('shop-radio') as HTMLTemplateElement
    const screen = template.content.firstElementChild!.cloneNode(true) as HTMLElement
    screen.querySelector('small')!.textContent = '72 Hz HPF · Voiced AGC · H2/H3 Chest Exciter (+3.6 dB @ 175 Hz) · 980 Hz Command Presence · 2.15 kHz 24dB/oct Comms LPF'
    screen.querySelector<HTMLButtonElement>('.talk')!.remove()
    const say = radio(screen, startAudio)
    el('content').append(screen)
    for (const [id, title, note] of samples) {
      const btn = document.createElement('button')
      btn.className = 'gear'
      btn.style.gridTemplateColumns = '1fr'
      btn.dataset.active = String(id === current)
      const caption = document.createElement('span')
      const desc = document.createElement('small')
      caption.textContent = title
      desc.textContent = note
      caption.append(desc)
      const tag = document.createElement('b')
      tag.style.gridColumn = '1'
      tag.textContent = id === current ? 'Selected' : 'Play'
      btn.append(caption, tag)
      btn.onclick = () => {
        current = id
        openRadioPreview(true)
      }
      el('content').append(btn)
    }
    say(current, autoPlay ? 'play' : 'ready')
  }
  openRadioPreview(false)
}
