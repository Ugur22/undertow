import { bossArrival, scrollSpeed, vertical, viewHeight, viewWidth } from '../combat'
import type { Stage } from '../campaign'
import { loadCappadocia } from './cappadocia'
import { drawLandscape } from '../ocean'

export function preview(stage: Stage) {
  const canvas = document.createElement('canvas')
  canvas.width = viewWidth
  canvas.height = viewHeight
  canvas.style.cssText = 'display:block;width:100%;image-rendering:pixelated'
  const time = document.createElement('input')
  time.type = 'range'
  time.min = '0'
  time.max = String(bossArrival(stage.terrain) + 60)
  time.step = '0.01'
  time.value = location.hash.slice(1) || '0'
  time.setAttribute('aria-label', 'Mission time')
  time.style.width = '100%'
  const label = document.createElement('output')
  const play = document.createElement('button')
  play.textContent = 'Play'
  play.style.cssText = 'min-width:6em;margin-right:1em'
  const panel = document.createElement('section')
  panel.style.cssText = 'position:fixed;inset:0;z-index:9999;overflow:auto;background:#071327;color:#fff;padding:2vh max(2vw, (100vw - 100vh) / 2);font:16px monospace'
  panel.append(canvas, time, play, label)
  document.body.append(panel)

  let last = 0
  let frame = 0
  function draw() {
    const t = time.valueAsNumber
    const site = drawLandscape(canvas.getContext('2d')!, t * scrollSpeed * vertical, t, stage.terrain)
    label.textContent = t.toFixed(2) + ' s · ' + (site ?? (t >= bossArrival(stage.terrain) ? stage.boss : stage.place))
  }
  function pause() {
    cancelAnimationFrame(frame)
    frame = 0
    play.textContent = 'Play'
  }
  let position = time.valueAsNumber
  function advance(now: number) {
    position += Math.min(.1, Math.max(0, now - last) / 1000)
    last = now
    time.valueAsNumber = position
    draw()
    if (position >= Number(time.max)) pause()
    else frame = requestAnimationFrame(advance)
  }
  play.onclick = () => {
    if (frame) return pause()
    if (time.value === time.max) position = 0
    play.textContent = 'Pause'
    last = performance.now()
    frame = requestAnimationFrame(advance)
  }
  time.oninput = () => {
    position = time.valueAsNumber
    draw()
  }
  window.onhashchange = () => {
    time.value = location.hash.slice(1) || '0'
    position = time.valueAsNumber
    draw()
  }
  draw()
  if (stage.terrain === 'valley') void loadCappadocia().then(draw)
}
