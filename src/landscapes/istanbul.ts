// Times are when each subject reaches the focal line, 212 pixels above
// the bottom of the viewport. Shore profiles extend behind the opening jet.
export const focalOffset = 212
export const sites = [
  [0, 'Sultanahmet · Blue Mosque'],
  [6.4, 'Hagia Sophia'],
  [12.1, 'Topkapı Palace'],
  [16.5, 'Eminönü'],
  [20, 'Galata Bridge'],
  [24, 'Karaköy'],
  [28, 'Galata Tower'],
  [38, 'Dolmabahçe Palace'],
  [43.5, 'Şişli'],
  [51, 'Ortaköy'],
  [56.5, 'Bosphorus Bridge'],
  [62, 'Üsküdar'],
  [69, 'Maiden’s Tower'],
  [76, 'Kadıköy'],
  [80.5, 'Moda'],
  [84.5, 'Fenerbahçe Marina'],
] as const

export type Landmark = typeof sites[number][1]

export function caption(seconds: number) {
  for (let i = sites.length - 1; i >= 0; i--) {
    const [at, name] = sites[i]
    if (seconds >= at - 1.6) return seconds < at + 3.2 ? name : undefined
  }
}

export const districts = [
  [-6, 'Fatih'], [20, 'Beyoğlu'], [35, 'Dolmabahçe'], [45, 'Beşiktaş'],
  [59, 'Üsküdar'], [76, 'Kadıköy'],
] as const

// Seconds, European bank width, Asian bank width. The route turns toward
// the Asian shore after the suspension bridge. Both banks then fall away.
const profile = [
  [-6, 112, 57], [-2, 249, 51], [0, 261, 38], [3, 220, 62], [6, 255, 43], [8, 246, 38],
  [12, 248, 18], [13.5, 235, 37], [16, 121, 67], [20, 87, 103], [24, 148, 73],
  [29, 190, 85], [34, 145, 111], [38, 212, 71], [43, 158, 42],
  [46, 118, 84], [49, 158, 79], [50, 192, 76], [51, 196, 69], [53, 158, 75], [54, 115, 81],
  [56.5, 111, 112], [59, 72, 153], [60.5, 55, 204], [62, 44, 201], [65, 59, 155],
  [69, 22, 86], [73, 43, 157], [76, 12, 133], [78, 0, 91],
  [80.5, 0, 154], [83, 0, 86], [85, 0, 98],
]

export function coast(t: number, end: number, right: boolean) {
  if (t >= end) return 0
  const column = right ? 2 : 1
  const i = profile.findIndex(([at]) => at > t)
  const a = profile[i < 0 ? profile.length - 1 : Math.max(0, i - 1)]
  const b = i < 0 ? [end, 0, 0] : profile[i]
  const u = i === 0 ? 0 : (t - a[0]) / (b[0] - a[0])
  const w = a[column] + (b[column] - a[column]) * u * u * (3 - 2 * u)
  const bend = 6 * Math.sin(t * 2.2) + 2 * Math.sin(t * 6)
  return Math.round(w + Math.min(w / 40, 1) * bend)
}
