import { cityArt } from '../cityscapes'
import { gatekeeperArrival, scrollSpeed, vertical, viewWidth as width } from '../combat'
import { marineArt, primitives, seeded } from './drawing'
import { caption, coast, districts, focalOffset, sites, type Landmark } from './istanbul'
import { dolphins } from './dolphins'
import type { Route } from './renderer'

const speed = scrollSpeed * vertical
const distance = (t: number) => Math.round(t * speed + focalOffset)
const seconds = (d: number) => (d - focalOffset) / speed
const end = seconds(gatekeeperArrival * speed)
const ivory = '#f3ddaf', stone = '#c6a57f', shadow = '#081c3466', ink = '#182b3d'
const brass = '#ecaf5a', slate = '#526578', red = '#ad4937'

// Keep roofs, shadows and piers out of the precincts, including the land
// behind the minarets. Bounds are relative to each entrance on the route.
const precincts = sites.flatMap(([t, name]) => {
  const center = distance(t)
  switch (name) {
    case 'Sultanahmet · Blue Mosque':
    case 'Hagia Sophia':
      return [{ center, right: false, inland: 0, front: 91, back: 163 }]
    case 'Topkapı Palace':
      return [{ center, right: false, inland: 0, front: 72, back: 101 }]
    case 'Ortaköy':
      return [{ center, right: false, inland: 48, front: 56, back: 115 }]
    case 'Üsküdar':
      return [{ center, right: true, inland: 44, front: 64, back: 122 }]
    default:
      return []
  }
})

