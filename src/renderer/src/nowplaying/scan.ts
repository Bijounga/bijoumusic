import { css } from './color'
import type { Live } from './live'
import { bpmText, clock } from './song'

interface Box {
  /** Where it is and how big, and where it's heading. */
  place: [number, number]
  size: [number, number]
  toPlace: [number, number]
  toSize: [number, number]
  id: number
}

const BOXES = 15
const SANS = '"Segoe UI",Inter,system-ui,sans-serif'
const MONO = 'Consolas,Menlo,monospace'

/** Scan's drawn layer: numbered boxes that ease from one busy spot of the cover to the next, joined
 *  by thin lines, with the title printed on the paper. */
export class ScanLayer {
  /** Where the cover lies: middle x, middle y, half its size. The shader needs it too. */
  at: [number, number, number] = [0, 0, 0.33]
  private boxes: Box[] = []
  private song = -1
  private beats = -1
  private count = 4100

  private send(box: Box, far: boolean, live: Live, shape: number): void {
    const { spots } = live.song
    const spot = spots[Math.floor(Math.random() * spots.length)] ?? [0, 0]
    box.toPlace = far
      ? [(Math.random() - 0.35) * shape * 0.8, (Math.random() - 0.5) * 0.86]
      : [this.at[0] + spot[0] * this.at[2], this.at[1] + spot[1] * this.at[2]]
    box.toSize = [0.018 + Math.random() ** 2 * 0.13, 0.016 + Math.random() ** 2 * 0.1]
    box.id = ++this.count
  }

  draw(canvas: HTMLCanvasElement, live: Live, w: number, h: number, steps: number): void {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const { song, kick } = live
    const x = canvas.getContext('2d')!
    const shape = w / h
    const half = 0.345
    const narrow = shape < 1.25
    this.at = [narrow ? 0 : Math.max(-shape * 0.5 + half + 0.2, -0.3), -0.035, narrow ? 0.3 : half]
    const X = (v: number): number => (v / shape + 0.5) * w
    const Y = (v: number): number => (0.5 - v) * h
    x.clearRect(0, 0, w, h)

    if (this.song !== song.id) {
      this.song = song.id
      this.boxes = Array.from({ length: BOXES }, (_, i) => {
        const box: Box = { place: [0, 0], size: [0, 0], toPlace: [0, 0], toSize: [0, 0], id: 0 }
        this.send(box, i % 5 === 4, live, shape)
        box.place = [...box.toPlace]
        box.size = [...box.toSize]
        return box
      })
    }
    // A third of them jump on each beat, taking turns.
    if (this.beats !== live.bc) {
      this.beats = live.bc
      for (let i = 0; i < 5; i++) {
        const k = (live.bc * 7 + i * 4) % BOXES
        this.send(this.boxes[k], k % 5 === 4, live, shape)
      }
    }
    const ease = 1 - Math.exp((-steps / 60) * 9)
    for (const box of this.boxes) {
      for (const i of [0, 1]) {
        box.place[i] += (box.toPlace[i] - box.place[i]) * ease
        box.size[i] += (box.toSize[i] - box.size[i]) * ease
      }
    }

    const dark = '#17161c'
    const second = song.palette.second
    const hot = css([0.52, Math.max(0.17, second[1]), second[2]])
    const u = h / 720
    x.lineWidth = Math.max(1, 1.2 * u)
    x.strokeStyle = dark
    x.globalAlpha = 0.62
    x.beginPath()
    this.boxes.forEach(({ place }, i) => {
      if (i % 6) x.lineTo(X(place[0]), Y(place[1]))
      else x.moveTo(X(place[0]), Y(place[1]))
    })
    x.stroke()
    x.globalAlpha = 1
    x.font = `600 ${11.5 * u}px ${MONO}`
    x.textBaseline = 'middle'
    this.boxes.forEach((box, i) => {
      const W = box.size[0] * (1 + 0.25 * kick) * h
      const H = box.size[1] * (1 + 0.25 * kick) * h
      const a = X(box.place[0])
      const b = Y(box.place[1])
      const color = i % 3 ? dark : hot
      x.strokeStyle = color
      x.lineWidth = Math.max(1, (i % 3 ? 1.2 : 2) * u)
      x.strokeRect(a - W, b - H, W * 2, H * 2)
      x.globalAlpha = 0.45
      x.beginPath()
      x.moveTo(a - W, b - H)
      x.lineTo(a + W, b + H)
      x.moveTo(a + W, b - H)
      x.lineTo(a - W, b + H)
      x.stroke()
      x.globalAlpha = 1
      const id = String(box.id)
      x.fillStyle = color
      x.fillRect(a + W + 2 * u, b - H, x.measureText(id).width + 7 * u, 15 * u)
      x.fillStyle = '#fff'
      x.fillText(id, a + W + 5.5 * u, b - H + 8 * u)
    })

    // The title, printed on the paper.
    x.textBaseline = 'alphabetic'
    const print = (text: string, weight: number, size: number, family: string, X0: number, Y0: number, color: string): void => {
      if (!text) return
      x.font = `${weight} ${size}px ${family}`
      x.fillStyle = '#f7f5f2'
      x.fillRect(X0 - 5 * u, Y0 - size * 0.86, x.measureText(text).width + 10 * u, size * 1.12)
      x.fillStyle = color
      x.fillText(text, X0, Y0)
    }
    let size = 44 * u
    x.font = `800 ${size}px ${SANS}`
    const wide = x.measureText(song.title).width
    if (wide > w - 120 * u) size *= (w - 120 * u) / wide
    print(song.title, 800, size, SANS, 26 * u, 50 * u, dark)
    print(song.sub, 600, 17 * u, SANS, 27 * u, 77 * u, hot)
    const facts = [`${clock(live.time)} / ${clock(song.duration)}`, song.bpm ? bpmText(song.bpm) : '', ...song.tags.slice(0, 3)]
    print(facts.filter(Boolean).join('   '), 600, 15 * u, MONO, 27 * u, h - 20 * u, dark)
  }
}
