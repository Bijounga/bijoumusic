import { clamp, smooth, toLch, toRgb } from './color'
import type { Live } from './live'

/** 42 x 42 balls. */
export const SIDE = 42
export const BALLS = SIDE * SIDE

const COVER = 0
const TITLE = 1
const DISC = 2
const FONT = '900 $px "Arial Rounded MT Bold","Arial Black","Segoe UI Black",sans-serif'

/** Marbles: every ball has a place to be, and springs towards it. New places every 16 beats: the
 *  cover, the title, a spinning disc. */
export class MarbleField {
  /** Four numbers per ball: where it is (x, y) and where it was. */
  readonly spots = new Float32Array(BALLS * 4)
  /** One color per ball, from the cover. */
  readonly colors = new Uint8Array(BALLS * 4)
  /** Set when `colors` changed and must be sent to the graphics card again. */
  colorsChanged = false
  /** Seconds since the last new places. */
  age = 9
  radius = 0.01
  /** 1 while the title shows, easing. */
  lift = 0

  private readonly speed = new Float32Array(BALLS * 2)
  private readonly goal = new Float32Array(BALLS * 2)
  /** Balls the title has no use for; they dance along the floor. */
  private readonly spare = new Uint8Array(BALLS)
  private readonly luck = Float32Array.from({ length: BALLS }, () => Math.random())
  private shape = COVER
  private song = -1
  private part = -1
  private width = 0
  private beats = 0
  private spin = 0
  private hit: [number, number, number] | null = null

  /** Once per frame: new places when it's time, and the push of a new beat. */
  begin(live: Live, aspect: number): void {
    const part = Math.floor(live.sn / 2)
    const width = Math.round(aspect * 50)
    const newSong = this.song !== live.song.id
    const newPart = this.part !== part
    if (newSong || newPart || this.width !== width) {
      this.song = live.song.id
      this.part = part
      this.width = width
      this.shape = part % 3
      this.assign(live, aspect)
      if (newSong) this.scatter(live, aspect)
      else if (newPart) this.burst()
    }
    this.hit = null
    if (this.beats !== live.bc) {
      this.beats = live.bc
      const title = this.shape === TITLE
      this.hit = [
        (Math.random() - 0.5) * (title ? aspect * 0.7 : 0.6),
        (Math.random() - 0.5) * (title ? 0.3 : 0.6),
        0.55 + 0.5 * live.bass
      ]
    }
  }

  /** One 60th of a second. */
  step(live: Live, aspect: number, first: boolean): void {
    const { spots: d, speed: v, goal, spare, luck, shape } = this
    const dt = 1 / 60
    const sound = (at: number): number => live.sound[clamp(Math.floor(at * 255), 0, 255)] / 255
    this.age += dt
    this.spin += dt * 0.45 * (live.calm ? 0.3 : 1) * (0.6 + live.mid)
    this.lift += ((shape === TITLE ? 1 : 0) - this.lift) * 0.06
    const ramp = smooth(0.25, 1.5, this.age)
    const pull = 5 + 58 * ramp * ramp
    const drag = 1 + 9.5 * ramp
    const swirl = 7 * Math.exp(-this.age * 1.5)
    const hit = first && !live.calm ? this.hit : null
    const edgeX = aspect / 2 - this.radius
    const edgeY = 0.5 - this.radius
    for (let i = 0; i < BALLS; i++) {
      const a = i * 4
      const b = i * 2
      let x = d[a]
      let y = d[a + 1]
      let tx = goal[b]
      let ty = goal[b + 1]
      d[a + 2] = x
      d[a + 3] = y
      if (shape === DISC) {
        // For the disc the goal is a distance and an angle.
        const r = tx * (1 + 0.24 * sound(0.04 + (tx - 0.09) * 2.1) + 0.05 * live.kick)
        const angle = ty + this.spin
        tx = Math.cos(angle) * r
        ty = Math.sin(angle) * r
      } else if (spare[i]) ty += 0.17 * sound(0.03 + Math.abs(tx / aspect) * 1.7) * luck[i]
      else if (shape === COVER) ty += 0.02 * (sound(0.04 + (tx + 0.45) * 0.8) - 0.2)
      else ty += 0.03 * (sound(0.04 + (tx / aspect + 0.5) * 0.8) - 0.2)

      const ex = tx - x
      const ey = ty - y
      const ax = ex * pull - v[b] * drag - ey * swirl
      const ay = ey * pull - v[b + 1] * drag + ex * swirl
      if (hit) {
        const hx = x - hit[0]
        const hy = y - hit[1]
        const r = Math.hypot(hx, hy) + 0.004
        const push = hit[2] * Math.exp((-r * r) / 0.016)
        v[b] += (hx / r) * push
        v[b + 1] += (hy / r) * push
      }
      v[b] += ax * dt
      v[b + 1] += ay * dt
      x += v[b] * dt
      y += v[b + 1] * dt
      if (x > edgeX || x < -edgeX) {
        x = clamp(x, -edgeX, edgeX)
        v[b] *= -0.35
      }
      if (y > edgeY || y < -edgeY) {
        y = clamp(y, -edgeY, edgeY)
        v[b + 1] *= -0.35
      }
      d[a] = x
      d[a + 1] = y
    }
  }