export const istanbulArt: Route = {
  label: scroll => caption(scroll / speed),
  animate: dolphins,
  paint(ctx, top, lights) {
    const height = ctx.canvas.height
    const bottom = top - height
    if (bottom >= gatekeeperArrival * speed) return

    // Seed objects by world position, including ones whose footprints cross a
    // section boundary. Canvas clipping selects the same pixels on both sides.
    let random = seeded(8723)
    const int = (limit: number) => Math.floor(random() * limit)
    const pen = primitives(ctx)
    const { box, line, oval } = pen
    const { tree, house, at, block, arch, arcade, poly, dome, minaret, ferry,
      mosque, galataTower, peninsula } = cityArt({
      ...pen, ctx, height, lights, int, site: y => y,
    })
    function beacon(x: number, y: number) {
      box(x - 2, y - 2, 5, 6, ink)
      box(x - 1, y - 1, 3, 3, red)
      if (y >= 0 && y < height) lights.push({ x, y })
    }
    const { crossing, maidenTower } = marineArt({ ...pen, int }, beacon)

    // Both promenades follow a single continuous profile. Paving, grass,
    // foam and road markings use absolute rows, independent of cache order.
    for (const right of [false, true]) {
      const dir = right ? -1 : 1
      const origin = right ? width : 0
      for (let y = 0; y < height; y++) {
        const d = top - y, t = seconds(d)
        const w = coast(t, end, right)
        if (!w) continue
        const edge = origin + dir * w
        const surf = Math.imul(d ^ (d >>> 4), 0x45d9f3b) >>> 16
        const park = right && t > 75 ? Math.min(1, (t - 75) / 5) : 0
        const garden = precincts.find(p => p.right === right && d >= p.center - p.front && d <= p.center + p.back)
        const green = Math.sin(d * 17) * .5 + .5 < park
        box(origin, y, dir * w, 1, green ? '#526949' : '#66544a')
        if (garden) {
          const span = Math.max(0, w - garden.inland - 14)
          box(origin + dir * garden.inland, y, dir * span, 1, '#596d48')
          if (span > 18) {
            box(origin + dir * (garden.inland + surf % (span - 12)), y, 8, 1, '#99a55866')
            box(edge - dir * 21, y, dir * 6, 1, '#b59d76')
          }
        }
        box(edge, y, dir * Math.min(w, 10 + surf % 8), 1, '#53adc169')
        box(edge, y, dir * Math.min(w, 3 + (surf >> 5) % 4), 1, '#bce2cc92')
        box(edge, y, -dir * Math.min(w, 14), 1, green ? '#a18e69' : '#39424a')
        box(edge, y, -dir * Math.min(w, 3), 1, '#c2ac86')
        if (w > 10 && d % 14 < 6) box(edge - dir * 8, y, dir, 1, '#dfc58c')
        if (!garden && right && w > 108 && t > 58 && t < 76) {
          box(edge + 66, y, 7, 1, '#433d38')
          box(edge + 66, y, 2, 1, '#ac926e')
        }
      }

      // Build from far to near. The extra rows account for tall roofs and
      // shadows. A continuous grid keeps streets aligned across districts.
      for (let d = Math.floor((top + 32) / 26) * 26; d >= Math.max(0, bottom - 128); d -= 26) {
        const t = seconds(d)
        const w = coast(t, end, right)
        if (w < 31) continue
        random = seeded(Math.imul(d + (right ? 1 : 0), 2654435761))
        const district = districts.reduce((current, next) => t >= next[0] ? next : current)[1]
        const modern = !right && district === 'Dolmabahçe'
        const residential = right && district === 'Üsküdar'
        const park = right && district === 'Kadıköy'
        const villas = !right && district === 'Beşiktaş'
        const y = top - d
        for (let inset = 13; inset < w - 24; inset += 28 + int(6)) {
          const x = origin + dir * inset
          const base = y + int(7)
          const plot = precincts.find(p => p.right === right && inset + 26 >= p.inland
            && d + 42 >= p.center - p.front && d - 20 <= p.center + p.back)
          if (plot) {
            // Fill setbacks with shrubs rather than leaving bare lots.
            if (inset < plot.inland || d < plot.center - plot.front - 5 || d > plot.center + plot.back - 14) {
              tree(x, base, 7 + int(5))
              tree(x + dir * 11, base + 6, 5 + int(3))
            }
            continue
          }
          if (villas && inset + 32 >= w - 24) {
            mansion(x, base)
          } else if ((park && t > 78) || int(10) < (residential || villas ? 4 : district === 'Beyoğlu' ? 1 : 2)) {
            tree(x, base, 6 + int(6), park && !int(7))
          } else if (modern && inset < 82 && d % 78 === 0) {
            highrise(x, base, 56 + int(44))
          } else {
            const h = district === 'Beyoğlu' ? 26 + int(14) : residential ? 12 + Math.floor(inset / 9) : 12 + int(14)
            house(x - 12, base, 21 + int(8), h, modern || park)
          }
        }
      }
    }

    function highrise(x: number, base: number, h: number) {
      const y = base - h
      box(x - 10, y + 10, 33, h, shadow)
      box(x - 13, y, 26, h, '#28455b')
      for (let dy = 2; dy < h; dy += 5) {
        box(x - 12, y + dy, 17, 3, dy < h / 2 ? '#84aea9' : '#5488a1')
        box(x + 7, y + dy, 5, 3, '#456483')
        if (!int(4)) box(x - 11 + int(12), y + dy, 4, 3, brass)
      }
      for (let i = -12; i < 9; i += 6) box(x + i, y, 1, h, '#bfd3c499')
      box(x - 13, y - 5, 26, 6, '#b0bdb2')
      box(x - 7, y - 9, 12, 6, '#60747a')
      box(x, y - 18, 1, 11, stone)
      box(x, y - 18, 2, 2, red)
    }

    function mansion(x: number, y: number) {
      const wall = int(2) ? '#ecdbbe' : '#bf6044'
      block(x - 14, y - 20, 30, 22, wall)
      for (const level of [y - 15, y - 5]) {
        for (let i = -11; i < 14; i += 5) box(x + i, level, 3, 5, ink)
        box(x - 14, level - 2, 30, 1, ivory)
      }
      poly('#843b32', x - 17, y - 21, x - 9, y - 31, x + 8, y - 31, x + 19, y - 21)
      box(x - 7, y - 31, 15, 2, '#e08655')
      box(x + 15, y, 16, 4, stone)
    }

    function quay(x: number, y: number, w: number, h: number) {
      box(x + 4, y + 8, w, h, shadow)
      box(x - 2, y - 2, w + 4, h + 6, ink)
      box(x, y, w, h, '#907865')
      box(x, y, w, 2, ivory)
      for (let i = x + 3; i < x + w; i += 8) box(i, y + 2, 1, h - 2, '#49353659')
    }

    function terminal(y: number, east: boolean) {
      const x = east ? 407 : 0
      quay(x, y - 39, 193, 79)
      for (const dy of [-29, 22]) quay(east ? 351 : 171, y + dy, 79, 10)
      if (east) {
        // Kadıköy's long glazed waiting hall and paired boarding ramps.
        block(430, y - 21, 122, 40, '#d1c29f')
        for (let x = 435; x < 548; x += 8) box(x, y - 17, 6, 31, '#345568')
        for (const dy of [-8, 4]) box(430, y + dy, 122, 2, ivory)
        for (let x = 426; x < 548; x += 24) {
          poly('#768891', x, y - 20, x + 12, y - 37, x + 24, y - 20)
          line(x, y - 20, x + 12, y - 37, ivory, 2)
        }
        for (const dy of [-25, 26]) box(365, y + dy, 53, 2, brass)
        ferry(292, y + 9)
        return
      }
      at(120, y, () => {
        block(-42, -31, 84, 46, ivory)
        arcade(-34, 34, 10, 10, 3, 19)
        poly('#703b32', -48, -31, -30, -48, 30, -48, 48, -31)
        box(-29, -48, 59, 2, '#ee9358')
        dome(0, -41, 12)
      })
      ferry(311, y + 9)
    }

    function topkapi(y: number) {
      for (let dy = -86; dy < 69; dy += 15) tree(207 + int(10), y + dy, 8)
      at(99, y, () => {
        box(-92, -65, 183, 129, '#698052')
        for (const x of [-94, 88]) block(x, -66, 8, 137)
        for (const dy of [-66, 58]) block(-93, dy, 188, 13)
        box(-5, -42, 10, 106, stone)
        box(-89, 19, 179, 9, stone)
        // The square Tower of Justice rises above the palace roofline.
        block(-81, -95, 19, 59, ivory)
        block(-85, -106, 27, 23, stone)
        arcade(-80, -63, -87, 8, 2, 13)
        poly('#394e5b', -88, -107, -72, -140, -55, -107)
        line(-72, -140, -81, -108, '#9baea9', 2)
        box(-72, -146, 1, 9, brass)
        for (const x of [-63, -32, 32, 63]) {
          block(x - 13, -45, 26, 32, ivory)
          dome(x, -48, 15)
          arcade(x - 8, x + 9, -17, 8)
          tree(x, 7, 9)
          tree(x, 45, 7)
        }
        block(-13, 32, 26, 36, ivory)
        arch(0, 68, 8, 21)
        for (const x of [-18, 18]) {
          block(x - 7, 24, 14, 46)
          poly('#364c58', x - 10, 24, x, -5, x + 10, 24)
          line(x, -6, x - 6, 21, '#b1c9ba', 2)
          box(x, -12, 1, 8, brass)
        }
      })
    }

    function palace(y: number) {
      quay(0, y - 84, 228, 172)
      box(0, y - 79, 223, 148, '#647444')
      for (let x = 8; x < 220; x += 21) {
        tree(x, y - 68, 7)
        tree(x, y + 42, 7)
      }
      at(105, y, () => {
        block(-99, -44, 198, 57, '#ead1ac')
        for (const dy of [-23, 7]) {
          arcade(-91, 92, dy, 9, 2, 15)
          box(-100, dy + 2, 200, 3, ivory)
        }
        for (const x of [-79, 0, 79]) {
          block(x - 19, -52, 38, 71, ivory)
          poly(stone, x - 23, -52, x, -71, x + 23, -52)
          oval(x, -58, 4, 4, ivory)
          for (const dy of [-29, -9, 13]) arcade(x - 12, x + 12, dy, 12, 3, 14)
          for (const dx of [-18, 16]) box(x + dx, -49, 3, 67, '#fff1ca')
        }
        box(-9, 19, 18, 48, stone)
        oval(0, 42, 22, 10, ivory)
        oval(0, 42, 19, 8, '#3a8d99')
        oval(0, 40, 5, 3, ivory)
      })
      block(186, y + 10, 24, 69, ivory)
      oval(198, y + 26, 9, 9, ink)
      oval(198, y + 26, 7, 7, ivory)
      line(198, y + 26, 198, y + 20, ink)
      line(198, y + 26, 203, y + 29, ink)
      for (const dy of [9, 39, 60, 76]) {
        block(182, y + dy, 32, 5, stone)
        box(181, y + dy + 2, 34, 1, ivory)
      }
      for (const dx of [188, 205]) box(dx, y + 42, 3, 34, '#b58e68')
      arch(198, y + 58, 4, 12)
      arch(198, y + 76, 5, 12)
      block(190, y - 5, 16, 14, ivory)
      arcade(193, 204, y + 7, 5, 1, 9)
      dome(198, y - 8, 12)
      box(198, y - 35, 1, 19, brass)
    }

    function waterfrontMosque(x: number, y: number, east: boolean) {
      at(x, y, () => {
        for (const side of [-1, 1]) minaret(side * 44, 0, east ? 89 : 78, east ? 2 : 1)
        block(-38, -44, 76, 59, east ? stone : '#edc3a2')
        dome(0, -54, east ? 36 : 29)
        arcade(-27, 27, 7, 18, 6, 34)
        if (east) {
          for (let dx = -48; dx <= 48; dx += 16) dome(dx, 7, 9)
          block(-55, 14, 110, 23, ivory)
          arcade(-48, 48, 37, 16, 4, 19)
        } else {
          // Ortaköy's pale tracery and three tall glazed bays.
          block(-38, -43, 76, 58, '#edd3b7')
          for (const dx of [-23, 0, 23]) {
            arch(dx, 8, 10, 46, ivory)
            arch(dx, 6, 8, 42, '#514f52')
            arch(dx, 4, 6, 38, '#789293')
            for (let i = -3; i <= 3; i += 3) box(dx + i, -31, 1, 36, '#363e4a')
            for (const j of [-23, -16, -9, -2]) box(dx - 7, j, 15, 1, '#c3ad91')
            oval(dx, -41, 5, 4, '#b18f76')
            oval(dx, -41, 3, 3, ivory)
          }
          for (const dx of [-36, -12, 12, 36]) {
            box(dx - 2, -43, 4, 59, ivory)
            oval(dx, -46, 4, 6, ivory)
          }
        }
      })
    }

    function galataBridge(y: number) {
      box(0, y + 20, width, 44, shadow)
      box(0, y - 20, width, 48, ink)
      box(0, y - 18, width, 42, '#676860')
      for (const x of [99, 188, 388, 476]) {
        for (const dy of [-29, 21]) {
          block(x, y + dy, 29, 13, '#63747a')
          box(x, y + dy + 2, 29, 3, '#2f484f')
        }
      }
      // Leave the lifting span open below the rails between the two piers.
      for (const start of [78, 363]) {
        box(start, y + 21, 159, 29, ink)
        for (let i = 0; i < 157; i += 16) {
          const x = start + i
          box(x, y + 26, 14, 16, '#294657')
          box(x + 2, y + 28, 4, 10, '#c69354')
          box(x + 8, y + 28, 4, 10, '#749194')
          box(x, y + 24, 14, 5, i % 32 ? '#ac4d34' : '#d89856')
          box(x, y + 25, 2, 22, '#87a2a9')
        }
        box(start, y + 42, 159, 3, '#638391')
        box(start, y + 47, 159, 2, '#a2c1bb')
        for (const x of [start, start + 142]) {
          box(x, y + 44, 17, 10, '#334553')
          box(x, y + 46, 14, 8, '#577582')
          box(x - 3, y + 53, 23, 1, '#98dad1')
        }
      }
      for (const dy of [-19, 19]) {
        box(0, y + dy, width, 3, '#83b2c2')
        for (let x = 0; x < width; x += 4) box(x, y + dy, 1, 3, ink)
      }
      for (const dy of [-6, -3, 4, 7]) box(0, y + dy, width, 1, '#c1b294')
      for (let x = 0; x < width; x += 14) {
        for (const dy of [-16, 14]) {
          box(x, y + dy, 6, 1, stone)
          if (int(3)) box(x + 3, y + dy - 3, 8, 4, [red, brass, ivory, slate][int(4)])
        }
        if (x > 83 && x < 520 && int(4)) {
          box(x, y - 21, 3, 5, int(2) ? ink : '#825238')
          box(x, y - 23, 2, 2, stone)
          line(x + 2, y - 19, x + 9, y - 36 - int(8), '#ded7b6')
        }
      }
      for (const x of [229, 262, 295]) {
        box(x, y - 5, 31, 9, '#be4235')
        box(x + 2, y - 4, 27, 4, ivory)
        box(x + 8, y - 3, 13, 3, slate)
      }
    }

    function marina(y: number) {
      quay(411, y - 35, 138, 9)
      quay(411, y + 27, 107, 9)
      quay(378, y - 81, 209, 12)
      quay(378, y - 80, 12, 125)
      beacon(384, y + 42)
      for (const dy of [-30, 32]) {
        for (let x = 419; x < 505; x += 14) {
          for (const side of [-1, 1]) {
            const base = y + dy + side * 8
            const tip = base + side * (15 + int(7))
            poly(ivory, x - 5, base, x - 5, tip - side * 6, x, tip, x + 5, tip - side * 6, x + 5, base)
            box(x - 3, base, 6, side * 10, int(3) ? slate : red)
            box(x, base, 1, side * 15, stone)
          }
        }
      }
    }

    function courtyard(x: number, y: number, half: number, front: number, back: number) {
      at(x, y, () => {
        // Footpaths extend from the central stairs into the waterfront road.
        box(-5, front, 10, 22, '#c4a479')
        box(-half, front + 14, half * 2, 7, '#b49973')
        // Flagstones, a terraced foundation, and steps into the promenade.
        box(-half, -back, half * 2, back + front, '#a99675')
        for (let dy = -back; dy < front; dy += 7) {
          box(-half, dy, half * 2, 1, '#71645366')
          for (let i = -half + (dy % 2 ? 8 : 0); i < half; i += 16) box(i, dy, 1, 6, '#efdfb541')
        }
        box(-half, front, half * 2, 6, '#6d604d')
        box(-half, front, half * 2, 2, ivory)
        for (let i = 0; i < 5; i++) {
          box(-16 - i, front + 2 * i, 32 + 2 * i, 2, '#8c7a65')
          box(-16 - i, front + 2 * i, 32 + 2 * i, 1, stone)
        }
        for (const side of [-1, 1]) {
          const edge = side * (half - 6)
          box(edge - 6, -back, 12, back + front, '#496045')
          for (let dy = -back + 12; dy < front; dy += 24) {
            oval(edge + 5, dy + 4, 7, 4, shadow)
            oval(edge, dy - 4, 5, 13, '#243f39')
            oval(edge - 1, dy - 7, 3, 9, '#65824d')
          }
          for (let i = 24; i < half; i += 18) {
            box(i * side - 2, front - 5, 5, 8, '#806750')
            box(i * side - 3, front - 6, 7, 3, ivory)
          }
        }
      })
    }

    const landmarks: Record<Landmark, (y: number) => void> = {
      'Sultanahmet · Blue Mosque': y => {
        courtyard(119, y, 116, 78, 76)
        at(119, y, () => mosque(false))
      },
      'Hagia Sophia': y => {
        courtyard(117, y, 105, 76, 73)
        at(117, y, () => mosque(true))
      },
      'Topkapı Palace': topkapi,
      'Eminönü': y => terminal(y, false),
      'Galata Bridge': galataBridge,
      'Karaköy': y => {
        quay(0, y - 53, 181, 117)
        for (let x = 12; x < 152; x += 33) house(x, y + 35, 30, 48 + int(24))
        for (let i = 0; i < 3; i++) quay(175, y - 45 + i * 43, 55, 9)
        ferry(297, y - 15)
      },
      'Galata Tower': y => galataTower(116, y + 53),
      'Dolmabahçe Palace': palace,
      'Şişli': y => {
        for (const [x, h] of [[18, 91], [49, 136], [83, 103], [115, 76]]) highrise(x, y + 43, h)
      },
      'Ortaköy': y => {
        courtyard(116, y, 62, 42, 57)
        waterfrontMosque(116, y, false)
        for (let x = 79; x < 162; x += 25) oval(x, y + 28, 7, 5, int(2) ? red : ivory)
      },
      'Bosphorus Bridge': crossing,
      'Üsküdar': y => {
        courtyard(482, y, 71, 49, 57)
        waterfrontMosque(482, y, true)
        ferry(332, y + 68)
      },
      'Maiden’s Tower': maidenTower,
      'Kadıköy': y => terminal(y, true),
      'Moda': y => {
        peninsula(571, y, 142, 82, '#607a48')
        for (let x = 449; x < 600; x++) {
          const dy = Math.round(17 * Math.sin(x / 29))
          box(x, y + dy, 1, 7, '#d7b783')
          if (x % 27 === 0) tree(x, y + dy - 14, 9, true)
        }
        quay(380, y + 12, 89, 9)
        mansion(407, y + 12)
      },
      'Fenerbahçe Marina': marina,
    }
    for (const [t, name] of sites) {
      const y = top - distance(t)
      if (y < -140 || y > height + 190) continue
      random = seeded(8723 + distance(t))
      landmarks[name](y)
    }
    // Small craft mark the transitions between the larger ferry stops.
    for (const [t, x] of [[1, 330], [33, 364], [54, 388]]) {
      random = seeded(distance(t))
      ferry(x, top - distance(t))
    }
    for (const [t, x] of [[9, 304], [10.5, 357], [72, 289], [73, 344]]) {
      at(x, top - distance(t), () => {
        oval(3, 5, 9, 22, shadow)
        oval(0, 0, 7, 21, ivory)
        poly('#c0b18c', -2, -17, -2, 14, -16, 11)
        poly('#f5e8cb', 1, -23, 1, 16, 18, 10)
        box(0, -24, 1, 41, ink)
        box(-1, -24, 8, 3, red)
      })
    }
    // A tanker and its wake in the wider shipping channel.
    at(303, top - distance(45.5), () => {
      for (const side of [-1, 1]) {
        line(side * 14, -25, side * 27, 70, '#6cb5b077', 2)
        line(side * 15, 10, side * 35, 91, '#b4dbcd55')
      }
      oval(3, 8, 19, 66, shadow)
      oval(0, 0, 17, 66, ink)
      box(-17, -38, 35, 83, ink)
      box(-14, -38, 29, 85, '#97533d')
      for (let y = -34; y < 28; y += 15) {
        for (const x of [-7, 7]) {
          oval(x, y, 5, 6, '#492f30')
          oval(x, y - 1, 5, 5, '#b67651')
        }
      }
      box(0, -51, 2, 84, stone)
      box(-17, 29, 35, 16, ivory)
      box(-12, 31, 25, 4, slate)
      box(-5, 41, 11, 13, red)
      box(-4, 44, 9, 6, ink)
    })
  },
}
