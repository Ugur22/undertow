import { railCharge, railDuration, type Combat } from './combat'

type Sound = Combat['events'][number]['kind'] | 'select' | 'won' | 'launch' | 'breakup'
let context: AudioContext
let master: GainNode
// Everything except radio voice, so one gain can duck the whole game under dialogue.
let world: GainNode
let voice: AnalyserNode
const voiceSamples = new Float32Array(512)
let noise: AudioBuffer
let blast: AudioBuffer
let muted = false
let cancelRadio: (() => void) | undefined
const radioCache = new Map<string, AudioBuffer>()

function biquad(rate: number, type: 'highpass' | 'lowpass' | 'bandpass' | 'peaking', freq: number, q: number, gainDb = 0) {
  const w0 = 2 * Math.PI * freq / rate
  const cos = Math.cos(w0), sin = Math.sin(w0)
  const alpha = sin / (2 * q)
  const a = 10 ** (gainDb / 40)
  let b0 = 0, b1 = 0, b2 = 0, a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha
  if (type === 'highpass') {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0
  } else if (type === 'lowpass') {
    b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0
  } else if (type === 'bandpass') {
    b0 = alpha; b2 = -alpha
  } else {
    b0 = 1 + alpha * a; b1 = -2 * cos; b2 = 1 - alpha * a
    a0 = 1 + alpha / a; a2 = 1 - alpha / a
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return (x: number) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x; y2 = y1; y1 = y
    return y
  }
}

// Shape all radio dialogue into dark, chest-projected cockpit comms: lift soft voiced phrase tails
// without boosting < -33 dBFS breaths, reinforce H2/H3 chest harmonics, and roll off > 2.15 kHz treble.
function shapeRadio(raw: AudioBuffer) {
  const rate = raw.sampleRate
  const input = raw.getChannelData(0)
  const n = input.length
  const shaped = context.createBuffer(1, n, rate)
  const out = shaped.getChannelData(0)
  const voicedDet = new Float32Array(n)

  const hp = biquad(rate, 'highpass', 72, .71)
  const detHp = biquad(rate, 'highpass', 75, .707)
  const detLp = biquad(rate, 'lowpass', 950, .707)
  for (let i = 0; i < n; i++) {
    const clean = hp(input[i])
    out[i] = clean
    voicedDet[i] = detLp(detHp(clean))
  }

  const half = Math.floor(rate * .11) >> 1
  const prefBroad = new Float64Array(n + 1)
  const prefVoiced = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) {
    prefBroad[i + 1] = prefBroad[i] + out[i] * out[i]
    prefVoiced[i + 1] = prefVoiced[i] + voicedDet[i] * voicedDet[i]
  }

  const step = Math.max(1, Math.floor(rate * .01))
  const voicedLevels: number[] = []
  for (let i = 0; i < n; i += step) {
    const a = Math.max(0, i - half), b = Math.min(n, i + half)
    const vRms = Math.sqrt((prefVoiced[b] - prefVoiced[a]) / (b - a))
    const bRms = Math.sqrt((prefBroad[b] - prefBroad[a]) / (b - a))
    if (vRms > .018 && vRms / (bRms + 1e-9) > .45) voicedLevels.push(bRms)
  }
  voicedLevels.sort((a, b) => a - b)
  const clipMed = voicedLevels.length ? voicedLevels[Math.floor(voicedLevels.length * .55)] : .08
  const targetRms = .155
  const baseGain = Math.max(.55, Math.min(2.8, targetRms / Math.max(.025, clipMed)))
  const baseDb = 20 * Math.log10(baseGain)

  let gain = .9
  const atk = Math.exp(-1 / (rate * .014))
  const rel = Math.exp(-1 / (rate * .095))
  const voicedGate = new Float32Array(n)
  let vGate = 0
  const gateSmooth = Math.exp(-1 / (rate * .02))

  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half), b = Math.min(n, i + half)
    const bRms = Math.sqrt((prefBroad[b] - prefBroad[a]) / (b - a))
    const vRms = Math.sqrt((prefVoiced[b] - prefVoiced[a]) / (b - a))
    const speechWeight = vRms / (bRms + 1e-9) > .45 ? Math.max(0, Math.min(1, (bRms - .022) / .023)) : 0
    vGate = gateSmooth * vGate + (1 - gateSmooth) * speechWeight
    voicedGate[i] = vGate

    const errDb = 20 * Math.log10(targetRms / Math.max(.022, bRms))
    const gDb = Math.max(-8, Math.min(10, errDb * .85 + baseDb * .15))
    const desired = .85 * (1 - speechWeight) + 10 ** (gDb / 20) * speechWeight
    const c = desired < gain ? atk : rel
    gain = c * gain + (1 - c) * desired
    out[i] *= gain
  }

  const fundBp = biquad(rate, 'bandpass', 125, .9)
  const harmHp = biquad(rate, 'highpass', 175, .75)
  const harmLp = biquad(rate, 'lowpass', 700, .75)
  const h2Body = biquad(rate, 'peaking', 175, .82, 3.6)
  const mudTrim = biquad(rate, 'peaking', 380, 1.2, -2.2)
  const commandPres = biquad(rate, 'peaking', 980, .9, 3.1)
  const dc = biquad(rate, 'highpass', 60, .707)
  const lp1 = biquad(rate, 'lowpass', 2150, .707)
  const lp2 = biquad(rate, 'lowpass', 2280, .82)
  const drive = 1.34, bias = .05
  const biasOff = Math.tanh(bias * drive), norm = 1 / Math.tanh(drive)

  for (let i = 0; i < n; i++) {
    const dry = out[i]
    const f = fundBp(dry)
    const evenOdd = f * Math.abs(f) * 2.1 + (f >= 0 ? f * f : -.35 * f * f) * 1.5
    let x = dry + harmLp(harmHp(evenOdd)) * .48 * voicedGate[i]
    x = commandPres(mudTrim(h2Body(x)))
    x = (Math.tanh((x + bias) * drive) - biasOff) * norm * .95
    x = lp2(lp1(dc(x)))
    out[i] = .89 * Math.tanh(x / .89)
  }
  return shaped
}
const victoryNotes = [294, 440, 587, 740, 880, 1175]
const noteLength = .58
const noteSpacing = .094
const volume = .46
const lastPlayed = new Map<Sound, number>()
const spacing: Partial<Record<Sound, number>> = { hit: .042, deflect: .06, shoot: .045, drones: .075, intercept: .045, capture: .06, spread: .08, charge: .05, rail: .05, pod: .09, blaster: .09, plasma: .11 }

