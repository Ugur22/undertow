import { stops, type Region } from './regionalPlans'

type Site = typeof stops[Region][number][1]
type Plot = readonly [x: number, left: number, right: number, back: number, front: number]

// Reserve the projected footprint, including upper storeys and tree crowns.
// A house behind a terrace can approach its edge without emerging through it.
const plots: Partial<Record<Site, Plot>> = {
  hadrian: [465, 136, 142, 101, 97], yivli: [476, 77, 116, 129, 93],
  hidirlik: [492, 84, 93, 88, 88], aspendos: [463, 150, 167, 122, 131],
  romanTheatre: [156, 145, 146, 131, 132], citadel: [456, 159, 160, 131, 157],
  umayyad: [137, 131, 133, 122, 132], abdullah: [451, 121, 124, 148, 113],
  jerashGate: [142, 92, 93, 96, 80], jerash: [145, 139, 139, 134, 96],
  cardo: [145, 77, 78, 244, 228],
}

export function precincts(region: Region, speed: number, focal: number) {
  const bounds = stops[region].flatMap(([time, site]) => {
    const plot = plots[site]
    if (!plot) return []
    const [x, left, right, back, front] = plot
    const d = Math.round(time * speed) + focal
    return [{ left: x - left, right: x + right, near: d - front, far: d + back }]
  })
  return {
    occupied(x: number, distance: number, w: number, above: number, below: number) {
      return bounds.some(b => x + w > b.left && x < b.right && distance + above > b.near && distance - below < b.far)
    },
    roadX(x: number, distance: number) {
      for (const b of bounds) {
        const gap = Math.max(0, distance - b.far, b.near - distance)
        if (gap >= 135) continue
        const target = b.left < 200 ? Math.max(x, b.right + 20) : Math.min(x, b.left - 20)
        const u = 1 - gap / 135
        x += (target - x) * u * u * (3 - 2 * u)
      }
      return Math.round(x)
    },
  }
}