  private scatter(live: Live, aspect: number): void {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIDE
    const x = canvas.getContext('2d', { willReadFrequently: true })!
    x.imageSmoothingQuality = 'high'
    x.drawImage(live.song.cover, 0, 0, SIDE, SIDE)
    const p = x.getImageData(0, 0, SIDE, SIDE).data
    for (let i = 0; i < BALLS; i++) {
      const [l, c, h] = toLch(p[i * 4], p[i * 4 + 1], p[i * 4 + 2])
      const color = toRgb([Math.max(0.3, l), c * 1.25, h])
      for (let k = 0; k < 3; k++) this.colors[i * 4 + k] = color[k] * 255
      this.colors[i * 4 + 3] = 255
      const angle = this.luck[i] * 6.283
      const r = 0.5 + Math.random() * 0.6
      this.spots[i * 4] = this.spots[i * 4 + 2] = Math.cos(angle) * r * aspect * 0.6
      this.spots[i * 4 + 1] = this.spots[i * 4 + 3] = Math.sin(angle) * r * 0.6
    }
    this.colorsChanged = true
    this.age = 0.35
  }

  private burst(): void {
    this.age = 0
    for (let i = 0; i < BALLS; i++) {
      const x = this.spots[i * 4]
      const y = this.spots[i * 4 + 1]
      const r = Math.hypot(x, y) + 0.03
      const push = 1.1 + Math.random() * 1.9
      this.speed[i * 2] += (x / r) * push * 1.35 + (Math.random() - 0.5) * 0.7
      this.speed[i * 2 + 1] += (y / r) * push + (Math.random() - 0.5) * 0.7
    }
  }

