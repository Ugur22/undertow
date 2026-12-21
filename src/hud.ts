import type { Stage } from './campaign'

// IBM Plex Mono advances .6 em per character, so the panel can be sized without a canvas.
const labelSize = 13
export function phasePanel(stage: Stage, overdrive: boolean, lives: number) {
  const text = (overdrive ? 'III · ' : 'II · ') + stage.special.toUpperCase() + (overdrive ? ' · OVERDRIVE' : '')
  const width = Math.max(224, Math.ceil(text.length * labelSize * .6) + 16)
  // The spare-life counter ends at 184; a wide panel makes room for it.
  return { text, width, x: Math.max(300, lives ? 190 + width / 2 : 0) }
}
