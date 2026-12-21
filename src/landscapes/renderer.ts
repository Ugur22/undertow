// Distances increase in the direction of flight. The bottom of the first
// viewport is distance zero. A section's first row is its farthest point.
export const sectionHeight = 512

export interface Surface {
  map: HTMLCanvasElement
  ripples: { x: number; y: number }[]
  lights: { x: number; y: number }[]
}

export interface Route {
  paint(ctx: CanvasRenderingContext2D, top: number, lights: Surface['lights']): void
  animate?(ctx: CanvasRenderingContext2D, time: number, scroll: number): void
  label(scroll: number): string | undefined
}

export function sectionCache<T>(build: (top: number) => Generator<void, T>) {
  const ready = new Map<number, T>()
  let pending: { index: number; work: Generator<void, T> } | undefined

  function prepare(index: number, visible: boolean) {
    if (ready.has(index)) return
    if (pending?.index !== index) pending = { index, work: build((index + 1) * sectionHeight) }
    do {
      const step = pending.work.next()
      if (step.done) {
        ready.set(index, step.value)
        pending = undefined
        break
      }
    } while (visible)
  }

  return (distance: number, height: number, draw: (section: T, offset: number) => void) => {
    const first = Math.floor(distance / sectionHeight)
    const last = Math.floor((distance + height - 1) / sectionHeight)
    for (const index of ready.keys()) {
      if (index < first - 1 || index > last + 1) ready.delete(index)
    }
    for (let index = first; index <= last; index++) {
      prepare(index, true)
      draw(ready.get(index)!, distance + height - (index + 1) * sectionHeight)
    }
    // Advance one batch of offscreen work per frame, including during the boss.
    prepare(last + 1, false)
  }
}
