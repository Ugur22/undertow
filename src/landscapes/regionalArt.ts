import type { CanvasKit } from '../cityscapes'

export function regionalArt({ box, line, oval, int, lights }: CanvasKit) {
  const dark = '#152c3c'
  function beacon(x: number, y: number) {
    box(x - 1, y - 1, 3, 3, '#ad5935')
    lights.push({ x, y })
  }

  function uchisar(y: number) {
    for (let i = 0; i < 54; i++) {
      const x = 413 + int(184), row = y + 14 + int(98)
      const w = 9 + int(14)
      box(x + 3, row + 4, w, 15, '#40293899')
      box(x, row, w, 14, '#9d624c')
      box(x, row, w, 8, int(3) ? '#d9ac79' : '#ba7850')
      box(x + 3, row + 9, 3, 5, '#5e3d3a')
    }
    for (const [x, base, height, radius] of [[521, 14, 105, 61], [475, 26, 142, 49], [443, 48, 77, 52], [507, 56, 90, 47]]) {
      oval(x + 12, y + base + 9, radius, 14, '#47243273')
      for (let dx = -radius; dx <= radius; dx++) {
        const f = dx / radius
        const ridge = Math.sin(dx * .38) * .12 + Math.cos(dx * .09) * .13
        const h = Math.round(height * (1 - .84 * f ** 2 + ridge * .32) + int(4))
        const top = y + base - h
        const shade = Math.min(4, Math.max(0, Math.floor(2.4 - f * 2 + ridge * 6)))
        box(x + dx, top, 1, h + Math.round(6 * (1 - f * f)), ['#643e39','#815044','#a57354','#bd9067','#d6ab7b'][shade])
        box(x + dx, top, 1, 5 + int(5), '#e9c28c')
        for (let j = 0; j < h / 5; j++) box(x + dx, top + int(h), 1, 2, '#54293444')
      }
      for (let i = 0; i < height / 7; i++) {
        const dx = int(radius) - Math.floor(radius / 2)
        const row = y + base - 10 - int(height * .63)
        box(x + dx, row, 5, 7, '#c19368')
        box(x + dx, row, 5, 5, '#482f32')
        box(x + dx + 1, row - 1, 3, 2, '#482f32')
      }
    }
  }

  function duden(y: number) {
    for (let x = 0; x < 166; x++) {
      const rim = y - 42 + Math.round(9 * Math.sin(x / 34) - (x / 20) ** 2) + int(6)
      const foot = rim + 81 + int(10)
      box(x, foot, 1, 11, '#78b5a7')
      box(x, rim, 1, foot - rim, ['#856052','#684f47','#967457','#624c48'][int(4)])
      box(x, rim, 1, 9 + int(12), '#c3a576')
      box(x, rim - 98, 1, 99, '#345847')
      for (let i = 0; i < 9; i++) box(x, rim + int(82), 1, int(8), '#412f3944')
    }
    for (let i = 0; i < 230; i++) {
      const x = int(170)
      oval(x, y - 64 - int(100) - Math.floor((x / 20) ** 2), 4 + int(9), 6 + int(4), ['#254436','#41674b','#617b4e'][int(3)])
    }
    for (let j = -169; j < -34; j++) {
      const x = 79 + Math.round(16 * Math.sin(j * .044) - Math.max(0, -j - 95) ** 2 / 42)
      box(x - 27, y + j, 54, 1, '#498b82')
      box(x - 20, y + j, 38, 1, '#5cad9e')
      for (let i = 0; i < 6; i++) box(x - 25 + int(43), y + j, 2 + int(5), 1, '#b8e4d633')
    }
    for (let i = 0; i < 62; i++) {
      const x = 35 + i, top = y - 38 - int(7)
      const w = 72 + int(19)
      box(x, top, 1, w, ['#81beb7','#9ad6c9','#c5e0cb','#6ba5ae'][int(4)])
      box(x, top, 1, int(23), '#d9e8d2')
      if (i % 6 === 0) box(x, top + 23, 1, int(40), '#528c9c')
      oval(x + int(26) - 13, y + 39 + int(19), 10, 7, '#abdace99')
    }
    for (let i = 0; i < 120; i++) box(22 + int(97), y + 44 + int(40), 2 + int(7), 1, '#d7f0e2aa')
  }

  function palm(y: number) {
    const cx = 300
    const shore: [number, number, number][] = []
    for (let i = -155; i <= 155; i++) {
      if (Math.abs(Math.abs(i) - 83) < 4) continue
      const a = i * Math.PI / 180
      shore.push([cx + Math.round(142 * Math.sin(a)), y - Math.round(142 * Math.cos(a)), 8])
    }
    for (let i = 0; i < 8; i++) {
      const length = Math.round(111 * Math.sin(.56 + i * .30))
      for (const side of [-1, 1]) {
        for (let u = length; u >= 0; u--) {
          const row = y - 90 + 22 * i - Math.round(24 * Math.sin(u / length * 2.25))
          const x = cx + side * u
          shore.push([x, row, 5])
        }
      }
    }
    for (let j = -120; j < 189; j++) shore.push([cx, y + j, 11])
    for (const [extra, color] of [[3, '#194d68'], [1, '#9b7856'], [0, '#263546']] as const) {
      for (const [x, row, r] of shore) oval(x, row, r + extra, r + extra, color)
    }
    for (const [i, [x, row, r]] of shore.entries()) {
      if (i % 5 || r === 11) continue
      box(x, row - 3, 2, 2, int(4) ? '#e5b16b' : '#7fbcd5')
      box(x, row + 2, 2, 2, '#ab7b50')
    }
    for (const side of [-1, 1]) {
      line(cx + side * 4, y - 124, cx + side * 4, y + 190, '#d9a262')
      for (let j = -119; j < 186; j += 7) box(cx + side * 8, y + j, 2, 3, '#ffcb79')
    }
    for (const side of [-1, 1]) {
      for (let dx = 0; dx <= 52; dx++) {
        const x = cx + side * dx
        const arch = dx < 12 ? Math.round(24 - dx ** 2 / 6) : 0
        const top = y - 160 - Math.round(17 * Math.cos(dx / 36))
        box(x, top, 1, y - 131 - top - arch, dx % 4 ? '#b76551' : '#f1a569')
        box(x, top, 1, 3, '#ffce80')
      }
      for (const dx of [13, 37, 51]) {
        const x = cx + side * dx, top = y - 195 + Math.floor(dx / 2)
        box(x - 5, top, 11, y - 132 - top, '#de8b60')
        for (let j = top + 5; j < y - 134; j += 5) box(x - 3, j, 7, 2, '#783f43')
        oval(x, top, 6, 6, '#eab779')
        beacon(x, top - 5)
      }
    }
  }

  function balloon(x: number, y: number) {
    oval(x + 19, y + 49, 21, 19, '#2b183b55')
    box(x - 4, y + 27, 9, 8, '#603c37')
    line(x - 10, y + 12, x - 4, y + 27, dark)
    line(x + 10, y + 12, x + 4, y + 27, dark)
    const cloth = int(2) ? '#ad5140' : '#376579'
    for (let j = -21; j <= 22; j++) {
      const r = Math.round(22 * Math.sqrt(1 - (j / 23) ** 2))
      box(x - r, y + j, r * 2, 1, cloth)
      for (const f of [-.85, -.2, .5]) box(x + Math.round(f * r), y + j, Math.ceil(r * .33), 1, '#e0b277')
      box(x + Math.round(r * .42), y + j, Math.ceil(r * .58), 1, '#39213955')
      if (j > 9) box(x - r, y + j, 2 * r, 1, '#39213944')
    }
    oval(x - 6, y - 14, 6, 3, '#fff0bd66')
  }

  // Eroded tuff flares into a skirt at the valley floor. Render horizontal
  // slices so the neck can lean and the overhanging cap has its own profile.
  function chimney(x: number, y: number, capped = int(4) !== 0, twin = false) {
    const height = 37 + int(45), foot = 14 + int(18)
    const neck = capped ? 5 + int(5) : 2, lean = int(14) - 7
    const phase = int(60) / 10
    const tones = ['#896f62','#a38771','#b99b7d','#ccb08e','#d9bf9f','#e2ccae']
    // Talus and the cast shadow tie each shaft to the valley floor.
    for (let i = 0; i < foot * 3; i++) {
      const dx = int(foot * 3) - foot * 1.5
      box(Math.round(x + dx), y + int(14) - 4, 2 + int(5), 1 + int(2), '#c7ab8954')
    }
    for (let j = 0; j < height * .31; j++) {
      const span = Math.round(foot - j / height * (foot - neck) * 2.6)
      box(x - span + j, y + Math.round(j * .5), 2 * span, 2, '#644d4933')
    }
    for (let row = 0; row <= height; row++) {
      const u = row / height
      const radius = neck + (foot - neck) * u ** (capped ? 2.2 : 1.28) + 1.4 * Math.sin(u * 8 + phase)
      const axis = x + lean * (1 - u) + 1.8 * Math.sin(phase + 4 * u)
      for (let dx = -Math.ceil(radius); dx <= radius; dx++) {
        const v = dx / radius
        const flute = Math.sin(9 * v + phase + .7 * u) + .5 * Math.sin(21 * v + phase)
        const depth = Math.round(u * u * (1 - v * v) * (6 + 2 * flute))
        const seam = Math.cos(row * .32 + .9 * v + phase) > .94 ? .52 : 0
        const grain = int(8) / 16
        const tone = 3.25 - v * 2.3 + flute * (.54 + .4 * u) - .85 * u + grain - seam
        box(Math.round(axis + dx), y - height + row + depth, 1, 2, tones[Math.min(5, Math.max(0, Math.floor(tone)))])
      }
    }
    if (capped) {
      const cx = Math.round(x + lean + 1.8 * Math.sin(phase)), cy = y - height + 1
      const span = neck + 5 + int(7), crown = 7 + int(8)
      for (let i = -span; i <= span; i++) {
        const v = i / span
        const base = cy + Math.round(2 * v + 1.5 * Math.cos(v * 4 + phase))
        const h = Math.max(2, Math.round(crown * (1 - Math.abs(v + .16) ** 1.5) + 2 * Math.cos(v * 5 + phase)))
        box(cx + i, base - h, 1, h, v < -.18 ? '#a68168' : v < .35 ? '#90705c' : '#73594e')
        box(cx + i, base - h, 1, 2, '#ba9b7e')
        box(cx + i, base, 1, 2, '#755c50')
      }
    }
    if (twin) chimney(x + Math.round(foot * .78), y + 3, true)
  }

  // Broad, joined tuff slopes with a broken crest and branching gullies.
  function tuffSlope(x: number, y: number, radius: number, height: number, rose = false) {
    const colors = rose ? ['#977267','#ae8576','#c09683','#cfa38e','#deb49c','#e8c4ac']
      : ['#927969','#aa8f7b','#bca18a','#cdb49a','#dac2a6','#e6d2b8']
    const phase = int(50) / 7
    for (let dx = -radius; dx <= radius; dx++) {
      const u = dx / radius
      const mound = Math.max(0, 1 - u * u)
      const crest = Math.round(height * mound * (.74 + .16 * Math.sin(u * 7 + phase) + .09 * Math.sin(u * 14 - phase)))
      for (let row = -crest; row <= mound * 13; row += 2) {
        const along = row / height
        const gully = u * 19 + 3 * Math.sin(u * 3 + phase) + along * (2 * u + Math.cos(u * 6))
        const fold = Math.sin(gully) + .35 * Math.sin(gully * 2.1 + along)
        const layers = .28 * Math.cos(row / 8 + 2 * u)
        const tone = 2.6 - u + fold * 1.35 + layers + int(5) / 15
        box(x + dx, y + row, 1, 2, colors[Math.max(0, Math.min(5, Math.floor(tone)))])
      }
    }
  }

  return { uchisar, duden, palm, balloon, chimney, tuffSlope }
}
