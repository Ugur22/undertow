import type { Loadout } from './combat'

export const stages = [
  { place: 'Istanbul', region: 'Bosphorus · Türkiye', terrain: 'strait', boss: 'Gatekeeper', hp: 410, bonus: 135, special: 'Toll gate',
    objective: 'Gatekeeper stole our flight codes. I hid them in a tea tin. Catch him over the Bosphorus.',
    report: 'Found the tin in the wreck. Empty. Gatekeeper sent the codes to a relay at Uçhisar Castle.',
    briefing: 'Amber interceptors lead your turns. Reverse course after they fire. Hit Gatekeeper through the open gate, and move when his nose glows red.' },
  { place: 'Cappadocia', region: 'Göreme · Türkiye', terrain: 'valley', boss: 'Kestrel', hp: 560, bonus: 190, special: 'Afterburner',
    objective: 'Kestrel is using our codes to hide a convoy among the balloons. Knock out the relay.',
    report: 'The convoy just lit up on radar. One cargo plane broke away for Antalya. Its call sign is ours.',
    briefing: 'Green skimmers dodge your first burst. Kestrel’s trail catches fire behind him. Stay off it and shoot when he stops up top.' },
  { place: 'Antalya', region: 'Turquoise Coast · Türkiye', terrain: 'reef', boss: 'Riptide', hp: 740, bonus: 245, special: 'Rip current',
    objective: 'Two jets on radar, both flying as you. Get past Riptide and follow the impostor inland.',
    report: 'The second jet has no pilot. We picked up its command signal over Amman.',
    briefing: 'Pink hunters shadow your jet. Break their missile lock with a sharp turn. Riptide’s current drags you and his shots, so steer against it to reach the gap.' },
  { place: 'Amman', region: 'Citadel · Jordan', terrain: 'hills', boss: 'Sandstorm', hp: 960, bonus: 310, special: 'Demolition',
    objective: 'Pick up the signal over Amman’s Citadel. Follow Sandstorm north to the transmitter near Jerash.',
    report: 'We traced the signal to Nightfall over Dubai. He’s about to send a whole squadron home under your name.',
    briefing: 'Hide from Sandstorm’s fire behind the columns and lean out to shoot. Leave the ringed ground and any column that glows.' },
  { place: 'Dubai', region: 'Gulf coast · UAE', terrain: 'city', boss: 'Nightfall', hp: 760, bonus: 600, special: 'Live links',
    objective: 'Nightfall’s drones have clearance to land in Istanbul. Cut his command link before they reach the runway.',
    report: 'The drones turned out to sea. One last echo of your call sign just came through over Lake Van.',
    briefing: 'Fly through Nightfall’s cyan links to cut them. Stay clear of the red ones. Cut them all and his shield drops.' },
  { place: 'Van', region: 'Lake Van · Türkiye', terrain: 'lake', boss: 'Echo', hp: 1080, bonus: 700, special: 'Rewind',
    objective: 'Echo has a copy of the stolen codes. Intercept him above the lake before he can rebuild the squadron.',
    report: 'Echo is down and the last copy of the codes went with him. That was the final mission: the whole route is clear. Replay any mission or fly arcade whenever you like.',
    briefing: 'Echo plays his shots, then rewinds them back along the same paths. Watch behind you and hit him during the rewind.' },
] as const
export type Stage = typeof stages[number]

