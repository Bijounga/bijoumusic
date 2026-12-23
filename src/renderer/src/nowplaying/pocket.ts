import { clamp } from './color'
import type { Live } from './live'
import { bpmText, clock } from './song'

type Cell = [number, number]

const COLS = 26
const ROWS = 9
const START: Cell[] = [
  [6, 4],
  [5, 4],
  [4, 4]
]
const STEPS: Cell[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1]
]
// Which dots turn black first, so a photo reads as four grays.
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

const same = (a: Cell, b: Cell): boolean => a[0] === b[0] && a[1] === b[1]

/** Pocket's screen: what's playing on top, and a snake below it that moves on the beat and eats
 *  notes. Black and white; the shader gives it the look of an old handheld's display. */
export class PocketScreen {
  private body: Cell[] = [...START]
  private food: Cell = [17, 4]
  private step = -1
  private eaten = 0

  private free([a, b]: Cell, skipTail = 1): boolean {
    if (a < 0 || b < 0 || a >= COLS || b >= ROWS) return false
    return !this.body.slice(0, this.body.length - skipTail).some((cell) => same(cell, [a, b]))
  }

  /** One step along the shortest way to the note. */
  private move(): void {
    const head = this.body[0]
    const from = new Map<string, Cell | null>([[head.join(), null]])
    const queue: Cell[] = [head]
    let end: Cell | null = null
    while (queue.length > 0 && !end) {
      const cell = queue.shift()!
      for (const [a, b] of STEPS) {
        const next: Cell = [cell[0] + a, cell[1] + b]
        if (from.has(next.join()) || !this.free(next)) continue
        from.set(next.join(), cell)
        if (same(next, this.food)) {
          end = next
          break
        }
        queue.push(next)
      }
    }
    let next: Cell | undefined
    if (end) {
      next = end
      while (from.get(next.join()) !== head) next = from.get(next.join())!
    } else {
      next = STEPS.map(([a, b]): Cell => [head[0] + a, head[1] + b]).find((cell) => this.free(cell))
    }
    if (!next) {
      this.body = [...START]
      return
    }
    this.body.unshift(next)
    if (!same(next, this.food)) {
      this.body.pop()
      return
    }
    this.eaten++
    if (this.body.length > 34) this.body.length = 6
    do this.food = [1 + Math.floor(Math.random() * (COLS - 2)), 1 + Math.floor(Math.random() * (ROWS - 2))]
    while (!this.free(this.food, 0))
  }

  draw(canvas: HTMLCanvasElement, live: Live): void {
    const { song, sound, time } = live
    const W = (canvas.width = 232)
    const H = (canvas.height = 174)
    const x = canvas.getContext('2d', { willReadFrequently: true })!
    // Two steps a beat, but never a rush of them after a jump in the song.
    const step = Math.floor(time / (song.bpm ? 30 / song.bpm : 0.25))
    if (step !== this.step) {
      const moves = clamp(step - this.step, 0, this.step < 0 ? 0 : 2)
      this.step = step
      for (let i = 0; i < moves; i++) this.move()
    }

    x.fillStyle = '#fff'
    x.fillRect(0, 0, W, H)
    x.fillStyle = x.strokeStyle = '#000'
    x.textBaseline = 'alphabetic'
    const font = (size: number): void => {
      x.font = `700 ${size}px Consolas,Menlo,"Courier New",monospace`
    }

    // Top line: how strong the sound is as signal bars, the time, what is left of the song as battery.
    const strength = Math.max(live.bass, live.mid, live.high) * 4.6
    for (let i = 0; i < 4; i++) {
      const bar = strength > i + 0.4 ? 3 + i * 2 : 1
      x.fillRect(5 + i * 5, 13 - bar, 3, bar)
    }
    font(11)
    x.fillText('♫', 29, 13)
    x.textAlign = 'right'
    x.fillText(clock(time), W - 30, 13)
    x.textAlign = 'left'
    x.lineWidth = 1
    x.strokeRect(W - 26.5, 4.5, 20, 8)
    x.fillRect(W - 6, 7, 2, 4)
    x.fillRect(W - 25, 6, Math.floor(clamp(17 * (1 - time / song.duration), 1, 17)), 5)
    x.fillRect(4, 17, W - 8, 1)

    // The cover, laid down as a dot pattern.
    const z = 50
    x.drawImage(song.cover, 5, 22, z, z)
    const dots = x.getImageData(5, 22, z, z)
    const [dark, light] = song.tones
    for (let j = 0; j < z; j++) {
      for (let i = 0; i < z; i++) {
        const n = (j * z + i) * 4
        const gray = (dots.data[n] * 0.3 + dots.data[n + 1] * 0.59 + dots.data[n + 2] * 0.11) / 255
        const on = clamp((gray - dark) / (light - dark)) > (DITHER[(j % 4) * 4 + (i % 4)] + 0.5) / 16
        dots.data[n] = dots.data[n + 1] = dots.data[n + 2] = on ? 255 : 0
      }
    }
    x.putImageData(dots, 5, 22)
    x.strokeRect(4.5, 21.5, z + 1, z + 1)

    font(13)
    x.fillText('NOW PLAYING', 61, 33)
    x.fillRect(61, 36, 82, 1)
    font(12)
    const room = W - 67
    const wide = x.measureText(song.title).width
    x.save()
    x.beginPath()
    x.rect(61, 38, room, 14)
    x.clip()
    if (wide > room) {
      const loop = wide + 30
      const shift = (time * 22) % loop
      x.fillText(song.title, 61 - shift, 49)
      x.fillText(song.title, 61 - shift + loop, 49)
    } else x.fillText(song.title, 61, 49)
    x.restore()
    font(11)
    let sub = song.sub
    while (sub.length > 1 && x.measureText(sub).width > room) sub = sub.slice(0, -1)
    x.fillText(sub, 61, 61)
    for (let i = 0; i < 41; i++) {
      const v = Math.max(1, Math.floor((sound[8 + i * 5] / 255) * 10))
      x.fillRect(61 + i * 4, 74 - v, 3, v)
    }

    // The game.
    const X0 = 11
    const Y0 = 81
    const q = 8
    x.strokeRect(X0 - 2.5, Y0 - 2.5, COLS * q + 4, ROWS * q + 4)
    this.body.forEach(([a, b], i) => {
      if (i) x.fillRect(X0 + a * q + 1, Y0 + b * q + 1, q - 1, q - 1)
      else x.fillRect(X0 + a * q, Y0 + b * q, q, q)
    })
    const [headX, headY] = this.body[0]
    x.fillStyle = '#fff'
    x.fillRect(X0 + headX * q + 2, Y0 + headY * q + 2, 2, 2)
    x.fillRect(X0 + headX * q + 5, Y0 + headY * q + 2, 2, 2)
    x.fillStyle = '#000'
    const foodX = X0 + this.food[0] * q
    const foodY = Y0 + this.food[1] * q + (live.kick > 0.5 ? -1 : 0)
    x.fillRect(foodX + 1, foodY + 5, 3, 2)
    x.fillRect(foodX + 3, foodY, 1, 6)
    x.fillRect(foodX + 3, foodY, 4, 2)

    font(12)
    x.fillText('MENU', 5, H - 5)
    x.textAlign = 'center'
    x.fillText(`♪ ${this.eaten}`, W / 2, H - 5)
    x.textAlign = 'right'
    x.fillText(song.bpm ? bpmText(song.bpm) : 'PLAY', W - 5, H - 5)
    x.textAlign = 'left'
  }
}