export function enableAudio() {
  if (!window.AudioContext) return
  if (!context) {
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = muted ? 0 : volume
    // Keep headroom when a bomb detonates several targets in one frame.
    const limiter = context.createWaveShaper()
    limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => .9 * Math.tanh((i - 1024) / 920))
    master.connect(limiter).connect(context.destination)
    world = context.createGain()
    world.connect(master)
    voice = context.createAnalyser()
    voice.fftSize = voiceSamples.length
    noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    blast = makeBlast(data)
  }
  if (context.state === 'suspended') void context.resume()
}

export function toggleMute() {
  muted = !muted
  if (muted) stopRadio()
  if (master) master.gain.setTargetAtTime(muted ? 0 : volume, context.currentTime, .01)
  return muted
}

function loadRadio(clip: string, signal?: AbortSignal) {
  const cached = radioCache.get(clip)
  if (cached) return Promise.resolve(cached)
  return fetch(clip, { signal })
    .then(response => response.arrayBuffer())
    .then(bytes => context.decodeAudioData(bytes))
    .then(raw => {
      const shaped = shapeRadio(raw)
      radioCache.set(clip, shaped)
      return shaped
    })
}

// shapeRadio is a synchronous pass over every sample, so in-flight clips are shaped before takeoff.
export function preloadRadio(clip: string) {
  if (context && !radioCache.has(clip)) loadRadio(clip).catch(() => {})
}

// 0–1 loudness of the radio voice right now, for animating the speaker's portrait.
export function radioLevel() {
  if (!voice) return 0
  voice.getFloatTimeDomainData(voiceSamples)
  let sum = 0
  for (const x of voiceSamples) sum += x * x
  return Math.min(1, Math.sqrt(sum / voiceSamples.length) * 5)
}