export const equipment = {
  slug: { unlock: 0, name: 'Twin cannon', cost: 0, role: 'Ballistic', dps: '20 DPS', mount: 'Wing guns', info: 'Two rapid-fire guns.' },
  salvo: { unlock: 0, name: 'Twin rockets', cost: 150, role: 'Ordnance', dps: '25 DPS', mount: 'Wing pods + inner guns', info: 'Two unguided rockets in parallel.' },
  laser: { unlock: 3, name: 'Double laser', cost: 275, role: 'Piercing', dps: '29 DPS', mount: 'Wing beams + inner guns', surge: true, info: 'Twin blue beams pierce targets in two lanes.' },
  spread: { unlock: 2, name: 'Scattergun', cost: 225, role: 'Crowd fan', dps: '30 DPS', mount: 'Wide barrels + inner guns', info: 'Adds angled fire to clear formations.' },
  drones: { unlock: 2, name: 'Wingman Drones', cost: 350, role: 'Escort', dps: '32 DPS', mount: 'Two drones + wing guns', info: 'Drones fire automatically. Bank to aim their shots at enemies and missiles.' },
  tracker: { unlock: 4, name: 'Tracking laser', cost: 350, role: 'Auto-lock', dps: '27 DPS', mount: 'Nose turret + wing guns', surge: true, info: 'Locks onto the nearest target ahead.' },
  eclipse: { unlock: 4, name: 'Eclipse', cost: 650, role: 'Absorb + arc', dps: '20 + 60 BURST', mount: 'Aegis field + wing guns', info: 'Catch shots. Release at three arcs for a stronger burst and faster recharge.' },
  swarm: { unlock: 3, name: 'Swarm Micro-Missiles', cost: 500, role: 'Multi-lock', dps: '35 DPS', mount: 'Wing racks + inner guns', info: 'Hold fire to launch five guided missiles. Spare locks stack on the same target.' },
} satisfies Record<Loadout, { unlock: number; name: string; cost: number; role: string; dps: string; mount: string; info: string; surge?: boolean }>
export const slots = Object.keys(equipment) as Loadout[]
export const bombCapacity = 5
export const supplies = {
  bomb: { name: 'Nuke', info: 'X / Shift · Double-tap for Hyper Blast.', campaign: 25, arcade: 100 },
  repair: { name: 'Repair kit', info: 'Restores 25 hull once at 75 or below.', campaign: 30, arcade: 120 },
  shield: { name: 'Gold S shield', info: 'Start your next flight with an extra life.', campaign: 35, arcade: 140 },
  horizon: { name: 'Event Horizon', info: 'H · Pull in foes and shots once per flight.', campaign: 1050, arcade: 1500 },
}
export type Supply = keyof typeof supplies
export type Pilot = {
  bombs: number; repair: boolean; shield: boolean; horizon: boolean; bank: number; owned: Loadout[]; equipped: Loadout; best: number; cleared: number
  stowed?: Loadout[]
}
export const storageKeys = { arcade: 'undertow.pilot.v1', campaign: 'undertow.campaign.v2' }
export type Run = keyof typeof storageKeys
const arcadePrices: Partial<Record<Loadout, number>> = { spread: 500, drones: 750, tracker: 1000 }

export function price(run: Run, name: Loadout) {
  if (run === 'arcade') return arcadePrices[name] ?? 0
  return equipment[name].cost
}

export const resalePercent = 80

export function resalePrice(item: Loadout | 'bomb') {
  const cost = item === 'bomb' ? supplies.bomb.campaign : equipment[item].cost
  return Math.floor(cost * resalePercent / 100)
}

function cleanStowed(pilot: Pilot) {
  if (!pilot.stowed) return
  const next = slots.filter(name => pilot.owned.includes(name) && name !== pilot.equipped && pilot.stowed!.includes(name))
  if (next.length) pilot.stowed = next
  else delete pilot.stowed
}

function migrateSlot(item: unknown) {
  if (item === 'rocket' || item === 'railLance') return 'drones'
  if (item === 'broadside' || item === 'torch') return 'swarm'
  return item
}

export function readPilot(run: Run, raw: string | null = null): Pilot {
  const pilot: Pilot = { bombs: run === 'campaign' ? 1 : 0, repair: false, shield: false, horizon: false, bank: 0, best: 0, owned: slots.filter(name => price(run, name) === 0), equipped: 'slug', cleared: 0 }
  if (!raw) return pilot
  try {
    const data = JSON.parse(raw)
    if (!Number.isSafeInteger(data?.bank) || data.bank < 0 || !Number.isSafeInteger(data.best)
      || data.best < 0 || !Array.isArray(data.owned)) return pilot
    pilot.bank = data.bank
    pilot.repair = data.repair === true
    pilot.shield = data.shield === true
    data.owned = data.owned.map(migrateSlot)
    data.equipped = migrateSlot(data.equipped)
    pilot.bombs = Number.isSafeInteger(data.bombs) && data.bombs > 0 ? Math.min(bombCapacity, data.bombs) : 0
    // Legacy pilots carried Horizon in slot 9. Keep the unlock without equipping it as a gun.
    pilot.horizon = data.horizon === true || data.owned.includes('horizon')
    pilot.best = data.best
    pilot.owned = slots.filter(name => pilot.owned.includes(name) || data.owned.includes(name))
    if (pilot.owned.includes(data.equipped)) pilot.equipped = data.equipped
    if (Array.isArray(data.stowed)) {
      pilot.stowed = data.stowed.map(migrateSlot).filter((item: unknown): item is Loadout => typeof item === 'string' && slots.includes(item as Loadout))
      cleanStowed(pilot)
    }
    if (run === 'campaign' && Number.isInteger(data.cleared) && data.cleared >= 0 && data.cleared <= stages.length) {
      pilot.cleared = data.cleared
    }
  } catch { /* Invalid JSON should leave a fresh pilot. */ }
  return pilot
}

