import type { Loadout } from './combat'

export const stages = [
  { place: 'Istanbul', region: 'Bosphorus · Türkiye', terrain: 'strait', boss: 'Gatekeeper', hp: 410, bonus: 135, special: 'Rail cannon',
    landmark: 'Maiden’s Tower', loan: null,
    objective: 'Gatekeeper stole our flight codes. I hid them in a tea tin. Catch him over the Bosphorus.',
    report: 'Found the tin in the wreck. Empty. Gatekeeper sent the codes to a relay at Uçhisar Castle.',
    briefing: 'Amber interceptors lead your turns. Reverse course after they fire. Dodge when Gatekeeper’s nose glows red.' },
  { place: 'Cappadocia', region: 'Göreme · Türkiye', terrain: 'valley', boss: 'Kestrel', hp: 560, bonus: 190, special: 'Twin seekers',
    landmark: 'Uçhisar Castle', loan: 'broadside',
    objective: 'Kestrel is using our codes to hide a convoy among the balloons. Knock out the relay.',
    report: 'The convoy just lit up on radar. One cargo plane broke away for Antalya. Its call sign is ours.',
    briefing: 'Green skimmers dodge your first burst. Follow their sidestep and cut across Kestrel’s missiles.' },
  { place: 'Antalya', region: 'Turquoise Coast · Türkiye', terrain: 'reef', boss: 'Riptide', hp: 740, bonus: 245, special: 'Split rails',
    landmark: 'Lower Düden Falls', loan: 'eclipse',
    objective: 'Two jets on radar, both flying as you. Get past Riptide and follow the impostor inland.',
    report: 'The second jet has no pilot. It’s taking orders from a transmitter in Wadi Rum.',
    briefing: 'Pink hunters shadow your jet. Break their missile lock with a sharp turn and slip between Riptide’s rails.' },
  { place: 'Wadi Rum', region: 'Valley of the Moon · Jordan', terrain: 'dunes', boss: 'Sandstorm', hp: 960, bonus: 310, special: 'Rail cascade',
    landmark: 'Burdah Rock Bridge', loan: 'tracker',
    objective: 'Sandstorm guards the transmitter near Burdah. Bring him down so we can trace the signal.',
    report: 'We traced the signal to Nightfall over Dubai. He’s about to send a whole squadron home under your name.',
    briefing: 'Sandstorm fires from one wing, then the nose, then the other wing. Slip past each beam as it fades.' },
  { place: 'Dubai', region: 'Gulf coast · UAE', terrain: 'city', boss: 'Nightfall', hp: 1180, bonus: 600, special: 'Missile barrage',
    landmark: 'Palm Jumeirah', loan: null,
    objective: 'Nightfall’s drones have clearance to land in Istanbul. Cut his command link before they reach the runway.',
    report: 'Every drone just turned out to sea. Istanbul cleared you for landing. I changed the codes. You bring the tea.',
    briefing: 'Nightfall combines guided salvos with three rail strikes. Save a bomb for the second phase.' },
] as const
export type Stage = typeof stages[number]

export const equipment = {
  slug: { unlock: 0, name: 'Twin cannon', cost: 0, role: 'Ballistic', dps: '21 DPS', mount: 'Wing guns', info: 'Two rapid-fire guns.' },
  salvo: { unlock: 0, name: 'Twin rockets', cost: 150, role: 'Ordnance', dps: '27 DPS', mount: 'Wing pods + inner guns', info: 'Two unguided rockets in parallel.' },
  laser: { unlock: 3, name: 'Double laser', cost: 275, role: 'Piercing', dps: '29–36 DPS', mount: 'Wing beams + inner guns', surge: true, info: 'Twin blue beams pierce targets in two lanes.' },
  spread: { unlock: 2, name: 'Scattergun', cost: 225, role: 'Crowd fan', dps: '32 DPS', mount: 'Wide barrels + inner guns', info: 'Adds angled fire to clear formations.' },
  rocket: { unlock: 2, name: 'Seeker pods', cost: 350, role: 'Homing', dps: '25 DPS', mount: 'Nose pod + wing guns', info: 'Adds guided rockets for armored targets.' },
  tracker: { unlock: 4, name: 'Tracking laser', cost: 350, role: 'Auto-lock', dps: '26 DPS', mount: 'Nose turret + wing guns', surge: true, info: 'Locks onto the nearest target ahead.' },
  eclipse: { unlock: 4, name: 'Eclipse', cost: 650, role: 'Absorb + arc', dps: '21 + 60 BURST', mount: 'Aegis field + wing guns', info: 'Catch shots. Release at three arcs for a stronger burst and faster recharge.' },
  broadside: { unlock: 3, name: 'Broadside', cost: 500, role: 'Flank chain', dps: '21 + 2×3 ARC', mount: 'Core rounds + wing guns', info: 'Cannon kills strike nearby enemies on both sides after 0.2s.' },
} satisfies Record<Loadout, { unlock: number; name: string; cost: number; role: string; dps: string; mount: string; info: string; surge?: boolean }>
export const slots = Object.keys(equipment) as Loadout[]
export const bombCapacity = 5
export const supplies = {
  bomb: { name: 'Nuke', campaign: 25, arcade: 100 },
  horizon: { name: 'Event Horizon', campaign: 1050, arcade: 1500 },
}
export type Supply = keyof typeof supplies
export type Pilot = {
  bombs: number; horizon: boolean; bank: number; owned: Loadout[]; equipped: Loadout; best: number; cleared: number
  stowed?: Loadout[]
}
export const storageKeys = { arcade: 'undertow.pilot.v1', campaign: 'undertow.campaign.v2' }
export type Run = keyof typeof storageKeys
const arcadePrices: Partial<Record<Loadout, number>> = { spread: 500, rocket: 750, tracker: 1000 }