export function radioBusy() {
  return !!cancelRadio
}

export function stopRadio() {
  cancelRadio?.()
}

export function playRadio(clip: string, afterVictory: boolean, update: (seconds: number | null) => void) {
  stopRadio()
  if (!clip || !context || muted || document.hidden) return update(null)
  const source = context.createBufferSource()
  const start = context.currentTime + (afterVictory ? noteLength + (victoryNotes.length - 1) * noteSpacing : 0)
  const request = new AbortController()
  let timer: number | undefined
  cancelRadio = () => {
    cancelRadio = undefined
    request.abort()
    window.clearInterval(timer)
    source.onended = null
    if (source.buffer) source.stop()
    source.disconnect()
    world.gain.cancelScheduledValues(context.currentTime)
    world.gain.setTargetAtTime(1, context.currentTime, .25)
    update(null)
  }
  loadRadio(clip, request.signal)
    .then(buffer => {
      if (request.signal.aborted) return
      source.buffer = buffer
      source.connect(master)
      source.connect(voice)
      source.onended = stopRadio
      const at = Math.max(start, context.currentTime)
      world.gain.setTargetAtTime(.3, at, .06)
      source.start(at)
      timer = window.setInterval(() => update(context.currentTime - at), 80)
    })
    .catch(() => {
      if (!request.signal.aborted) stopRadio()
    })
}

type Envelope = { delay?: number; attack?: number; hold?: number; q?: number; at?: number; bus?: GainNode }

function play(type: 'sine' | 'triangle' | 'bandpass' | 'lowpass', from: number, to: number,
  duration: number, level: number, { delay = 0, attack = .002, hold = 0, q = .7, at = context.currentTime, bus = world }: Envelope = {}) {
  const start = at + delay
  const end = start + duration
  const gain = context.createGain()
  gain.connect(bus)
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(level, start + attack)
  gain.gain.setValueAtTime(level, start + attack + hold)
  gain.gain.exponentialRampToValueAtTime(level * .002, end)

  if (type === 'bandpass' || type === 'lowpass') {
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    source.connect(filter).connect(gain)
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, end)
    source.start(start, Math.random() * (noise.duration - duration), duration)
  } else {
    const source = context.createOscillator()
    source.type = type
    source.connect(gain)
    source.frequency.setValueAtTime(from, start)
    source.frequency.exponentialRampToValueAtTime(to, start + duration * .36)
    source.start(start)
    source.stop(end)
  }
}

type Music = 'off' | 'title' | 'flight' | 'boss'
let score: { mode: Music; bus: GainNode; timer: number } | undefined

// The low pedal stays in place under a shifting minor second.
const flight = [
  [35, 42, 47, 50, 54], [35, 42, 48, 50, 55], [31, 43, 47, 50, 54], [30, 42, 46, 49, 55],
  [35, 42, 47, 50, 57], [35, 43, 48, 52, 55], [28, 40, 47, 50, 55], [30, 42, 46, 49, 55],
]
const battle = [
  [35, 42, 47, 50, 54], [36, 43, 48, 52, 55], [35, 42, 47, 50, 53], [30, 42, 46, 49, 55],
]
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

// A low D pedal under slow, close-spaced strings and a descending horn response.
const titleChords = [
  [38, 45, 50, 53], [38, 46, 51, 55], [34, 41, 50, 53], [33, 40, 49, 52],
  [38, 45, 50, 53], [31, 43, 46, 50], [39, 46, 51, 55], [38, 45, 50, 57],
]

