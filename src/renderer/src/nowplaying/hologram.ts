import { clamp, smooth, type Role } from './color'
import { rgba, type Live } from './live'
import { NET, bpmText } from './song'

type Point = [number, number]

/** How many screen dots one hologram pixel covers. */
export const hologramPixel = (height: number): number => Math.max(2, Math.round(height / 215))

/** The Hologram's own little picture, drawn with lines on a tiny canvas; the shader then shows it
 *  through an old dithered display. It switches between a four-dimensional cube around the cover
 *  and a landscape in the cover's colors every 32 beats (or 16 seconds without a steady beat). */
export function drawHologram(canvas: HTMLCanvasElement, live: Live, w: number, h: number): void {
  const { song, sound, T: t } = live
  const pixel = hologramPixel(h)
  const W = Math.ceil(w / pixel)
  const H = Math.ceil(h / pixel)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const x = canvas.getContext('2d', { willReadFrequently: true })!
  const cx = W / 2
  const col = (role: Role, alpha = 1): string => rgba(live, role, alpha)

  x.globalCompositeOperation = 'source-over'
  x.fillStyle = '#000'
  x.fillRect(0, 0, W, H)
  x.globalCompositeOperation = 'lighter'
  x.lineWidth = 1.15
  x.lineJoin = 'round'
  const poly = (points: Point[], stroke: string | null, fill?: string | CanvasGradient): void => {
    x.beginPath()
    points.forEach(([a, b]) => x.lineTo(Math.round(a) + 0.5, Math.round(b) + 0.5))
    x.closePath()
    if (fill) {
      x.fillStyle = fill
      x.fill()
    }
    if (stroke) {
      x.strokeStyle = stroke
      x.stroke()
    }
  }
  const line = (a: number, b: number, c: number, d: number, stroke: string): void => {
    x.strokeStyle = stroke
    x.beginPath()
    x.moveTo(a, b)
    x.lineTo(c, d)
    x.stroke()
  }

  // Dust in the beam.
  x.fillStyle = col('main', 0.55)
  for (let i = 0; i < 54; i++) {
    const a = (i * 97.3) % W
    const b = (i * 53.7 + t * (2 + (i % 3))) % H
    x.fillRect(Math.floor(a), Math.floor(H - b), 1, 1)
  }
  const by = H * 0.735
  const ty = H * 0.405
  const u = H * 0.36
  const beam = x.createLinearGradient(0, by, 0, ty - u * 0.8)
  beam.addColorStop(0, col('main', 0.15 + 0.16 * live.bass))
  beam.addColorStop(1, col('main', 0))
  poly(
    [
      [cx - u * 0.72, by],
      [cx + u * 0.72, by],
      [cx + u * 1.02, ty - u * 0.8],
      [cx - u * 1.02, ty - u * 0.8]
    ],
    null,
    beam
  )

  // The projector table, with the spectrum and a ring that runs out on every beat.
  poly(
    [
      [cx - u * 0.86, by - 5],
      [cx + u * 0.86, by - 5],
      [cx + u * 1.12, by + H * 0.085],
      [cx - u * 1.12, by + H * 0.085]
    ],
    col('main'),
    col('main', 0.17)
  )
  poly(
    [
      [cx - u * 1.12, by + H * 0.085],
      [cx + u * 1.12, by + H * 0.085],
      [cx + u * 1.12, by + H * 0.12],
      [cx - u * 1.12, by + H * 0.12]
    ],
    col('main'),
    col('main', 0.3)
  )
  for (let i = 1; i < 16; i++) {
    const v = sound[Math.floor((i / 16) * 200)] / 255
    const X = -u * 0.8 + (u * 1.6 * i) / 16
    x.fillStyle = col('light', 0.8)
    x.fillRect(
      Math.round(cx + X * 1.12),
      Math.round(by + H * 0.07 - v * H * 0.055),
      3,
      Math.max(1, Math.round(v * H * 0.055))
    )
  }
  const reach = u * (0.2 + 0.78 * Math.min(1, live.kt * 1.15))
  x.strokeStyle = col('light', Math.exp(-live.kt * 2.6) * 0.9)
  x.beginPath()
  x.ellipse(cx, by + H * 0.036, reach, reach * 0.085, 0, 0, 7)
  x.stroke()

  const cover = (size: number, y: number): void => {
    const z = Math.round(size)
    const X = Math.round(cx - size / 2)
    const Y = Math.round(y + Math.sin(t * 0.8) * 2)
    x.globalCompositeOperation = 'source-over'
    x.drawImage(song.cover, X, Y, z, z)
    x.strokeStyle = col('light', 0.9)
    x.strokeRect(X - 0.5, Y - 0.5, z + 1, z + 1)
    x.globalCompositeOperation = 'lighter'
  }

  // The cover with a four-dimensional cube turning around it, always sized to fit its beam.
  const cube = (): void => {
    cover(u * (0.8 + 0.05 * live.kick), ty - (u * (0.8 + 0.05 * live.kick)) / 2)
    const turn = (v: number[], i: number, j: number, angle: number): void => {
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const p = v[i]
      v[i] = p * c - v[j] * s
      v[j] = p * s + v[j] * c
    }
    const corners: [number, number, number][] = []
    let far = 0
    for (let i = 0; i < 16; i++) {
      const v = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]
      turn(v, 0, 3, t * 0.62)
      turn(v, 1, 2, t * 0.47)
      turn(v, 0, 2, t * 0.36)
      const k = 1 / (3.4 - v[3])
      const m = k / (3.2 - v[2] * k * 1.4)
      corners.push([v[0] * m, v[1] * m, v[2] * k])
      far = Math.max(far, Math.hypot(v[0] * m, v[1] * m))
    }
    const scale = (u * (0.93 + 0.1 * live.bass + 0.04 * live.kick)) / far
    corners.forEach((v) => {
      v[0] = cx + v[0] * scale
      v[1] = ty + v[1] * scale
    })
    for (let i = 0; i < 16; i++) {
      for (let b = 0; b < 4; b++) {
        const j = i ^ (1 << b)
        if (j <= i) continue
        const near = clamp((corners[i][2] + corners[j][2]) * 0.9 + 0.5)
        line(corners[i][0], corners[i][1], corners[j][0], corners[j][1], col(b === 3 ? 'second' : 'main', 0.62 + 0.38 * near))
      }
    }
    x.fillStyle = col('light')
    corners.forEach((v) => x.fillRect(Math.round(v[0]) - 1, Math.round(v[1]) - 1, 3, 3))
  }

  // A landscape: a net in the cover's colors, pushed up by the sound. Four shapes and a comb of
  // single lines melt from one to the next every 8 beats (or 4 seconds).
  const hill = (): void => {
    x.globalCompositeOperation = 'lighten'
    const turn = t * 0.42
    const cs = Math.cos(turn)
    const sn = Math.sin(turn)
    const base = by + H * 0.012
    const at = live.time / (song.bpm ? (8 * 60) / song.bpm : 4)
    const n0 = Math.floor(at)
    const melt = smooth(0.6, 1, at - n0)
    const hump = (a: number, b: number, c: number, d: number, width: number): number =>
      Math.exp(-((a - c) ** 2 + (b - d) ** 2) / width)
    const shapes: ((a: number, b: number) => number)[] = [
      (a, b) => hump(a, b, 0, 0, 0.34),
      (a, b) => 0.92 * hump(a, b, -0.44, 0.12, 0.13) + 0.8 * hump(a, b, 0.42, -0.14, 0.15),
      (a, b) => 1.18 * hump(a, b, 0, 0, 0.085) + 0.24 * hump(a, b, 0, 0, 0.5),
      (a, b) => hump(a, b, 0, 0, 0.3),
      (a, b) => (0.5 + 0.42 * Math.cos(a * 5.2 - t * 1.4)) * hump(a, b, 0, 0, 0.75)
    ]
    const from = shapes[n0 % 5]
    const to = shapes[(n0 + 1) % 5]
    const cross = 1 - (n0 % 5 === 3 ? 1 - melt : n0 % 5 === 2 ? melt : 0)
    const height = 0.24 + 0.36 * live.bass + 0.24 * live.kick
    const points: [number, number, number, number][] = []
    for (let j = 0; j < NET; j++) {
      for (let i = 0; i < NET; i++) {
        const a = (i / (NET - 1)) * 2 - 1
        const b = (j / (NET - 1)) * 2 - 1
        const q = Math.hypot(a, b)
        const v = sound[Math.min(255, Math.floor(8 + q * 150))] / 255
        const edge = (1 - a ** 4) * (1 - b ** 4)
        const y =
          edge *
            ((from(a, b) * (1 - melt) + to(a, b) * melt) * height +
              0.16 * v * Math.cos(a * 5 + t * 0.9) * Math.cos(b * 5 - t * 0.7)) +
          0.022 * Math.sin(q * 8 - t * 3.2) * edge
        const X = a * cs - b * sn
        const Z = a * sn + b * cs
        const k = 1 + 0.1 * Z
        points.push([cx + X * u * 0.78 * k, base - H * 0.008 + Z * H * 0.064 * k - Math.max(-0.03, y) * H * 0.62, y, Z])
      }
    }
    const join = (a: number[], b: number[], alpha: number): void => {
      x.globalAlpha = alpha
      x.beginPath()
      x.moveTo(a[0], a[1])
      x.lineTo(b[0], b[1])
      x.stroke()
    }
    for (let j = 0; j < NET; j++) {
      for (let i = 0; i < NET; i++) {
        const n = j * NET + i
        const p = points[n]
        const alpha = 0.55 + 0.45 * clamp(p[2] * 1.6 + 0.25 * p[3])
        x.strokeStyle = song.net ? song.net[n] : col(p[2] > 0.35 ? 'light' : 'main')
        if (j < NET - 1) join(p, points[n + NET], alpha)
        if (i < NET - 1 && cross > 0.02) join(p, points[n + 1], alpha * cross)
      }
    }
    x.globalAlpha = 1
    cover(H * 0.215, H * 0.075)
  }

  const part = song.bpm ? (32 * 60) / song.bpm : 16
  const landscape = (Math.floor(live.time / part) + (song.bpm ? 0 : 1)) % 2 === 1
  if (landscape) hill()
  else cube()

  // The readouts.
  const f = Math.max(9, Math.round(H * 0.05))
  x.textBaseline = 'top'
  const text = (words: string, X: number, Y: number, size = 1, color = col('light')): void => {
    x.font = `600 ${Math.round(f * size)}px Consolas,Menlo,monospace`
    x.fillStyle = color
    x.fillText(words, Math.round(X), Math.round(Y))
  }
  text(`T=${Math.floor(live.time)}`, 10, 9, 1, col('main'))
  text(`BPM=${song.bpm ? Math.round(song.bpm) : '--'}`, 10, 9 + f * 1.25, 1, col('main'))
  text(landscape ? 'WAVE' : 'TESSERACT', 10, 9 + f * 2.5, 1, col('main'))
  const lines = ['']
  for (const word of song.title.toUpperCase().split(' ')) {
    const longer = `${lines[lines.length - 1]} ${word}`.trim()
    if (longer.length <= 13) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  lines
    .filter(Boolean)
    .slice(0, 4)
    .forEach((words, i) => text(words, 10, 9 + f * (3.75 + 1.25 * i), 1, col('main')))

  if (W <= 300) return
  const pw = W * 0.2
  const ph = H * 0.27
  const y = H * 0.655
  const panel = (X: number, k: number): void => {
    poly(
      [
        [X + k * 9, y],
        [X + pw + k * 9, y],
        [X + pw - k * 5, y + ph],
        [X - k * 5, y + ph]
      ],
      col('main'),
      col('main', 0.06)
    )
    poly(
      [
        [X - k * 5, y + ph],
        [X + pw - k * 5, y + ph],
        [X + pw - k * 5, y + ph + 4],
        [X - k * 5, y + ph + 4]
      ],
      col('main', 0.7),
      col('main', 0.3)
    )
  }
  const lx = W * 0.05
  const rx = W * 0.75
  panel(lx, 1)
  panel(rx, -1)
  line(lx + pw + 6, y + ph * 0.3, cx - u, by + H * 0.04, col('main', 0.6))
  line(rx - 6, y + ph * 0.3, cx + u, by + H * 0.04, col('main', 0.6))
  text('PULSE', lx + 15, y + 6, 0.85, col('main'))
  text(song.bpm ? bpmText(song.bpm) : 'NO BPM', lx + 12, y + 6 + f * 1.15, 1.35)
  const n = 12
  const bw = (pw - 24) / n
  const lit = song.bpm ? Math.floor(((live.time * song.bpm) / 60) * 2) % n : -1
  for (let i = 0; i < n; i++) {
    x.fillStyle = i === lit ? col('light') : col('main', 0.22 + 0.3 * live.bass)
    x.fillRect(Math.round(lx + 11 + i * bw), Math.round(y + ph * 0.62), Math.max(2, Math.floor(bw - 1)), Math.round(ph * 0.24))
  }
  text('MOOD', rx + 4, y + 6, 0.85, col('main'))
  const tags = song.tags.length > 0 ? song.tags : ['No tags']
  tags.slice(0, 3).forEach((tag, i) => text(tag.toUpperCase().slice(0, 14), rx + 7, y + 6 + f * 1.02 * (i + 1), 0.92))
  ;(['deep', 'second', 'main', 'light'] as Role[]).forEach((role, i) => {
    x.fillStyle = col(role)
    x.fillRect(Math.round(rx + 8 + (i * (pw - 14)) / 4), Math.round(y + ph - 5), Math.round((pw - 14) / 4), 3)
  })
}