export function supplyFull(pilot: Pilot, item: Supply) {
  return item === 'bomb' ? pilot.bombs >= bombCapacity : pilot[item]
}

export function buySupply(pilot: Pilot, run: Run, item: Supply) {
  const cost = supplies[item][run]
  if (pilot.bank < cost || supplyFull(pilot, item)) return false
  pilot.bank -= cost
  if (item === 'bomb') pilot.bombs++
  else pilot[item] = true
  return true
}

export function sellSupply(pilot: Pilot, run: Run, item: Supply) {
  if (run !== 'campaign' || item !== 'bomb' || pilot.bombs <= 0) return false
  pilot.bombs--
  pilot.bank += resalePrice('bomb')
  return true
}

export function isStowed(pilot: Pilot, name: Loadout) {
  return Boolean(pilot.stowed?.includes(name))
}

export function toggleStow(pilot: Pilot, name: Loadout) {
  if (!pilot.owned.includes(name) || pilot.equipped === name) return false
  const stowed = new Set(pilot.stowed)
  if (stowed.has(name)) stowed.delete(name)
  else stowed.add(name)
  pilot.stowed = [...stowed]
  cleanStowed(pilot)
  return true
}

export function flightRack(pilot: Pilot) {
  return slots.filter(name => pilot.owned.includes(name) && !isStowed(pilot, name))
}

export function requiredMission(pilot: Pilot, run: Run, name: Loadout) {
  const { unlock } = equipment[name]
  if (run === 'campaign' && !pilot.owned.includes(name) && pilot.cleared < unlock) return stages[unlock - 1]
}

export function outfit(pilot: Pilot, run: Run, name: Loadout) {
  if (!pilot.owned.includes(name)) {
    const cost = price(run, name)
    if (requiredMission(pilot, run, name) || pilot.bank < cost) return false
    pilot.bank -= cost
    pilot.owned.push(name)
  }
  pilot.equipped = name
  cleanStowed(pilot)
  return true
}

export function sell(pilot: Pilot, run: Run, name: Loadout) {
  const payout = resalePrice(name)
  if (run !== 'campaign' || !payout || !pilot.owned.includes(name)) return false
  pilot.owned = pilot.owned.filter(item => item !== name)
  if (pilot.equipped === name) pilot.equipped = 'slug'
  pilot.bank += payout
  cleanStowed(pilot)
  return true
}

export function tradeCandidate(pilot: Pilot, run: Run, target: Loadout): Loadout | undefined {
  if (run !== 'campaign' || pilot.owned.includes(target) || requiredMission(pilot, run, target)) return
  const cost = price(run, target)
  if (pilot.bank >= cost) return
  const eligible = pilot.owned.filter(item => {
    const payout = resalePrice(item)
    return payout > 0 && pilot.bank + payout >= cost
  })
  if (!eligible.length) return
  const keepLaser = 'surge' in equipment[target]
    ? eligible.filter(item => !('surge' in equipment[item]))
    : eligible
  const pool = keepLaser.length ? keepLaser : eligible
  if (pool.includes(pilot.equipped)) return pilot.equipped
  return pool.sort((a, b) => resalePrice(a) - resalePrice(b))[0]
}

export function trade(pilot: Pilot, run: Run, target: Loadout) {
  const from = tradeCandidate(pilot, run, target)
  if (!from) return
  const net = resalePrice(from) - price(run, target)
  if (!sell(pilot, run, from) || !outfit(pilot, run, target)) return
  return { from, net }
}

export function settle(pilot: Pilot, credits: number, outcome: 'won' | 'lost' | 'aborted', stage?: Stage) {
  const firstClear = outcome === 'won' && stage && stage === stages[pilot.cleared]
  const bonus = firstClear ? stage.bonus : 0
  if (firstClear) pilot.cleared++
  const paid = !stage || outcome === 'won' ? credits : outcome === 'lost' ? Math.floor(credits / 2) : 0
  pilot.bank += paid + bonus
  pilot.best = Math.max(pilot.best, paid)
  return { paid, bonus }
}
