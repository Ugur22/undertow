export interface CanvasKit {
  ctx: CanvasRenderingContext2D
  height: number
  int(limit: number): number
  site(y: number, name: string): number
  box(x: number, y: number, w: number, h: number, color: string): void
  oval(x: number, y: number, rx: number, ry: number, color: string): void
  line(x: number, y: number, u: number, v: number, color: string, size?: number): void
  lights: { x: number; y: number }[]
}

export function cityArt({ ctx, height, int, site, box, oval, line, lights }: CanvasKit) {
  const ink = '#152437', shade = '#06132780', stone = '#d4b68a', ivory = '#f6dfb4'
  const dusk = '#72534b', clay = '#b67c56', slate = '#394c61', brass = '#efb767'
  const round = Math.round
  const tau = Math.PI * 2

  function at(x: number, y: number, draw: () => void) {
    ctx.save()
    ctx.translate(x, y)
    draw()
    ctx.restore()
  }

  function poly(color: string, ...points: number[]) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.closePath()
    ctx.fill()
  }

  function tree(x: number, y: number, r = 7, blossom = false) {
    oval(x + 4, y + 6, r, r, shade)
    oval(x, y, r, r, '#243e38')
    for (let i = 0; i < 6; i++) {
      const dx = int(r + 2) - round(r * .7), dy = int(r + 2) - round(r * .8)
      const leaves = blossom ? ['#a1666b', '#d9948a', '#f4c7a8'] : ['#365c45', '#527447', '#859351']
      oval(x + dx, y + dy, round(r * .55), round(r * .5), leaves[Math.floor(i / 2)])
    }
  }

  function block(x: number, y: number, w: number, h: number, color = stone) {
    box(x, y, w, h, color)
    box(x + w - 5, y, 5, h, shade)
    box(x, y, 2, h, '#ffefc04d')
    for (let j = 0; j < w * h / 46; j++) {
      box(x + int(w - 4), y + int(h), 2 + int(3), 1, int(2) ? '#35213130' : '#ffe9b738')
    }
    box(x - 1, y - 2, w + 2, 4, dusk)
    box(x - 1, y - 2, w + 2, 2, ivory)
  }

  function arch(x: number, base: number, r: number, h: number, color = ink) {
    oval(x, base - h + r, r, r, color)
    box(x - r, base - h + r, 2 * r + 1, h - r, color)
  }

  function arcade(left: number, right: number, y: number, gap = 10, r = 2, h = 8) {
    for (let x = left; x <= right; x += gap) {
      arch(x, y + 1, r + 1, h + 2, '#fff0c271')
      arch(x, y, r, h)
      box(x - r, y - h + r, 1, h - r, '#6d7f87')
    }
  }

  function house(x: number, y: number, w: number, h: number, flat = false) {
    const wall = flat ? ['#997b68','#c1a17f','#b3967a','#a48c79'] : ['#e1c49a','#ad765c','#c89e70','#d9c8ac']
    box(x + 5, y - h + 8, w + 3, h + 4, shade)
    box(x, y - h, w, h, wall[int(4)])
    box(x + w - 5, y - h, 5, h, '#442c3c66')
    for (let j = y - 6; j > y - h; j -= 7) {
      for (let i = x + 3; i < x + w - 4; i += 6) box(i, j, 3, 4, int(5) ? '#35323b' : '#746062')
    }
    const roof = y - h
    if (flat) {
      box(x, roof - 9, w, 10, '#d3b38b')
      box(x + 2, roof - 8, w - 4, 7, '#ac8a6e')
      box(x + 4, roof - 8, 6, 5, '#684e4b')
      box(x + 4, roof - 10, 6, 3, '#d8bc99')
      if (!int(3)) oval(x + w - 6, roof - 6, 3, 3, '#4d4a4b')
    } else {
      box(x - 1, roof - 8, w + 2, 12, '#5e3937')
      box(x - 1, roof - 9, w + 2, 10, ['#a14e38','#bd633e','#954739'][int(3)])
      poly('#de8352', x - 1, roof - 9, x + w, roof - 9, x + w - 6, roof - 5, x + 5, roof - 5)
      line(x + 5, roof - 5, x + w - 5, roof - 5, '#ffab6c')
      line(x, roof, x + 5, roof - 5, '#da8155')
      box(x + w - 8, roof - 11, 3, 6, dusk)
    }
  }

  function shore(right: boolean, width: (y: number) => number, cliffs = false) {
    for (let y = 0; y < height; y++) {
      const w = width(y)
      const edge = right ? 600 - w : w
      const dir = right ? -1 : 1
      box(edge, y, dir * (12 + int(7)), 1, '#53adc184')
      box(edge, y, dir * (4 + int(4)), 1, '#bce2ccaa')
      box(edge, y, -dir * w, 1, cliffs ? '#49593e' : '#584943')
      box(edge, y, -dir * 12, 1, cliffs ? '#775144' : '#293c47')
      box(edge, y, -dir * 2, 1, '#bea47b')
      if (cliffs) box(edge - dir * (6 + int(6)), y, -dir * (10 + int(14)), 1, ['#88634c','#b28e64','#c4a672'][int(3)])
    }
    for (let y = 26; y < height - 12; y += 22 + int(11)) {
      for (let d = 13; d < width(y) - 25; d += 24 + int(11)) {
        const x = (right ? 600 - d : d) + int(9) - 4
        if (!int(cliffs ? 2 : 5)) tree(x, y, 8 + int(6))
        else house(x - 12, y, 20 + int(12), 10 + 7 * int(3))
      }
    }
  }

  function dome(x: number, y: number, r: number, blue = false) {
    const palette = blue ? ['#143365','#1a5991','#2c84be','#4bb4d7','#9cdbec']
      : ['#26364a','#455a70','#658298','#86a1ac','#b7c8bf']
    const h = round(r * .8)
    box(x - r, y, r * 2, 10, '#b79b7d')
    for (let i = -r + 3; i < r - 2; i += 5) box(x + i, y + 2, 2, 5, ink)
    for (let j = 0; j <= h; j++) {
      const w = round(r * Math.sqrt(1 - (j / h) ** 2))
      box(x - w, y - j, 2 * w + 1, 1, palette[0])
      for (let i = 1; i < 5; i++) {
        const length = round((2.1 - i * .38) * w)
        box(x - w + round(w * .065 * i), y - j, length, 1, palette[i])
      }
      for (let i = -5; i <= 5; i++) box(x + round(Math.sin(i * .28) * w), y - j, 1, 1, '#1835525c')
    }
    box(x - r - 1, y, 2 * r + 3, 2, slate)
    box(x, y - h - 8, 1, 9, brass)
    oval(x, y - h - 3, 2, 2, brass)
  }

  function minaret(x: number, y: number, h: number, balconies: number, brick = false) {
    const top = y - h
    const w = brick ? 10 : 4
    box(x - w - 1, top, w * 2 + 3, h, dusk)
    for (let i = -w; i < w; i++) {
      const tone = brick ? ['#94482e','#cd673b','#ed8a4b','#9c4a2d'][(i + w) % 4] : i < -1 ? ivory : i > 1 ? '#937566' : stone
      box(x + i, top, 1, h, tone)
    }
    for (let j = 0; j < balconies; j++) {
      const dy = top + 16 + j * 23
      box(x - w - 3, dy, 2 * w + 7, 5, dusk)
      box(x - w - 3, dy, 2 * w + 7, 2, ivory)
      box(x - 1, dy - 7, 2, 7, ink)
    }
    poly(ink, x - w - 1, top, x, top - 26, x + w + 2, top)
    poly('#7495a2', x - w - 1, top, x, top - 26, x + 1, top)
    box(x, top - 31, 1, 7, brass)
  }

  function peninsula(x: number, y: number, w: number, h: number, grass = '#526041') {
    oval(x + 5, y + 13, w + 4, h, shade)
    oval(x, y + 5, w + 4, h, '#78aa9e')
    oval(x, y, w + 2, h, '#917158')
    oval(x, y - 3, w, h, grass)
    for (let i = 0; i < w * h / 12; i++) {
      const dx = int(2 * w) - w, dy = int(2 * h) - h
      if ((dx / w) ** 2 + (dy / h) ** 2 < .94) {
        box(x + dx, y + dy, 2 + int(6), 1 + int(2), int(2) ? '#d2b66322' : '#0e342535')
      }
    }
    for (let i = 0; i < 95; i++) {
      const angle = int(360) * tau / 360
      tree(x + round((w - 12 - int(26)) * Math.cos(angle)), y + round((h - 10 - int(24)) * Math.sin(angle)), 6 + int(6))
    }
  }

  function mosque(sophia: boolean) {
    const wall = sophia ? '#cf8363' : '#cfb99a'
    if (sophia) {
      // Stone forecourt, flanking tombs and rows of cypress trees.
      box(-95, 0, 190, 74, '#bb9a77')
      for (let i = 8; i < 74; i += 9) box(-95, i, 190, 1, '#805a4755')
      for (const side of [-1, 1]) {
        for (const dx of [44, 74]) {
          block(side * dx - 12, 29, 24, 21, ivory)
          dome(side * dx, 26, 13)
          arch(side * dx, 51, 3, 10)
        }
        for (let i = 0; i < 4; i++) {
          const x = side * (27 + 20 * i)
          oval(x + 4, 68, 7, 4, shade)
          oval(x, 56, 5, 16, '#244138')
          oval(x - 1, 53, 3, 12, '#527449')
        }
      }
    } else {
      box(-116, 42, 190, 8, '#b39b74')
      box(-6, 4, 12, 72, '#b39b74')
      for (const x of [-65, -35, 35, 65]) {
        for (const y of [26, 61]) {
          oval(x, y, 13, 6, '#2e463e')
          for (let i = 0; i < 13; i++) box(x - 9 + int(19), y - 4 + int(7), 2, 2, i % 2 ? '#f19455' : '#bc433c')
        }
      }
      oval(0, 46, 22, 12, ivory)
      oval(0, 46, 20, 10, '#388997')
      oval(0, 45, 10, 5, '#68c6c7')
      oval(0, 43, 4, 3, ivory)
    }
    box(-73, 0, 154, 12, shade)
    for (let i = 0; i < 4; i++) {
      box(-77 - i, 4 + i * 2, 154 + 2 * i, 2, dusk)
      box(-77 - i, 4 + i * 2, 154 + 2 * i, 1, stone)
    }
    for (const side of [-1, 1]) {
      minaret(side * 62, -33, 99, sophia ? 1 : 3)
      if (!sophia) minaret(side * 100, 1, 84, 2)
    }
    block(-73, -45, 146, 49, wall)
    arcade(-65, 65, 0, 10, 3, 14)
    block(-49, -74, 98, 48, wall)
    dome(0, -89, sophia ? 46 : 35)
    if (sophia) {
      arch(0, -28, 38, 51, '#a95844')
      arch(0, -29, 33, 46, '#e1a47d')
      for (let i = -25; i <= 25; i += 5) box(i, -40, 2, -round(26 - i * i / 32), dusk)
      for (const y of [-48,-55,-62]) box(-29, y, 59, 2, '#e1a47d')
      for (const side of [-1, 1]) {
        dome(side * 52, -49, 21)
        for (const x of [36, 58]) block(side * x - 7, -59, 14, 62, '#c77558')
      }
    } else {
      for (const side of [-1, 1]) dome(side * 38, -62, 24)
      dome(0, -52, 33)
      for (let i = -2; i <= 2; i++) dome(i * 27, -31, 14)
    }
    for (const side of [-1, 1]) minaret(side * 80, 5, 120, sophia ? 1 : 3)
    block(-16, -24, 32, 32, wall)
    arch(0, 8, 9, 24, dusk)
    arch(0, 8, 6, 20)
    if (!sophia) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) dome(side * (21 + i * 12), -18, 6)
      }
    }
  }

  function ferry(x: number, y: number) {
    at(x, y, () => {
      for (let i = 0; i < 75; i++) box(int(97) - 48, 5 + int(10), 1 + int(11), 1, '#d9f9e580')
      poly(ink, -47, -5, 49, -5, 37, 7, -38, 7)
      box(-37, 5, 74, 2, '#b45035')
      for (let deck = 0; deck < 2; deck++) {
        const w = 39 - deck * 6
        box(-w, -13 - deck * 9, 2 * w, 9, '#e4d9bd')
        for (let j = -w + 3; j < w - 3; j += 5) box(j, -11 - deck * 9, 3, 4, slate)
      }
      box(-8, -34, 13, 12, '#dd9541')
      box(-8, -35, 13, 4, ink)
      box(19, -36, 1, 15, stone)
      box(20, -35, 8, 5, '#bb3836')
    })
  }

  function galataTower(x: number, y: number) {
    at(x, y, () => {
      for (let y = -66; y <= 20; y += 24) {
        for (let x = -115; x < -46; x += 25) house(x, y + int(7), 22, 12 + int(19))
      }
      oval(4, 9, 35, 11, shade)
      oval(0, 5, 28, 6, dusk)
      block(-28, -99, 56, 106, '#b39170')
      for (let x = -27; x < 28; x++) {
        const depth = round(5 * Math.sqrt(1 - x * x / 784))
        box(x, -93, 1, 98 + depth, x < -20 ? '#38253248' : x < -6 ? '#ffebb33b' : '#19132d26')
        if (x > 13) box(x, -93, 1, 98 + depth, '#3523354a')
        for (let y = -86; y < 0; y += 7) box(x, y + depth, 1, 1, '#4d2e341f')
      }
      for (let i = 0; i < 5; i++) arcade(-20, 20, -6 - 16 * i, 10, 2, 9)
      arch(0, 9, 5, 13)
      oval(0, -91, 35, 8, dusk)
      oval(0, -95, 36, 7, stone)
      for (let x = -35; x <= 35; x += 5) {
        const y = -96 + round(6 * Math.sqrt(1 - x * x / 1225))
        box(x, y - 7, 1, 8, ink)
        box(x - 2, y - 7, 5, 1, ink)
      }
      block(-30, -114, 60, 13, '#ebcc9d')
      arcade(-25, 25, -100, 8, 2, 10)
      poly(ink, -36, -115, 0, -175, 36, -115)
      poly('#506f81', -34, -115, 0, -175, 14, -115)
      poly('#89a8ad', -30, -115, 0, -175, -11, -115)
      box(-1, -185, 2, 14, brass)
      oval(0, -180, 2, 2, brass)
    })
  }

  function rumeliFortress(fort: number) {
    peninsula(45, fort, 167, 130)
    at(0, fort, () => {
      for (const [x, y, u, v] of [[42,-60,163,3],[163,3,69,76],[69,76,42,-60]]) {
        line(x, y, u, v, dusk, 16)
        line(x, y - 10, u, v - 10, stone, 12)
        for (let i = 0; i < 17; i++) box(round(x + (u - x) * i / 17), round(y + (v - y) * i / 17) - 15, 5, 6, ivory)
      }
      for (const [x,y] of [[42,-60],[163,3],[69,76]]) {
        block(x - 22, y - 48, 44, 58, '#ba9971')
        arcade(x - 14, x + 14, y - 16, 10, 1, 9)
        oval(x, y - 48, 23, 12, stone)
        oval(x, y - 48, 18, 8, dusk)
        for (let a = 0; a < tau; a += .4) box(x - 2 + round(21 * Math.sin(a)), y - 55 + round(10 * Math.cos(a)), 5, 7, ivory)
      }
    })
  }
  function column(x: number, y: number, h: number, w: number) {
    box(x - w, y - h, 2 * w, h, '#a27952')
    box(x - w, y - h, w, h, '#e8c996')
    box(x - w, y - h, 2, h, ivory)
    for (let dy = 0; dy <= h; dy += 15) box(x - w, y - dy, w * 2, 1, '#4d302744')
    for (const dy of [y - 4, y - h]) {
      box(x - w - 3, dy, 2 * w + 6, 6, dusk)
      box(x - w - 3, dy, 2 * w + 5, 4, stone)
      box(x - w - 3, dy, 2 * w + 5, 1, ivory)
    }
  }

  function theatre() {
    oval(4, 17, 120, 97, shade)
    for (let r = 116; r >= 26; r -= 4) {
      const aisle = r === 104 || r === 72 || r === 44
      oval(0, 0, r, round(r * .83), aisle ? dusk : '#95674d')
      oval(0, 2, r - 1, round(r * .83), aisle ? '#805941' : '#ddba86')
    }
    for (let i = 0; i <= 12; i++) {
      const a = i * Math.PI / 12
      const x = Math.cos(a), y = -Math.sin(a) * .83
      line(24 * x, 24 * y, 108 * x, 108 * y, '#744c39', 3)
      line(24 * x, 24 * y, 108 * x, 108 * y, '#edcc96')
      if (i % 2) arch(round(x * 91), round(y * 91), 4, 10)
    }
    box(-119, 0, 238, 100, '#ae875f')
    oval(0, 0, 25, 16, '#cfa973')
    block(-114, 13, 228, 24, '#b5865e')
    arcade(-104, 104, 37, 17, 4, 14)
    for (const x of [-108, -68, -28, 28, 68, 108]) column(x, 38, 35, 3)
    for (let j = 0; j < 5; j++) box(-115, 39 + j * 3, 230, 2, stone)
    for (let i = -112; i <= 112; i += 14) column(i, 94, 24, 2)
  }

  function amman() {
    const road = (y: number) => round(305 + 46 * Math.sin(y * tau / 768) + 32 * Math.cos(y * tau / 512))
    for (let y = 0; y < height; y++) {
      const x = road(y)
      box(x - 19, y, 38, 1, '#b99571')
      box(x - 16, y, 32, 1, '#4c4650')
      box(x - 1, y, 3, 1, '#927659')
      if (y % 14 < 6) for (const dx of [-9, 8]) box(x + dx, y, 1, 1, '#ac9b82')
      if (y % 27 === 0) box(x + (int(2) ? 5 : -12), y, 4, 7, int(2) ? '#c29864' : '#b8af98')
    }
    for (let row = 28; row < height; row += 26) {
      for (let x = 0; x < 608; x += 22 + int(13)) {
        const y = row + round(17 * Math.sin(.027 * x + row * .006)) + int(8)
        if (Math.abs(road(y) - x) < 40) continue
        if (y > 430 && y < 1300 && (x < 270 || y < 975)) {
          if (int(5) === 0) tree(x, y)
          continue
        }
        if (!int(9)) tree(x, y, 9)
        else house(x - 12, y, 18 + int(17), 12 + int(4) * 7, true)
      }
    }
    const bowl = site(137, 'Roman Theatre · 2nd century CE')
    at(156, bowl, () => {
      oval(0, 0, 134, 111, '#82634c')
      theatre()
    })
    const hill = site(2760, 'Citadel · Temple of Hercules')
    at(456, hill, () => {
      ridge(8, 113, 170, 120)
      oval(0, 24, 138, 82, '#bb9364')
      for (let i = 0; i < 93; i++) {
        const x = int(209) - 109, y = int(112) - 28
        box(x, y, 6 + int(13), 5, dusk)
        box(x, y - 3, 7 + int(10), 4, stone)
      }
      for (let i = 0; i < 5; i++) block(-84 + i * 4, 65 - 6 * i, 168 - i * 8, 6, clay)
      for (const x of [-53,-10,33,76]) column(x, 39, x < 10 ? 133 : x === 33 ? 65 : 23, 10)
      block(-71, -106, 79, 16, '#c4a172')
      box(-73, -103, 84, 3, ivory)
      for (let i = 0; i < 4; i++) block(-85 + 49 * i, 75, 24, 13, '#ae845d')
    })
    const palace = site(2420, 'Amman · Umayyad Palace')
    at(137, palace, () => {
      box(-116, -98, 232, 210, '#907355')
      for (let i = 0; i < 6; i++) {
        block(-109, 91 - i * 30, 222, 8, '#b29975')
        for (let j = -109; j < 108; j += 44) block(j, 67 - i * 30, 7, 24, '#b29975')
      }
      block(-85, -47, 170, 81, '#bc956b')
      dome(0, -70, 53)
      block(-52, -64, 104, 101, '#cbac80')
      block(-27, -72, 54, 114, '#dbba88')
      arch(0, 42, 20, 84, dusk)
      arch(0, 42, 16, 79)
      for (const x of [-67, 67]) arch(x, 34, 9, 41)
      for (let i = 0; i < 6; i++) box(-37 - i, 42 + i * 4, 74 + 2 * i, 3, stone)
    })
    const blue = site(1940, 'King Abdullah I Mosque')
    at(451, blue, () => {
      box(-109, 16, 218, 68, '#a08c75')
      for (let i = 0; i < 6; i++) box(-108, 61 + i * 4, 216, 2, stone)
      for (const x of [-110,-86,86,110]) tree(x, 70, 10)
      for (const x of [-94, 94]) minaret(x, 28, 126, 2)
      block(-86, -26, 172, 82, '#c2ab8c')
      dome(0, -34, 76, true)
      for (let i = 0; i < 3; i++) box(-86, -20 + 6 * i, 172, 3, '#316994')
      arcade(-73, 73, 55, 18, 6, 39)
      block(-19, -10, 38, 71)
      arch(0, 61, 13, 54, '#214372')
    })
    const forum = site(865, 'Jerash · Oval Plaza')
    at(145, forum, () => {
      box(-44, 0, 88, 392, '#ac8a63')
      for (let j = 0; j < 392; j += 9) {
        box(-40, j, 80, 1, '#87664c')
        for (let i = -33 + int(11); i < 39; i += 18) box(i, j, 1, 9, '#89694d')
      }
      for (const x of [-24, 24]) box(x, 0, 2, 392, '#74513980')
      for (let j = 0; j < 392; j += 34) {
        for (const x of [-58,58]) column(x, j, int(7) ? 51 : 16, 4)
      }
      for (let i = 13; i > 0; i--) {
        oval(0, 0, 9 * i, 6 * i, '#916647')
        oval(0, 0, 9 * i - 1, 6 * i - 1, '#cfab78')
      }
      for (let i = -38; i <= 38; i++) {
        if (Math.abs(i) > 31) continue
        const a = i * tau / 76
        const x = round(115 * Math.sin(a)), y = -round(77 * Math.cos(a))
        column(x, y, 38, 3)
        if (i < 31) line(x - 2, y - 41, round(115 * Math.sin(a + tau / 76)) - 2, -round(77 * Math.cos(a + tau / 76)) - 41, '#e5c595', 5)
      }
      column(0, 5, 35, 4)
    })
    site(1200, 'Jerash · Cardo Maximus')
  }

  function antalya() {
    shore(true, y => round(93 + 45 * Math.cos(tau * y / 768) + 32 * Math.sin(tau * y / 512)), true)
    const gate = site(155, 'Kaleiçi · Hadrian’s Gate · 130 CE')
    peninsula(561, gate - 8, 251, 129)
    at(465, gate, () => {
      for (let j = 0; j < 11; j++) box(-73 + j * 2, 35 + j * 4, 146 - j * 4, 3, '#c2a883')
      for (const x of [-103, 103]) {
        block(x - 25, -75, 50, 121, '#b48d61')
        for (let j = -69; j < 37; j += 12) box(x - 25, j, 50, 1, '#836245')
        arcade(x - 14, x + 14, -34, 13, 1, 13)
      }
      block(-81, -52, 162, 88, '#dfc59c')
      for (const x of [-50, 0, 50]) {
        arch(x, 36, 22, 72, '#ad815a')
        arch(x, 36, 18, 68)
        arch(x + 2, 36, 14, 58, '#314338')
        for (let i = 0; i <= 12; i++) {
          const a = i * Math.PI / 12
          line(x + 19 * Math.cos(a), -14 - 19 * Math.sin(a), x + 24 * Math.cos(a), -14 - 24 * Math.sin(a), ivory, 2)
        }
      }
      for (const x of [-75, -25, 25, 75]) column(x, 39, 82, 5)
      for (let i = 0; i < 3; i++) box(-81, -49 - 5 * i, 162, 3, ivory)
      for (let i = -77; i < 79; i += 5) box(i, -56, 2, 3, dusk)
    })
    const fluted = site(2760, 'Kaleiçi · Yivli Minare')
    peninsula(560, fluted + 47, 150, 88)
    at(476, fluted + 58, () => {
      block(-19, -36, 119, 41, '#b39370')
      arcade(-10, 92, 0, 15, 3, 14)
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 3; i++) dome(38 * i + 3 + j * 6, -62 + j * 20, 19)
      }
      minaret(-42, -18, 132, 1, true)
      block(-62, -53, 40, 61, clay)
      box(-62, -50, 40, 5, '#308c92')
      arch(-42, 8, 6, 25)
    })
    at(600, site(2240, 'Kaleiçi · Old Harbour'), () => {
      for (const dy of [-114, 110]) {
        const end = dy < 0 ? -241 : -211
        line(-72, dy, end, dy, dusk, 13)
        line(-72, dy, end, dy, stone, 9)
        line(end, dy, end - 37, dy * .49, dusk, 13)
        line(end, dy, end - 37, dy * .49, stone, 9)
        for (let x = -207; x < -147; x += 20) {
          oval(x + 3, round(dy * .7), 8, 22, shade)
          oval(x, round(dy * .7), 7, 22, ivory)
          oval(x, round(dy * .7), 5, 16, int(2) ? '#a95932' : slate)
          box(x, round(dy * .7) - 16, 1, 35, ivory)
        }
      }
      block(-227, -152, 15, 42, ivory)
      box(-228, -154, 17, 7, '#c24231')
      box(-226, -133, 12, 6, '#bb4934')
    })
    const tower = site(1965, 'Hıdırlık Tower')
    peninsula(550, tower + 15, 130, 62)
    at(492, tower + 15, () => {
      block(-54, -18, 108, 48, '#ab8055')
      arch(0, 30, 7, 22)
      block(-38, -75, 76, 57, '#b68d5f')
      for (let y = -71; y < -22; y += 7) box(-38, y, 76, 1, '#926644')
      oval(0, -75, 38, 12, '#d6ad78')
      oval(0, -75, 30, 8, dusk)
      arcade(-25, 25, -33, 17, 1, 13)
    })
    const ruins = site(810, 'Aspendos · Roman Theatre')
    peninsula(579, ruins, 260, 182)
    at(463, ruins, () => {
      theatre()
      block(-120, -5, 240, 69, '#b0815a')
      for (const y of [26, 57]) arcade(-110, 110, y, 20, 5, 22)
      for (let i = -120; i <= 120; i += 40) block(i - 4, -10, 9, 81, '#cba675')
    })
  }

  function highRise(x: number, y: number, w: number, h: number, accent: string) {
    const top = y - h
    const front = w - round(w / 3)
    box(x + 5, top + 8, w + 3, h + 4, '#03091d92')
    box(x, top, w, h, '#101632')
    box(x, top, front, h, ['#253357','#264461','#193558','#3b3051'][int(4)])
    box(x, top, 2, h, '#5e7f9a')
    box(x + front, top, 1, h, accent)
    for (let j = top + 4; j < y; j += 5) {
      box(x + 1, j + 2, w - 1, 2, '#0f1734')
      for (let i = x + 3; i < x + w - 3; i += 5) {
        if (int(5) < 2) box(i, j, 3, 1, int(3) ? accent : '#f9bc73')
      }
    }
    box(x, top - 7, w, 9, '#4b6381')
    box(x, top, w, 2, accent)
    box(x + 4, top - 13, w - 9, 12, '#182443')
    box(x + 4, top - 13, w - 9, 4, '#708697')
    if (!int(3)) {
      box(x + 8, top - 36, 1, 26, '#bca884')
      lights.push({ x: x + 8, y: top - 36 })
    }
  }

  function khalifa() {
    oval(0, 0, 82, 25, '#040e26')
    for (let j = 0; j < 5; j++) {
      oval(0, -j * 4, 79 - j * 7, 18 - 2 * j, '#c1975a')
      oval(0, -j * 4, 78 - j * 7, 16 - 2 * j, '#1b2846')
    }
    for (let i = -4; i <= 4; i++) {
      const x = i * 12 - 7, h = 235 - Math.abs(i) * 44 + (i > 0 ? 21 : 0)
      const w = i === 0 ? 15 : 14
      box(x, -h, w, h - 10, '#355982')
      for (let j = 0; j < w; j++) {
        const col = ['#d3dadd','#609ac4','#254373','#0d2046','#557996'][Math.floor(j * 5 / w)]
        box(x + j, -h, 1, h - 10, col)
      }
      for (let dy = -h; dy < -10; dy += 4) {
        box(x, dy, w, 1, dy % 5 === 0 ? '#ffc968' : '#9bddff99')
        box(x + int(w - 3), dy + 1, 2, 1, '#f4e3b2')
      }
      box(x, -h - 3, w, 4, '#ffe4a3')
      box(x, -h + 8, w, 2, '#c7efff')
    }
    for (let w = 5; w > 0; w--) {
      box(-w, -305 + w * 12, w * 2, 18, '#bfefff')
      box(0, -305 + w * 12, w, 17, '#708eab')
    }
    box(0, -311, 1, 20, '#ffe7b0')
  }

  function sail() {
    oval(0, 3, 82, 24, '#17648a')
    oval(0, 0, 78, 20, '#efbc74')
    oval(0, -1, 74, 17, '#253559')
    for (let i = 0; i <= 186; i++) {
      const t = i / 186
      const w = round(4 + 66 * t + 50 * Math.sin(Math.PI * t))
      const x = 33 - w, y = -192 + i
      box(x, y, w, 1, '#c1d9e5')
      box(x + 5, y, w - 6, 1, i % 13 < 2 ? '#587aa2' : '#93bad7')
      box(x + 10, y, round(w * .47), 1, i % 13 < 2 ? '#384883' : '#4668aa')
      box(x, y, 4, 1, '#fbf2da')
      box(31, y, round(t * 19) + 5, 1, '#163968')
    }
    for (const [x, y, u, v] of [[-67,-9,34,-189],[-56,-95,37,-31],[32,-221,33,-7],[36,-181,61,-7]]) {
      line(x, y, u, v, '#eef4e9', 4)
    }
    line(-20, -138, 31, -88, '#cbdcea', 3)
    box(-40, -151, 77, 9, '#23365d')
    box(-40, -151, 77, 2, brass)
    line(36, -120, 63, -153, '#c2daeb', 4)
    oval(61, -156, 21, 6, '#c6e8ed')
    oval(61, -157, 17, 4, '#327e7d')
    box(54, -157, 14, 1, ivory)
  }

  function museum() {
    oval(0, 28, 102, 27, '#134246')
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(0, -24, 93, 59, -.2, 0, tau)
    ctx.ellipse(14, -32, 45, 28, -.29, 0, tau)
    ctx.clip('evenodd')
    const glass = ctx.createLinearGradient(-53, -92, 0, 42)
    for (const [stop, color] of [[0,'#556686'], [.24,'#fcfff3'], [.46,'#94b4cd'], [.72,'#3b577a'], [1,'#93b7d6']] as const) glass.addColorStop(stop, color)
    ctx.fillStyle = glass
    ctx.fillRect(-100,-106,200,162)
    for (let j = -94; j < 66; j += 12) {
      for (let i = -103; i < 100; i += 19) {
        const y = j - i * .24
        ctx.beginPath()
        ctx.moveTo(i, y)
        ctx.bezierCurveTo(i + 18, y - 2, i + 3, y - 16, i + 16, y - 7)
        ctx.strokeStyle = '#263d60'
        ctx.lineWidth = 2
        ctx.stroke()
        box(i + 11, y, 3, 2, '#e3b86e')
      }
    }
    ctx.restore()
  }

  function dubai() {
    for (const right of [false, true]) {
      const dir = right ? -1 : 1, edge = right ? 600 : 0
      box(edge, 0, 121 * dir, height, '#10172e')
      for (let y = 0; y < height; y += 128) {
        const w = 111 + int(38)
        box(edge, y, w * dir, 118, '#213656')
        box(edge + w * dir, y, 2, 118, '#589fd3')
        for (let i = 0; i < 7; i++) box(edge + dir * (w - 4), y + 15 * i, 2, 4, brass)
        box(edge, y + 119, dir * 119, 1, '#e8a853')
        for (let i = 0; i < 10; i++) box(edge + dir * i * 12, y + 124, 5, 1, '#b49265')
      }
      for (let y = 81; y < height; y += 94 + int(64)) {
        for (let i = 0; i < 3; i++) {
          const w = 24 + int(21)
          const x = edge + dir * (i * 43 + 4) - (right ? w : 0)
          highRise(x, y + int(28), w, Math.min(y - 40, 58 + int(126)), ['#56d2f3','#dcab69','#a28dff'][int(3)])
        }
      }
      for (let j = 0; j < 1000; j++) {
        const x = edge + dir * (138 + int(46))
        box(x, int(height), 1 + int(8), 1, int(3) ? '#4bafff35' : '#ffb45255')
      }
    }
    for (const [x, y] of [[387, 269], [222, 2550], [336, 2056], [178, 1520], [202, 1380]]) {
      at(x, y, () => {
        for (let i = 0; i < 53; i++) box(int(63) - 31, 4 + int(9), 2 + int(5), 1, '#7bcbd659')
        poly('#d3e2e8', -34,-6, 34,-6, 23,6, -29,6)
        poly('#8baac4', -22,-6, -17,-14, 5,-14, 21,-6)
        box(-17,-11,23,4,ink)
        box(-29,0,55,2,'#416489')
        box(-8,-22,1,10,ivory)
      })
    }
    at(153, site(150, 'Downtown · Burj Khalifa') + 173, khalifa)
    lights.push({ x: 153, y: 12 })
    const frame = site(2750, 'Dubai Frame')
    at(463, frame, () => {
      oval(25, 100, 122, 35, '#12404d')
      for (let i = 0; i < 4; i++) box(-80 - i * 4, 101 + i * 5, 160 + i * 8, 2, '#c09158')
      for (const [x, y, w, h] of [[-76,-103,152,19],[-76,-86,17,172],[59,-86,17,172],[-76,86,152,15]]) {
        box(x + 5, y + 6, w, h, '#603a41')
        box(x, y, w, h, '#e3a244')
        box(x, y, w, 2, '#fff3a7')
        box(x, y, 2, h, '#fff3a7')
        for (let j = 4; j < h; j += 8) for (let i = 5; i < w; i += 8) {
          oval(x + i, y + j, 3, 3, '#ad652c')
          oval(x + i, y + j, 2, 2, '#fbc35c')
        }
      }
    })
    at(142, site(2420, 'Museum of the Future'), museum)
    const twins = site(2165, 'Emirates Towers')
    for (const [x, h, dir] of [[467, 166, 1], [533, 134, -1]]) {
      highRise(x - 24, twins + 94, 48, h, '#a2d4eb')
      box(x - 24, twins + 94 - h, 48, h, '#9fd9ff38')
      box(x + dir * 16, twins + 94 - h, 3, h, '#8cb0c6')
      const roof = twins + 94 - h
      poly('#81a3bc', x - dir * 24, roof - 68, x + dir * 24, roof - 5, x - dir * 24, roof + 22)
      line(x - dir * 24, roof - 68, x + dir * 24, roof - 5, ivory, 2)
      line(x - dir * 24, roof - 82, x - dir * 24, twins + 94, '#d7e5ef', 2)
    }
    const hotel = site(1810, 'Burj Al Arab')
    line(600, hotel + 151, 395, hotel + 81, '#29476b', 12)
    line(600, hotel + 151, 395, hotel + 81, brass, 2)
    at(395, hotel + 81, sail)
    lights.push({ x: 429, y: hotel - 140 })
    const wheel = site(469, 'Bluewaters · Ain Dubai')
    at(438, wheel, () => {
      oval(30, 106, 130, 23, '#365381')
      oval(30, 106, 124, 19, '#cc955a')
      oval(30, 106, 120, 16, '#172e4a')
      for (let i = 0; i < 48; i++) {
        const a = i * tau / 48, b = (i + 1) * tau / 48
        const x = round(Math.sin(a) * 92), y = round(Math.cos(a) * 92)
        line(0, 0, x, y, '#a0d4f777')
        line(x, y, round(Math.sin(b) * 92), round(Math.cos(b) * 92), '#86c3ff', 3)
        box(x - 2, y - 2, 5, 5, '#ebbb73')
      }
      for (const dx of [-50, 50]) line(dx, 105, 0, 0, '#d7e6fb', 5)
      oval(0, 0, 10, 10, brass)
    })
  }

  function ridge(x: number, y: number, r: number, h: number, snow = false) {
    const colors = snow ? ['#263555','#3d5072','#5a7291','#7f92a8','#a6b0bd','#cfdae1']
      : ['#423849','#66525a','#8e6d60','#a58466','#bd986d','#dfbd88']
    const phase = int(50)
    for (let i = -r; i <= r; i++) {
      const t = i / r, slope = .07 * Math.cos(i * .15 + phase) + .13 * Math.sin(i * .046 + phase)
      const peak = Math.max(0, 1 - Math.abs(t)) ** (snow ? 1 : .47)
      const rise = round(peak * h * (1 + slope))
      const foot = y + round(peak * r * .28) + int(5)
      const top = y - rise
      box(x + i, foot, 1, 4 + int(4), snow ? '#85b3c4' : '#35253799')
      for (let dy = top; dy < foot; dy += 2) {
        const run = i - t * (dy - y) * .55
        const fold = Math.sin(run * .13) + .6 * Math.sin(run * .29 + phase)
        const light = 2.4 - t * 1.7 + 4 * slope + fold + int(3) * .44 - (dy - top) / h
        const snowy = snow && dy < y - h * (.52 + fold * .08)
        const tone = Math.max(0, Math.min(5, Math.floor(light)))
        box(x + i, dy, 1, 2, snowy ? (light > 3 ? '#e5edf0' : '#a9becf') : colors[tone])
      }
    }
  }

  function battlement(x: number, y: number, w: number, h: number, tower = false) {
    block(x,y,w,h,tower ? '#c69965' : '#ae804f')
    for (let j = 4; j < h; j += 6) {
      box(x, y + j, w, 1, '#553b3b40')
      for (let i = j % 4 ? 4 : 10; i < w; i += 13) box(x + i, y + j - 5, 1, 5, '#5334343d')
    }
    for (let i = 0; i < w - 3; i += 9) {
      box(x + i, y - 8, 5, 8, stone)
      box(x + i, y - 8, 5, 2, ivory)
    }
    if (tower) {
      arcade(x + 7, x + w - 5, y + 23, 11, 1, 9)
      box(x + w - 10, y + 2, 6, h - 2, '#4b2f393f')
    }
  }

  function holyCross() {
    const tuff = '#bd7650'
    function roof(x: number, y: number, w: number, h: number) {
      poly('#4d3540', x - w,y, x,y - h, x + w,y)
      poly('#9b5b40', x - w,y - 2, x,y - h, x + w * .5,y - 2)
      for (let i = -w; i < w; i += 8) line(x, y - h, x + i, y - 2, '#d18c585e', 2)
      box(x - w, y, w * 2, 3, dusk)
    }
    for (let i = 0; i < 4; i++) box(-74 + 3 * i, 25 - i * 4, 148 - i * 6, 3, stone)
    block(-59, -35, 118, 49, tuff)
    roof(-32, -35, 34, 24)
    roof(32, -35, 34, 24)
    block(-30, -85, 60, 55, '#cb8552')
    for (let x = -26; x <= 26; x += 13) {
      box(x - 3, -85, 2, 48, '#9b5a40')
      arch(x + 3, -51, 2, 22)
    }
    roof(0, -89, 36, 44)
    box(-1, -149, 2, 18, ivory)
    box(-6, -144, 12, 2, ivory)
    block(-30, -31, 60, 49, tuff)
    poly(tuff, -30,-31, 0,-55, 30,-31)
    for (const side of [-1,1]) {
      line(0, -58, side * 33, -32, '#644038', 4)
      line(0, -59, side * 33, -33, stone, 2)
      arch(43 * side, 4, 3, 18)
    }
    for (let i = -55; i <= 55; i += 6) oval(i, -23, 2, 2, '#eaab69')
    arch(0, -28, 3, 14)
    arch(0, 18, 8, 25, dusk)
    arch(0, 18, 5, 21)
    for (let i = 0; i < 2; i++) {
      block(45, -34 - i * 22, 23, 25, '#c18b68')
      arcade(51, 62, -16 - i * 22, 9, 3, 15)
    }
    roof(56, -56, 16, 20)
  }

  function van() {
    for (const side of [0, 600]) {
      for (let y = 145 + int(80); y < height - 52; y += 59 + int(105)) {
        const offset = int(82) - 26
        ridge(side + (side ? -offset : offset), y, 75 + int(67), 58 + int(61), true)
      }
    }
    const castle = site(143, 'Van Fortress · Urartian Tušpa')
    at(0, castle, () => {
      for (let i = 0; i < 68; i++) house(435 + int(175), int(122) - 64, 19 + int(10), 8 + int(16), true)
      ridge(500, 94, 195, 106)
      ridge(446, 80, 107, 95)
      battlement(366, -4, 65, 38)
      battlement(421, -34, 95, 55)
      battlement(488, -9, 78, 43)
      block(449, -63, 52, 33, '#dfc7a2')
      arcade(457, 493, -39, 12, 2, 9)
      poly('#5a4a49', 444,-64, 475,-80, 507,-64)
      minaret(511, -19, 62, 1)
      for (const x of [381,420,441,492,546]) arch(x, 58 + int(18), 6, 14, '#433238')
    })
    const island = site(2680, 'Armenian Holy Cross · Akdamar')
    at(215, island, () => {
      oval(5, 17, 143, 106, '#3c88a0')
      oval(0, 9, 139, 103, '#b4926d')
      oval(0, -3, 132, 96, '#727043')
      for (let i = 0; i < 58; i++) {
        const a = i * tau / 58
        tree(round((91 + int(31)) * Math.cos(a)), round((56 + int(31)) * Math.sin(a)), 6 + int(7), i % 4 === 1)
      }
      ridge(-61, -22, 69, 83)
      line(22, 25, 82, 91, '#d0a975', 6)
      at(20, 19, holyCross)
    })
    site(2210, 'Lake Van · Armenian Highlands')
    at(600, 2180, () => {
      ridge(-58, 0, 163, 157, true)
      ridge(-138, 72, 121, 119, true)
      ridge(-75, 120, 173, 99, true)
    })
    const pass = site(1480, 'Hoşap Castle · 1643')
    for (let x = 0; x < 600; x++) {
      const bend = 50 * Math.cos(x * .018) + 22 * Math.sin(x * .044)
      const start = round(pass - 292 + bend) + int(12)
      const h = round(630 - bend * 1.5) + int(14)
      box(x, start - 4, 1, h + 8, '#4d8c96')
      box(x, start, 1, h, '#86735d')
      for (let i = 0; i < 98; i++) box(x, start + int(h), 1, int(8), int(2) ? '#af9e7755' : '#543c4055')
    }
    for (let y = pass - 310; y < pass + 320; y++) {
      const x = 331 + round(Math.sin(y / 53) * 67)
      box(x - 20, y, 40, 1, '#b69b74')
      box(x - 12, y, 25, 1, '#3c7581')
      box(x + int(15) - 10, y, 5, 1, '#86b1ae')
    }
    for (const side of [0, 600]) {
      for (let y = pass - 221; y < pass + 316; y += 93) ridge(side, y, 148 + int(84), 80 + int(77))
    }
    at(152, pass, () => {
      ridge(-3, 100, 158, 177)
      battlement(-89, -83, 107, 60)
      battlement(-122, -67, 45, 70, true)
      battlement(-26, -100, 48, 77, true)
      battlement(18, -38, 77, 70)
      battlement(-77, -35, 108, 61)
      battlement(79, -58, 43, 102, true)
      battlement(-55, -52, 41, 98, true)
      battlement(-12, -21, 86, 62)
      arch(30, 41, 21, 48, stone)
      arch(30, 41, 15, 41, dusk)
      arch(30, 41, 12, 37)
      for (let i = 0; i < 9; i++) box(14 + i * 3, 42 + i * 5, 32, 4, stone)
    })
    at(452, site(710, 'Lake Van · Eastern Shore'), () => {
      peninsula(139, 4, 210, 145)
      for (let y = -104; y <= 99; y += 32) {
        for (let x = -15; x < 140; x += 31) house(x, y + int(13), 27, 16 + int(18), true)
      }
      box(-134, 30, 145, 8, dusk)
      box(-134, 30, 145, 2, stone)
      ferry(-106, 65)
    })
  }

  return { amman, antalya, dubai, van, rumeliFortress, galataTower, mosque, ferry,
    at, poly, tree, block, arcade, arch, house, dome, minaret, peninsula }
}
