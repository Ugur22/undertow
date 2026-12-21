import type { Stage } from '../campaign'

export type Region = Exclude<Stage['terrain'], 'strait'>

// Each stop meets the same focal line as Istanbul. Sites are compressed
// into the existing mission duration so the encounter schedule stays intact.
export const stops = {
  valley: [
    [0, 'launch', 'Göreme · Balloon fields'], [13, 'goreme', 'Göreme · Cave village'],
    [29, 'uchisar', 'Uçhisar Castle'], [47, 'dovecotes', 'Pigeon Valley'],
    [68, 'vineyard', 'Valley vineyards'], [88, 'rose', 'Rose Valley'],
    [104, 'chimneys', 'Paşabağ · Fairy chimneys'],
  ],
  reef: [
    [0, 'hadrian', 'Kaleiçi · Hadrian’s Gate'], [14, 'yivli', 'Kaleiçi · Yivli Minare'],
    [29, 'harbour', 'Kaleiçi · Old Harbour'], [44, 'hidirlik', 'Hıdırlık Tower'],
    [61, 'duden', 'Lower Düden Falls'], [82, 'strand', 'Lara Beach'],
    [111, 'aspendos', 'Aspendos · Roman Theatre'],
  ],
  hills: [
    [0, 'romanTheatre', 'Amman · Roman Theatre'], [16, 'citadel', 'Citadel · Temple of Hercules'],
    [30, 'umayyad', 'Amman · Umayyad Palace'], [52, 'abdullah', 'King Abdullah I Mosque'],
    [82, 'olive', 'Highland olive terraces'], [112, 'jerashGate', 'Jerash · Hadrian’s Arch'],
    [126, 'jerash', 'Jerash · Oval Plaza'], [133, 'cardo', 'Jerash · Cardo Maximus'],
  ],
  city: [
    [0, 'frame', 'Dubai Frame'], [17, 'museum', 'Museum of the Future'],
    [33, 'twins', 'Emirates Towers'], [51, 'khalifa', 'Downtown · Burj Khalifa'],
    [74, 'hotel', 'Burj Al Arab'], [98, 'palm', 'Palm Jumeirah'],
    [127, 'marina', 'Dubai Marina'], [152, 'wheel', 'Bluewaters · Ain Dubai'],
  ],
  lake: [
    [0, 'hosap', 'Hoşap Castle'], [25, 'highlands', 'Armenian Highlands'],
    [48, 'fortress', 'Van Fortress · Tušpa'], [68, 'eastShore', 'Lake Van · Eastern shore'],
    [91, 'reeds', 'Lake Van · Reed beds'], [116, 'orchard', 'Gevaş · Orchards'],
    [145, 'akdamar', 'Akdamar · Holy Cross'],
  ],
} as const satisfies Record<Region, readonly (readonly [number, string, string])[]>

export function regionalCaption(region: Region, seconds: number) {
  return stops[region].find(([at]) => seconds >= at - 1.6 && seconds < at + 3.2)?.[2]
}

// Seconds and shoreline widths from the left and right edges. Widths can
// overlap for an inland leg. All three water routes finish out over water.
const banks = {
  reef: [[-8,0,281], [2,0,298], [14,0,230], [22,0,118], [30,0,78], [44,0,218], [61,93,14], [82,0,101], [96,0,310], [106,0,625], [115,0,625], [125,0,0]],
  city: [[-8,310,325], [25,342,296], [52,340,312], [66,50,132], [76,0,138], [91,0,50], [98,0,34], [108,0,110], [125,183,168], [138,68,153], [153,0,85], [163,0,0]],
  lake: [[-8,345,295], [14,315,325], [29,155,460], [48,0,270], [67,0,157], [88,0,105], [105,0,158], [116,0,202], [131,0,53], [140,0,0]],
} as const

export function shoreWidth(region: keyof typeof banks, t: number, right: boolean) {
  const profile = banks[region], col = right ? 2 : 1
  const i = profile.findIndex(([at]) => at > t)
  if (i < 0) return 0
  if (i === 0) return profile[0][col]
  const a = profile[i - 1], b = profile[i]
  const u = (t - a[0]) / (b[0] - a[0])
  const w = a[col] + (b[col] - a[col]) * u * u * (3 - 2 * u)
  const bend = Math.sin(t * .49) * 14 + Math.cos(t * 1.8) * 4
  return Math.max(0, Math.round(w + Math.min(w / 36, 1) * bend))
}
