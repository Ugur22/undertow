import { cityArt } from '../cityscapes'
import { bossArrival, scrollSpeed, vertical, viewWidth as width } from '../combat'
import { primitives, seeded } from './drawing'
import { focalOffset } from './istanbul'
import { precincts } from './precincts'
import { regionalArt } from './regionalArt'
import { regionalCaption, shoreWidth, stops, type Region } from './regionalPlans'
import type { Route } from './renderer'

const speed = scrollSpeed * vertical
const toSeconds = (d: number) => (d - focalOffset) / speed
const stone = '#c5ab7c', shadow = '#352b3859'

const entries: Partial<Record<typeof stops[Region][number][1], [number, number]>> = {
  hadrian: [444, 101], yivli: [484, 83], hidirlik: [493, 65],
  romanTheatre: [166, 122], citadel: [451, 86], umayyad: [139, 113], abdullah: [449, 94],
  jerashGate: [142, 49], jerash: [145, 72],
}

function regionalRoute(region: Region, seed: number): Route {
  const end = bossArrival(region) * speed
  const plots = precincts(region, speed, focalOffset)
  return {
    label: scroll => regionalCaption(region, scroll / speed),
    paint(ctx, top, lights) {
      const bottom = top - ctx.canvas.height
      const inland = region === 'hills' || region === 'valley'
      if (!inland && bottom >= end) return
      let random = seeded(seed)
      const int = (limit: number) => Math.floor(random() * limit)
      const pen = primitives(ctx)
      const kit = { ...pen, ctx, lights, int }
      const { box, line, oval } = pen
      const art = cityArt(kit)
      const { at, ridge, house, tree, highRise } = art
      const { balloon, chimney, tuffSlope, uchisar, palm, duden } = regionalArt(kit)
      const road = (d: number) => {
        const x = 267 + 79 * Math.sin(d / 281) + 41 * Math.sin(d / 563)
        return region === 'hills' ? plots.roadX(x, d) : Math.round(x)
      }
      for (let y = 0; y < ctx.canvas.height; y++) {
        const d = top - y, t = toSeconds(d)
        if (inland) {
          const x = road(d)
          // Beyond the city the divided highway narrows into a mountain road.
          const w = region === 'valley' ? 4 : Math.round(5 + 11 * Math.max(0, 1 - t / 105))
          box(x - w - 2, y, w * 2 + 4, 1, stone)
          box(x - w, y, w * 2, 1, region === 'valley' ? '#a47c5b' : '#615857')
          if (w > 7 && d % 18 < 8) box(x, y, 2, 1, '#cab697')
          continue
        }
        for (const right of [false, true]) {
          const w = shoreWidth(region, t, right)
          if (!w) continue
          const dir = right ? -1 : 1, origin = right ? width : 0, edge = origin + dir * w
          const beach = region === 'reef' && t > 69 && t < 98
          const rim = (beach ? 16 : 4) + Math.round(2 * Math.sin(d / 16))
          // Contract the surf with the last sliver of shore.
          if (w + shoreWidth(region, t, !right) < width) {
            box(edge, y, dir * Math.min(7, w), 1, region === 'city' ? '#385577' : '#a2ceba')
            box(edge, y, -dir * Math.min(w, rim), 1, region === 'city' ? '#b39261' : '#d2b782')
          }
          if (w <= rim) continue
          if (w > 30 && region !== 'city') {
            const track = edge - dir * 24
            box(track, y, dir * 4, 1, '#b4a484')
          }
          if (w > 50 && region === 'city') {
            box(edge - dir * 35, y, dir * 14, 1, '#121d32')
            if (d % 13 < 6) box(edge - dir * 29, y, 1, 1, '#b99567')
          }
        }
      }

      // Regenerate any row of objects whose silhouettes can cross this section.
      // Farther rows paint first so the roofs and ridges overlap in flight order.
      for (let band = Math.floor((top + 210) / 48); band >= Math.floor((bottom - 210) / 48); band--) {
        random = seeded(seed + Math.imul(band, 73244475))
        const d = band * 48 + int(24), y = top - d, t = toSeconds(d)
        if (d > end - 180) continue
        for (const right of [false, true]) {
          const edge = right ? width : 0, dir = right ? -1 : 1
          if (region === 'hills') {
            for (let n = 0; n < 8; n++) {
              const x = edge + dir * (n * 35 + int(13))
              if (Math.abs(x - road(d)) < 39 || plots.occupied(x - 12, d, 57, 56, 28)) continue
              if (band % 5 === 0 && n % 3 !== 0) continue
              if (t < 62 || (t < 75 && int(3) === 0)) house(x, y + int(14), 21 + int(14), 13 + int(25), true)
              else if (t < 105 && int(3)) tree(x, y + int(15), 4 + int(5))
              else if (!n && band % 3 === 0 && !plots.occupied(x - 112, d, 224, 84, 48)) ridge(x, y, 80 + int(32), 42 + int(28))
            }
          } else if (region === 'valley') {
            const x = edge + dir * (18 + int(95))
            if (t < 42 && int(3) === 0) house(x, y, 23 + int(12), 14 + int(13), true)
            else if (t > 56 && t < 78) {
              for (let i = 0; i < 4; i++) line(x + i * 11, y, x + i * 11 + 7, y - 32, '#737241', 3)
            } else if (t > 77 && t < 98) {
              tuffSlope(edge + dir * int(28), y, 96 + int(62), 42 + int(52), true)
            } else if (int(4)) chimney(x, y)
          } else {
            const w = shoreWidth(region, t, right)
            for (let inset = 12; inset < Math.min(width, w) - 38; inset += 36) {
              const x = edge + dir * (inset + int(22))
              if (region === 'city') {
                const skyline = (t > 21 && t < 59) || (t > 118 && t < 138)
                if (skyline && band % 4 === 1 && inset < 88 && int(3)) {
                  const h = 88 + int(69), w = 21 + int(12)
                  highRise(x - 12, y, w, h, '#75a1b6')
                  const crown = y - h - 8
                  if (int(2)) {
                    art.poly('#596a83', x - 11,crown, x + w - 14,crown - 20, x + w - 14,crown)
                    line(x - 11, crown, x + w - 14, crown - 20, '#98becb')
                  } else {
                    box(x - 5, crown - 11, w - 12, 10, '#53647d')
                    box(x - 4, crown - 12, w - 14, 2, '#c3a075')
                  }
                } else if (band % 2 === 0 && int(4)) highRise(x - 14, y, 23 + int(14), 22 + int(t < 64 ? 103 : 49), ['#81bad1','#d4ab78','#948bb8'][int(3)])
              } else if (region === 'lake') {
                if (inset === 12 && t < 64 && band % 3 === 0) ridge(x, y, 70 + int(30), 50 + int(50), t < 35)
                else if (t > 39 && t < 75 && int(3)) house(x, y, 23, 11 + int(16), true)
                else if (int(2)) tree(x, y, 4 + int(5), t > 105 && t < 126)
              } else if (!plots.occupied(x - 11, d, 52, 50, 20)) {
                if (t < 54 && int(4)) house(x, y, 20 + int(13), 14 + int(19))
                else if (int(3)) tree(x, y, 5 + int(5))
              }
            }
          }
        }
      }

      function grove(x: number, y: number, blossom = false) {
        for (let row = 0; row < 6; row++) {
          const start = x - row * 5
          line(start - 9, y + row * 15 + 7, start + 102, y + row * 15 - 3, stone, 3)
          for (let i = 0; i < 6; i++) tree(start + i * 18, y + row * 15 - i * 2, 5 + int(3), blossom)
        }
      }

      for (const [t, site] of stops[region]) {
        const d = Math.round(t * speed) + focalOffset, y = top - d
        if (d < bottom - 520 || d > top + 520) continue
        random = seeded(seed + d)
        // The approach leaves the main street or promenade and meets the
        // front steps. Low masonry and planting line its last turn.
        const entry = entries[site]
        if (entry) {
          const [x, dy] = entry
          const approach = d - dy - 24
          const street = region === 'hills' ? road(approach) : width - shoreWidth('reef', toSeconds(approach), true) + 24
          const bend = Math.round(x + (street - x) * .56)
          line(street, y + dy + 24, bend, y + dy + 24, '#baaa8e', 6)
          line(bend, y + dy + 24, x, y + dy, '#baaa8e', 6)
          for (let i = 1; i < 7; i++) {
            const u = i / 7, px = Math.round(bend + (x - bend) * u), py = Math.round(y + dy + 24 * (1 - u))
            if (i % 2) tree(px, py + 11, 4 + int(3))
            else box(px, py - 5, 6, 2, '#b09a79')
          }
        }
        switch (site) {
          case 'launch':
            for (const [x, dy] of [[76,63],[142,-47],[416,26],[501,-77]]) balloon(x, y + dy)
            for (let i = 0; i < 3; i++) {
              oval(467 + i * 28, y + 72, 14, 6, ['#be8763','#9e664e','#587e81'][i])
              box(463 + i * 28, y + 79, 7, 4, '#46352e')
            }
            break
          case 'goreme':
          case 'dovecotes':
            at(112, y, () => {
              tuffSlope(0, 30, 147, site === 'goreme' ? 78 : 107)
              for (let i = -72; i <= 69; i += 23) {
                const row = -20 + Math.round(Math.abs(i) * .32)
                for (let n = 0; n < 3; n++) art.arch(i + n * 5, row, 2, 5)
                if (site === 'goreme') house(i, row + 52 + int(20), 25, 15 + int(10), true)
                else box(i - 4, row + 2, 20, 2, '#d3a57e')
              }
            })
            break
          case 'vineyard':
            for (let i = 0; i < 11; i++) {
              line(30 + i * 13, y + 68, 73 + i * 13, y - 61, '#cda77a', 6)
              for (let j = 0; j < 13; j++) oval(31 + i * 13 + j * 3, y + 65 - j * 10, 4, 3, '#626344')
            }
            break
          case 'rose':
            for (let i = 0; i < 5; i++) {
              tuffSlope(465 + i * 28, y - 43 + i * 20, 96 - i * 4, 70 + int(34), true)
            }
            break
          case 'chimneys':
            tuffSlope(79, y + 14, 108, 32)
            for (const [x, dy] of [[87,-44],[146,-32],[72,19],[123,41],[169,61]]) {
              chimney(x, y + dy, true, x === 123 || x === 87)
            }
            break
          case 'uchisar': uchisar(y); break
          case 'duden': duden(y); break
          case 'palm': {
            const row = y + 187
            const shore = width - shoreWidth('city', toSeconds(d - 187), true)
            line(300, row, shore + 14, row + 28, '#27394c', 10)
            line(300, row, shore + 14, row + 28, '#e5b574', 2)
            palm(y)
            break
          }
          case 'strand':
            art.ferry(377, y + 54)
            for (let i = 0; i < 13; i++) {
              const row = y + i * 9 - 54
              const x = width - shoreWidth('reef', toSeconds(top - row), true) + 8
              oval(x + 2, row + 2, 4, 3, shadow)
              oval(x, row, 4, 3, i % 3 ? '#bd735b' : '#e4cd94')
            }
            break
          case 'olive': grove(74, y - 35); break
          case 'orchard': grove(469, y - 35, true); break
          case 'jerashGate':
            at(142, y, () => {
              art.block(-66, -50, 132, 98)
              for (const x of [-46, 0, 46]) {
                art.arch(x, 48, x ? 9 : 18, x ? 32 : 62)
                for (const dx of [-16, 14]) art.block(x + dx, -43, 5, 91)
              }
              art.poly(stone, -31,-50, 0,-73, 31,-50)
              box(-71, 48, 143, 5, stone)
            })
            break
          case 'khalifa': at(155, y + 135, art.khalifa); lights.push({ x: 155, y: y - 176 }); break
          case 'museum': at(141, y, art.museum); break
          case 'marina':
            for (let i = 0; i < 5; i++) {
              box(129, y - 79 + i * 38, 79, 4, stone)
              for (let j = 0; j < 4; j++) {
                oval(153 + j * 13, y - 65 + i * 38, 4, 10, '#d2d3c5')
                box(151 + j * 13, y - 69 + i * 38, 4, 8, '#4d7082')
              }
            }
            break
          case 'reeds':
            for (let i = 0; i < 240; i++) {
              const dy = int(148) - 74
              const x = width - shoreWidth('lake', toSeconds(d - dy), true) - int(38)
              line(x, y + dy, x + int(6) - 2, y + dy - 5 - int(12), int(2) ? '#9b9158' : '#686d48')
            }
            break
          default: art[site](y)
        }
      }
    },
  }
}

export const regionalRoutes = {
  valley: regionalRoute('valley', 2251), reef: regionalRoute('reef', 4717),
  hills: regionalRoute('hills', 6311), city: regionalRoute('city', 8461),
  lake: regionalRoute('lake', 9277),
}