  private assign(live: Live, aspect: number): void {
    const { goal } = this
    const k = Math.min(1, aspect / 1.05)
    this.spare.fill(0)
    if (this.shape === COVER) {
      const gap = (0.86 / SIDE) * k
      this.radius = gap * 0.51
      for (let i = 0; i < BALLS; i++) {
        const row = Math.floor(i / SIDE)
        goal[i * 2] = ((i % SIDE) - (SIDE - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * gap
        goal[i * 2 + 1] = ((SIDE - 1) / 2 - row) * gap - 0.01
      }
      return
    }
    if (this.shape === DISC) {
      this.radius = 0.0098 * k
      for (let i = 0; i < BALLS; i++) {
        goal[i * 2] = (0.095 + 0.33 * Math.sqrt((i + 0.5) / BALLS)) * k
        goal[i * 2 + 1] = i * 2.399963
      }
      return
    }

    // The title: find the ball size that uses up (nearly) all of them.
    const { inside, share } = titleMask(live.song.title, aspect)
    let gap = Math.sqrt((share * aspect) / (BALLS * 0.86) / 0.866)
    let places: [number, number][] = []
    for (let n = 0; n < 30; n++) {
      places = []
      let row = 0
      for (let y = 0.48; y > -0.4; y -= gap * 0.866, row++) {
        for (let x = -aspect / 2 + (row % 2 ? gap / 2 : 0); x < aspect / 2; x += gap) if (inside(x, y)) places.push([x, y])
      }
      if (places.length <= BALLS) break
      gap *= 1.02
    }
    places.length = Math.min(places.length, BALLS)
    this.radius = Math.min(gap * 0.5, 0.013)
    // Nearby balls go to nearby places; what is left over dances along the floor.
    const order = Array.from({ length: BALLS }, (_, i) => i).sort(
      (i, j) => (i % SIDE) - (j % SIDE) + (Math.sin(i * 12.9) - Math.sin(j * 12.9)) * 6
    )
    places.sort((p, q) => p[0] - q[0])
    const rest = BALLS - places.length
    const every = BALLS / Math.max(1, rest)
    let nextPlace = 0
    let nextSpare = 0
    order.forEach((ball, i) => {
      if (nextPlace >= places.length || (nextSpare < rest && i >= nextSpare * every)) {
        goal[ball * 2] = ((nextSpare + 0.5) / rest - 0.5) * aspect * 0.94
        goal[ball * 2 + 1] = -0.455
        this.spare[ball] = 1
        nextSpare++
      } else {
        ;[goal[ball * 2], goal[ball * 2 + 1]] = places[nextPlace++]
      }
    })
  }
}

/** Draws the title off screen, to know which spots are inside its letters. */
function titleMask(title: string, aspect: number): { inside: (x: number, y: number) => boolean; share: number } {
  const canvas = document.createElement('canvas')
  const W = (canvas.width = 960)
  const H = (canvas.height = Math.max(1, Math.round(960 / aspect)))
  const x = canvas.getContext('2d', { willReadFrequently: true })!
  const lines = titleLines(title.toUpperCase())
  const tall = (H * 0.3) / (lines.length > 2 ? 1.7 : lines.length > 1 ? 1.25 : 1)
  x.font = FONT.replace('$', '100')
  const widest = Math.max(1, ...lines.map((line) => x.measureText(line).width))
  const size = Math.min((100 * W * 0.86) / widest, (H * 0.62) / lines.length)
  x.font = FONT.replace('$', String(size))
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  // Long titles come out low and wide, so stretch them up a little.
  const stretch = clamp(tall / (size * 0.74), 1, 2.1)
  lines.forEach((line, i) => {
    x.save()
    x.translate(W / 2, H * 0.47 + (i - (lines.length - 1) / 2) * size * stretch * 0.98)
    x.scale(1, stretch)
    x.fillText(line, 0, 0)
    x.restore()
  })
  const alpha = x.getImageData(0, 0, W, H).data
  let area = 0
  for (let i = 3; i < alpha.length; i += 4) if (alpha[i] > 120) area++
  return {
    share: Math.max(0.002, area / (W * H)),
    inside: (X, Y) => {
      const i = Math.round((X / aspect + 0.5) * W)
      const j = Math.round((0.5 - Y) * H)
      return i >= 0 && j >= 0 && i < W && j < H && alpha[(j * W + i) * 4 + 3] > 120
    }
  }
}

function titleLines(title: string): string[] {
  const words = title.split(' ')
  if (title.length <= 8 || words.length < 2) return [title]
  // As many lines as keep them short, split where the longest line comes out shortest.
  const most = Math.min(words.length, title.length > 28 ? 4 : title.length > 17 ? 3 : 2)
  let limit = Math.ceil(title.length / most)
  for (;;) {
    const lines = ['']
    for (const word of words) {
      const longer = `${lines[lines.length - 1]} ${word}`.trim()
      if (longer.length <= limit || !lines[lines.length - 1]) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    if (lines.length <= most) return lines
    limit++
  }
}