function ensemble(pitch: number, at: number, duration: number, bus: GainNode, horn = false) {
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = .55
  filter.frequency.setValueAtTime(pitch * 1.6, at)
  filter.frequency.exponentialRampToValueAtTime(pitch * (horn ? 6 : 3.8), at + duration * .37)
  filter.frequency.exponentialRampToValueAtTime(pitch * 1.5, at + duration)
  const envelope = context.createGain()
  filter.connect(envelope).connect(bus)
  const peak = horn ? .085 : .036
  envelope.gain.setValueAtTime(0, at)
  envelope.gain.linearRampToValueAtTime(peak, at + (horn ? .19 : .82))
  envelope.gain.linearRampToValueAtTime(peak * .72, at + duration * .73)
  envelope.gain.linearRampToValueAtTime(0, at + duration)
  for (const detune of [-7, 0, 6]) {
    const voice = context.createOscillator()
    voice.type = detune ? 'sawtooth' : 'triangle'
    voice.frequency.value = pitch
    voice.detune.setValueAtTime(detune - (horn ? 14 : 3), at)
    voice.detune.linearRampToValueAtTime(detune, at + .24)
    voice.connect(filter)
    voice.start(at)
    voice.stop(at + duration)
  }
}

function titleStep(index: number, at: number, tick: number, bus: GainNode) {
  const step = index % 16
  const bar = Math.floor(index / 16) % titleChords.length
  const chord = titleChords[bar]
  const timing = { at, bus }
  if (step === 0) {
    for (const note of chord) ensemble(hz(note), at, tick * 20, bus)
    const sub = hz(chord[0] - 12)
    play('sine', sub, sub, tick * 19, .115, { ...timing, attack: .28, hold: tick * 13 })
  }
  if (step === 2 || step === 10) {
    const call = [[45, 0], [46, 45], [43, 0], [40, 0], [50, 51], [55, 50], [51, 45], [38, 0]][bar]
    const note = call[step === 2 ? 0 : 1]
    if (note) ensemble(hz(note), at, tick * (step === 2 && !call[1] ? 13 : 7), bus, true)
  }
  if (step === 0 || step === 8 || (step === 14 && bar % 2 === 1)) {
    const force = step === 0 ? 1 : step === 8 ? .72 : .45
    play('sine', 89, 46, 1.1, .32 * force, timing)
    play('triangle', 133, 71, .72, .17 * force, timing)
    play('lowpass', 1330, 135, .37, .44 * force, timing)
    play('lowpass', 255, 68, 2.4, .45 * force, { ...timing, delay: .09, attack: .15 })
  }
}

function hall(bus: GainNode) {
  const tail = context.createConvolver()
  const impulse = context.createBuffer(2, context.sampleRate * 2.6, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4
  }
  tail.buffer = impulse
  const wet = context.createGain()
  wet.gain.value = .23
  bus.connect(tail).connect(wet).connect(world)
}

function musicStep(index: number, at: number, tick: number, bus: GainNode, boss: boolean) {
  const step = index % 16
  const bar = Math.floor(index / 16)
  const chords = boss ? battle : flight
  const chord = chords[bar % chords.length]
  const timing = { at, bus }
  if (step === 0) {
    const root = hz(chord[0])
    play('sine', root, root, tick * 20, .09, { ...timing, attack: tick, hold: tick * 13 })
    for (const note of chord.slice(1)) {
      const pitch = hz(note)
      const swell = { ...timing, attack: tick * 3, hold: tick * 10 }
      play('triangle', pitch, pitch * 1.004, tick * 25, .048, swell)
      play('sine', pitch * .993, pitch * .995, tick * 26, .028, swell)
    }
  }
  if ((boss ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 3, 6, 10, 14]).includes(step)) {
    const bass = hz(chord[0] + (step === 3 || step === 11 ? 12 : 0))
    play('triangle', bass, bass, tick * 4, .18, { ...timing, attack: .009, hold: tick * .8 })
    play('triangle', bass * 2, bass * 2, tick * 2, .075, { ...timing, attack: .01 })
  }
  const pulse = boss ? [1, 3, 5, 6, 9, 11, 13, 15] : [2, 6, 11]
  const accent = pulse.indexOf(step)
  if (accent >= 0) {
    const voice = [3, 2, 4, 1, 2, 3, 1, 4][(accent + bar) % 8]
    const pitch = hz(chord[voice] + (boss ? 12 : 0))
    play('triangle', pitch, pitch, tick * 4, .055, { ...timing, attack: .024 })
    play('sine', pitch, pitch, tick * 5, .033, { ...timing, delay: tick * 3, attack: .032 })
  }
  if (step === 0 || step === 8 || (boss && (step === 6 || step === 14)))
    play('sine', 133, 47, .24, .17, timing)
  if (step === 12 || (boss && step === 4))
    play('bandpass', 1400, 380, .31, .12, timing)
  if (step % 4 === 2 || (boss && step % 4 === 3))
    play('bandpass', 5300, 2900, .085, step % 2 ? .022 : .036, timing)
}