export function price(run: Run, name: Loadout) {
  if (run === 'arcade') return arcadePrices[name] ?? 0
  return equipment[name].cost
}

function cleanStowed(pilot: Pilot) {
  if (!pilot.stowed) return
  const next = slots.filter(name => pilot.owned.includes(name) && name !== pilot.equipped && pilot.stowed!.includes(name))
  if (next.length) pilot.stowed = next
  else delete pilot.stowed
}

export function readPilot(run: Run, raw: string | null = null): Pilot {
  const pilot: Pilot = { bombs: 0, horizon: false, bank: 0, best: 0, owned: slots.filter(name => price(run, name) === 0), equipped: 'slug', cleared: 0 }
  if (!raw) return pilot
  try {
    const data = JSON.parse(raw)
    if (!Number.isSafeInteger(data?.bank) || data.bank < 0 || !Number.isSafeInteger(data.best)
      || data.best < 0 || !Array.isArray(data.owned)) return pilot
    pilot.bank = data.bank
    if (Number.isSafeInteger(data.bombs) && data.bombs > 0) pilot.bombs = Math.min(bombCapacity, data.bombs)
    // Legacy pilots carried Horizon in slot 9. Keep the unlock without equipping it as a gun.
    pilot.horizon = data.horizon === true || data.owned.includes('horizon')
    pilot.best = data.best
    pilot.owned = slots.filter(name => pilot.owned.includes(name) || data.owned.includes(name))
    if (pilot.owned.includes(data.equipped)) pilot.equipped = data.equipped
    if (Array.isArray(data.stowed)) {
      pilot.stowed = data.stowed.filter((item: unknown): item is Loadout => typeof item === 'string' && slots.includes(item as Loadout))
      cleanStowed(pilot)
    }
    if (run === 'campaign' && Number.isInteger(data.cleared) && data.cleared >= 0 && data.cleared <= stages.length) {
      pilot.cleared = data.cleared
    }
  } catch { /* Invalid JSON should leave a fresh pilot. */ }
  return pilot
}

export function buySupply(pilot: Pilot, run: Run, item: Supply) {
  const cost = supplies[item][run]
  if (pilot.bank < cost || (item === 'bomb' ? pilot.bombs >= bombCapacity : pilot.horizon)) return false
  pilot.bank -= cost
  if (item === 'bomb') pilot.bombs++
  else pilot.horizon = true
  return true
}

export function sellSupply(pilot: Pilot, run: Run, item: Supply) {
  if (run !== 'campaign' || item !== 'bomb' || pilot.bombs <= 0) return false
  pilot.bombs--
  pilot.bank += supplies.bomb.campaign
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

export function flightRack(pilot: Pilot, loan?: Loadout) {
  return slots.filter(name => name === loan || (pilot.owned.includes(name) && !isStowed(pilot, name)))
}

export function missionLoan(pilot: Pilot, stage?: Stage) {
  if (!stage?.loan || stages.indexOf(stage) > pilot.cleared || pilot.owned.includes(stage.loan)) return
  return stage.loan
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
  const refund = price(run, name)
  if (run !== 'campaign' || !refund || !pilot.owned.includes(name)) return false
  pilot.owned = pilot.owned.filter(item => item !== name)
  if (pilot.equipped === name) pilot.equipped = 'slug'
  pilot.bank += refund
  cleanStowed(pilot)
  return true
}

export function tradeCandidate(pilot: Pilot, run: Run, target: Loadout): Loadout | undefined {
  if (run !== 'campaign' || pilot.owned.includes(target) || requiredMission(pilot, run, target)) return
  const cost = price(run, target)
  if (pilot.bank >= cost) return
  const eligible = pilot.owned.filter(item => {
    const refund = price(run, item)
    return refund > 0 && pilot.bank + refund >= cost
  })
  if (!eligible.length) return
  const keepLaser = 'surge' in equipment[target]
    ? eligible.filter(item => !('surge' in equipment[item]))
    : eligible
  const pool = keepLaser.length ? keepLaser : eligible
  if (pool.includes(pilot.equipped)) return pilot.equipped
  return pool.sort((a, b) => price(run, a) - price(run, b))[0]
}

export function trade(pilot: Pilot, run: Run, target: Loadout) {
  const from = tradeCandidate(pilot, run, target)
  if (!from) return
  const net = price(run, from) - price(run, target)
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