export function setMusic(mode: Music): void {
  if (!context || score?.mode === mode) return
  const now = context.currentTime
  if (score) {
    window.clearInterval(score.timer)
    score.bus.gain.setTargetAtTime(0, now, .035)
    score = undefined
  }
  if (mode === 'off') return
  const bus = context.createGain()
  bus.connect(world)
  if (mode === 'title') hall(bus)
  bus.gain.value = 0
  bus.gain.setTargetAtTime(1, now, .12)
  const boss = mode === 'boss'
  const tick = 60 / (mode === 'title' ? 64 : boss ? 126 : 96) / 4
  let next = now + .02
  let index = 0
  function schedule() {
    const time = context.currentTime
    // Drop missed notes after background throttling to avoid a burst on return.
    if (next < time) next = time + .02
    while (next < time + .18) {
      if (mode === 'title') titleStep(index++, next, tick, bus)
      else musicStep(index++, next, tick, bus, boss)
      next += tick
    }
  }
  schedule()
  score = { mode, bus, timer: window.setInterval(schedule, 50) }
}

// Bake a broadband crack, turbulent exhaust and diffuse low reflections once.
function makeBlast(random: Float32Array) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.floor(rate * 1.8), rate)
  const samples = buffer.getChannelData(0)
  let low = 0, mid = 0, drift = 0, rumble = 0
  const echo = Math.floor(rate * .117)
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    low += (random[i] - low) * (720 / rate)
    mid += (random[i] - mid) * (5400 / rate)
    drift += (low - drift) * (165 / rate)
    const crack = mid * Math.exp(-t * 44)
    const roll = (low - drift) * 9 + (mid - low) * 1.7 * Math.exp(-t * 4)
    const flame = Math.tanh(roll * (1.7 + .45 * Math.sin(t * 61) + .36 * Math.sin(t * 39)))
    const reflection = i >= echo ? samples[i - echo] * .29 : 0
    rumble += (flame - rumble) * (11500 / rate)
    samples[i] = crack * 1.3 + rumble * .81 * Math.exp(-t * 3.65) + reflection
  }
  return buffer
}

function detonate(scale: number, level: number, delay: number, pan: number) {
  const source = context.createBufferSource()
  source.buffer = blast
  source.playbackRate.value = scale
  const gain = context.createGain()
  gain.gain.value = level
  const stereo = context.createStereoPanner()
  stereo.pan.value = pan
  source.connect(gain).connect(stereo).connect(world)
  source.start(context.currentTime + delay)
}

export function sound(kind: Sound, pan = 0, heavy = false) {
  if (!context || muted) return
  const now = context.currentTime
  const elapsed = now - (lastPlayed.get(kind) ?? -Infinity)
  if (elapsed < (spacing[kind] ?? 0)) return
  lastPlayed.set(kind, now)
  const pitch = .89 + Math.random() * .22
  switch (kind) {
    case 'shoot': {
      const power = elapsed > .2 ? .94 : .58 + Math.random() * .1
      play('lowpass', 3800 * pitch, 410, .053, .49 * power)
      play('sine', 137 * pitch, 52, .12, .32 * power)
      play('bandpass', 670 * pitch, 195, .11, .65 * power)
      play('bandpass', 1870 * pitch, 1020, .029, .23 * power, { delay: .041, q: 2 })
      break
    }
    case 'spread':
      play('lowpass', 3100 * pitch, 350, .18, .53)
      play('sine', 112 * pitch, 39, .21, .29)
      play('bandpass', 1450, 550, .11, .42, { delay: .027 })
      play('bandpass', 2250, 1200, .045, .24, { delay: .12, q: 2 })
      break
    case 'salvo':
      for (const delay of [0, .056]) {
        play('sine', 140 * pitch, 44, .23, .27, { delay })
        play('lowpass', 2500, 210, .21, .47, { delay })
      }
      play('bandpass', 350, 1240, .33, .57, { attack: .08, hold: .04 })
      play('bandpass', 1020, 130, .79, .64, { attack: .09, delay: .14 })
      break
    case 'deflect':
      play('bandpass', 5200 * pitch, 2600, .045, .12, { q: 9 })
      break
    case 'hit':
      play('bandpass', 3100 * pitch, 1050, .052, .26)
      play('lowpass', 1800 * pitch, 350, .068, .18)
      break
    case 'charge':
      play('bandpass', 480, 3400, railCharge, .2, { attack: .23, q: 7 })
      play('sine', 260, 730, railCharge, .07, { attack: .18, hold: .06 })
      break
    case 'rail':
      play('triangle', 390, 85, railDuration, .25, { hold: .16 })
      play('bandpass', 4200, 620, railDuration, .5, { hold: .18 })
      break
    case 'lance':
      play('bandpass', 2400, 490, .65, .45, { hold: .36 })
      play('triangle', 175, 108, .6, .17, { hold: .37 })
      break
    case 'capture':
      play('bandpass', 2400, 280, .16, .33, { q: 2.7 })
      play('triangle', 153, 117, .23, .16, { attack: .012 })
      break
    case 'horizon':
      play('lowpass', 2400, 105, .52, .66)
      play('sine', 118, 47, 3.15, .41, { attack: .32, hold: 2.21 })
      play('bandpass', 135, 3400, 2.84, .39, { attack: 2.5, delay: .26, q: 2 })
      play('triangle', 82, 274, 1.05, .14, { attack: .9, delay: 2.05 })
      break
    case 'collapse':
      detonate(.55, .81, 0, pan)
      play('lowpass', 3600, 110, .82, .63)
      play('sine', 155, 32, 1.24, .59)
      play('bandpass', 1600, 240, .54, .38, { delay: .04 })
      break
    case 'drones':
      for (const [delay, hz] of [[0, 187], [.024, 149]]) {
        play('bandpass', 2050 * pitch, 640, .098, .29, { delay, q: 2.4 })
        play('triangle', hz, hz * .67, .13, .095, { delay, hold: .016 })
      }
      break
    case 'intercept':
      play('lowpass', 3600, 260, .21, .47)
      play('sine', 149, 49, .24, .24)
      break
    case 'swarm':
      play('sine', 113, 46, .32, .26)
      for (const delay of [0, .029, .054, .081, .11]) {
        play('lowpass', 3400 * pitch, 440, .072, .36, { delay })
        play('bandpass', 570, 2020 * pitch, .23, .26, { delay, attack: .028, q: 1.8 })
      }
      play('bandpass', 1250, 230, .46, .43, { delay: .13, attack: .051 })
      break
    case 'eclipse':
      play('lowpass', 2250, 110, .58, .62, { attack: .013 })
      play('sine', 121, 37, .71, .43)
      for (const delay of [0, .036, .091]) {
        play('bandpass', 3900 * pitch, 420, .18, .45, { delay, q: 1.5 })
      }
      for (const hz of [146, 151]) play('triangle', hz, hz * .92, .63, .105, { attack: .035, hold: .09 })
      break
    case 'laser':
      for (const hz of [174, 181]) play('triangle', hz, hz * .82, .22, .105, { hold: .052 })
      play('bandpass', 1520, 490, .21, .43, { q: 3.2, hold: .045 })
      play('lowpass', 2950, 370, .09, .3)
      break
    case 'tracker':
      play('bandpass', 2650, 1800, .054, .39, { q: 4 })
      play('bandpass', 830, 1150, .18, .33, { attack: .018, q: 5, hold: .054 })
      play('sine', 314, 297, .2, .125, { delay: .025, hold: .04 })
      break
    case 'rocket':
      play('lowpass', 1600, 360, .19, .87)
      play('bandpass', 390, 3500, .52, .69, { attack: .071, hold: .085 })
      play('bandpass', 1700, 155, .72, .6, { delay: .1, attack: .08 })
      break
    case 'pod':
      play('lowpass', 1400 * pitch, 340, .13, .36)
      play('bandpass', 520, 2600 * pitch, .28, .28, { attack: .035, hold: .04 })
      break
    case 'blaster':
      play('triangle', 980 * pitch, 240, .15, .15)
      play('bandpass', 3400 * pitch, 780, .13, .16, { q: 2.8 })
      break
    case 'plasma':
      play('sine', 210 * pitch, 64, .22, .24)
      play('lowpass', 1900 * pitch, 280, .18, .26)
      break
    case 'release':
      play('lowpass', 750, 180, .21, .5)
      break
    case 'link':
      play('triangle', 310, 940, .22, .17)
      play('sine', 490, 1380, .24, .12, { delay: .055 })
      break
    case 'ignite':
      play('bandpass', 160, 2800, .61, .57, { attack: .51 })
      play('triangle', 75, 235, .62, .18, { attack: .52 })
      break
    case 'hyper':
      detonate(1.18, .92, 0, pan)
      play('sine', 145, 44, .34, .6)
      detonate(.53, 1.4, .2, pan)
      detonate(.72, .62, .32, -.78)
      detonate(.65, .63, .41, .78)
      detonate(.36, .55, .66, 0)
      play('sine', 72, 26, 2.2, .65, { delay: .2, hold: .25 })
      break
    case 'bomb':
      detonate(.62, 1.27, 0, pan)
      detonate(.82, .71, .18, -.35)
      detonate(.48, .67, .36, .35)
      play('sine', 90, 32, 1.8, .65, { hold: .12 })
      break
    case 'explode': {
      const power = elapsed < .09 ? .47 : 1
      detonate(pitch * (heavy ? .74 : 1), power, 0, pan)
      detonate(pitch * .85, power * .46, .08 + Math.random() * .09, pan)
      if (heavy) detonate(.65, .67, .32, pan)
      break
    }
    case 'mortar':
      detonate(pitch * .9, .55, 0, pan)
      break
    case 'cut':
      play('bandpass', 4600, 380, .16, .42, { q: 5 })
      play('triangle', 920, 210, .2, .2)
      break
    case 'rewind':
      play('bandpass', 420, 5200, .6, .42, { attack: .42, q: 6 })
      play('triangle', 130, 880, .6, .2, { attack: .4 })
      break
    case 'shatter':
      play('bandpass', 6200, 900, .5, .5, { q: 3 })
      play('sine', 660, 82, .55, .34)
      break
    case 'topple':
      detonate(.58, .8, 0, pan)
      play('lowpass', 420, 60, .9, .42, { hold: .2 })
      break
    case 'hurt':
      play('lowpass', 2300, 270, .28, .59)
      play('bandpass', 690, 170, .42, .62, { delay: .035 })
      break
    case 'breakup':
      detonate(.61, .85, 0, pan)
      detonate(.82, .49, .14, -.6)
      detonate(.53, .58, .26, .6)
      play('sine', 103, 30, 1.28, .53, { hold: .08 })
      break
    case 'boss':
      play('lowpass', 240, 2600, 1.8, .68, { attack: .65, hold: .16 })
      for (const delay of [0, .55]) {
        for (const note of [110, 164]) play('triangle', note, note * .88, .66, .32, { delay, attack: .07, hold: .14 })
      }
      break
    case 'launch':
      play('lowpass', 190, 4500, 1.42, 1.1, { attack: .41, hold: .15 })
      play('triangle', 48, 186, 1.26, .34, { attack: .22, hold: .12 })
      break
    case 'select':
      play('sine', 587, 587, .15, .21, { attack: .006 })
      play('sine', 880, 880, .18, .1, { delay: .032 })
      break
    case 'credit':
      play('sine', 988, 988, .17, .18)
      play('sine', 1480, 1480, .35, .15, { delay: .07 })
      break
    case 'life':
    case 'revive':
      for (const [i, note] of [392, 494, 587, 784].entries()) {
        play('triangle', note, note, .52, .23, { delay: i * .085, attack: .012 })
      }
      break
    case 'won':
    case 'armor':
    case 'repair': {
      const notes = kind === 'won' ? victoryNotes : [440, 587, 880]
      notes.forEach((note, i) => play('sine', note, note, noteLength, .26, { delay: i * noteSpacing, attack: .011 }))
    }
  }
}
