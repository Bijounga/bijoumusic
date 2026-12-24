import { smooth } from './color'
import { rgba, type Live } from './live'
import { fitText, twoLines } from './poster'
import { SLICES, levelBetween } from '../audio/songLevels'
import { bpmText, clock } from './song'

const SANS = '"Segoe UI",Inter,system-ui,sans-serif'
const MONO = 'Consolas,Menlo,monospace'
const SERIF = 'Georgia,"Times New Roman",serif'

/** The labels on the machine itself. */
export function printDeck(x: CanvasRenderingContext2D, w: number, h: number, { song }: Live): void {
  const shape = w / h
  const zoom = Math.max(1, 1.6 / shape)
  const X = (v: number): number => (v / zoom + shape / 2) * h
  const Y = (v: number): number => (0.5 - v / zoom) * h
  const e = h / zoom
  const room = 0.36 * e
  const ink = '#1d1c22'
  x.textBaseline = 'alphabetic'
  x.fillStyle = ink
  x.font = `800 ${fitText(x, song.title, `800 $px ${SANS}`, 0.046 * e, room)}px ${SANS}`
  x.fillText(song.title, X(-0.655), Y(-0.262))
  x.font = `600 ${fitText(x, song.sub, `600 $px ${SANS}`, 0.021 * e, room)}px ${SANS}`
  x.fillText(song.sub, X(-0.654), Y(-0.292))

  const facts = [song.bpm ? bpmText(song.bpm) : '', clock(song.duration), ...song.tags.slice(0, 2)]
    .filter(Boolean)
    .join('  ')
    .toUpperCase()
  x.font = `700 ${fitText(x, facts, `700 $px ${MONO}`, 0.0165 * e, 0.275 * e)}px ${MONO}`
  x.fillText(facts, X(-0.565), Y(-0.35))
  x.font = `700 ${0.0125 * e}px ${MONO}`
  x.fillText('BASS', X(-0.522), Y(-0.006))
  x.fillText('HIGHS', X(-0.328), Y(-0.006))
  x.fillRect(X(-0.654), Y(-0.223), 0.36 * e, Math.max(1, 0.0018 * e))
  x.textAlign = 'right'
  ;['HIGH', 'MID', 'BASS', 'BEAT'].forEach((label, i) => {
    x.fillText(label, X(-0.268) + 0.0355 * e, Y(-0.049 - 0.0465 * i))
  })
  x.textAlign = 'left'
  x.strokeStyle = ink
  x.lineWidth = Math.max(1, 0.0016 * e)
  for (let i = 0; i < 9; i++) {
    x.beginPath()
    x.moveTo(X(0.09 + 0.014 * i), Y(0.355))
    x.lineTo(X(0.09 + 0.014 * i), Y(0.355 - (i % 4 ? 0.008 : 0.015)))
    x.stroke()
  }
}

/** What is printed on the record: the title, large, and the song's own bass, mids and highs from
 *  start to end. */
export function printRecord(canvas: HTMLCanvasElement, { song }: Live): void {
  canvas.width = canvas.height = 1024
  const x = canvas.getContext('2d')!
  x.translate(512, 512)
  x.fillStyle = x.strokeStyle = '#fff'
  x.textAlign = 'center'

  const font = `italic 700 $px ${SERIF}`
  const lines = twoLines(song.title, 11, 0.84)
  if (lines.length < 2) {
    const z = fitText(x, lines[0], font, 190, 640)
    x.font = font.replace('$', String(z))
    x.fillText(lines[0], 0, 268 + z * 0.36)
  } else {
    const z = Math.min(fitText(x, lines[0], font, 116, 730), fitText(x, lines[1], font, 116, 540))
    x.font = font.replace('$', String(z))
    x.fillText(lines[0], 0, 250 + z * 0.3)
    x.fillText(lines[1], 0, 250 + z * 1.36)
  }

  ;[690, 610, 500].forEach((width, band) => {
    const y = -232 - band * 58
    const n = Math.round(width / 9)
    const total = song.levels?.totals[band]
    const values = Array.from({ length: n }, (_, i) =>
      total ? levelBetween(total, (SLICES * i) / n, (SLICES * (i + 1)) / n) : 0
    )
    const top = Math.max(1e-4, ...values)
    values.forEach((v, i) => {
      const z = 4 + 40 * (v / top) ** 1.5
      x.fillRect(-width / 2 + i * 9, y - z / 2, 4, z)
    })
  })

  x.lineWidth = 2
  for (const a of [-0.62, 2.52]) {
    x.beginPath()
    x.arc(0, 0, 300, a, a + 1.24)
    x.stroke()
  }
  for (const side of [-1, 1]) {
    const spokes = side < 0 ? 3 : 6
    x.save()
    x.translate(side * 392, 0)
    x.lineWidth = 5
    for (let i = 0; i < spokes; i++) {
      x.rotate(Math.PI / spokes)
      x.beginPath()
      x.moveTo(-38, 0)
      x.lineTo(38, 0)
      x.stroke()
    }
    if (side < 0) {
      x.lineWidth = 4
      x.beginPath()
      x.arc(0, 0, 24, 0, 7)
      x.stroke()
    }
    x.restore()
  }
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4
    const r = 205 + ((i * 61) % 285)
    x.fillRect(Math.cos(a) * r, Math.sin(a) * r, 3 + (i % 3), 3 + (i % 3))
  }
}

/** The little screen plays five scenes, one after another: live wave, giant title, title with the
 *  cover, cover with numbers, bars. */
export function drawScreen(canvas: HTMLCanvasElement, live: Live): void {
  const { song, sound } = live
  const W = (canvas.width = 304)
  const H = (canvas.height = 172)
  const x = canvas.getContext('2d')!
  const part = song.bpm ? (8 * 60) / song.bpm : 4
  const k = Math.floor(live.time / part)
  const f = live.time / part - k
  const title = song.title.toUpperCase()
  const scene = k % 5
  const arrive = smooth(0, 0.16, f)
  x.fillStyle = '#050507'
  x.fillRect(0, 0, W, H)
  x.textBaseline = 'middle'
  const picture = (X: number, Y: number, z: number): void => {
    x.fillStyle = rgba(live, 'second')
    x.fillRect(X - 3, Y - 3, z + 6, z + 6)
    x.drawImage(song.cover, X, Y, z, z)
  }

  if (scene === 0) {
    x.strokeStyle = rgba(live, 'second', 0.4)
    x.lineWidth = 1
    for (let i = 1; i < 8; i++) {
      x.beginPath()
      x.moveTo((i * W) / 8, 0)
      x.lineTo((i * W) / 8, H)
      x.stroke()
    }
    x.beginPath()
    x.moveTo(0, H / 2)
    x.lineTo(W, H / 2)
    x.stroke()
    for (const [width, alpha] of [
      [9, 0.25],
      [3, 1]
    ]) {
      x.lineWidth = width
      x.strokeStyle = rgba(live, 'light', alpha)
      x.beginPath()
      for (let i = 0; i < 256; i += 2) x.lineTo((i / 255) * W, H / 2 - ((sound[256 + i] - 128) / 128) * H * 0.62)
      x.stroke()
    }
  } else if (scene === 1) {
    x.fillStyle = rgba(live, 'main')
    x.fillRect(0, 0, W * 0.5 * (1 - smooth(0.5, 0.9, f)), H)
    x.fillStyle = '#fff'
    x.font = '300 178px Georgia,serif'
    x.fillText(title, W * 0.9 - f * (x.measureText(title).width + W * 0.4), H * 0.54)
  } else if (scene === 2) {
    x.textAlign = 'center'
    x.fillStyle = '#fff'
    x.font = `300 ${fitText(x, title, '300 $px Georgia,serif', 44, W * 0.9)}px Georgia,serif`
    x.fillText(title, W / 2, H / 2)
    x.save()
    x.globalAlpha = smooth(0.35, 0.5, f)
    picture(W * (1.05 - 0.62 * smooth(0.35, 0.7, f)), H * 0.19, H * 0.62)
    x.restore()
    x.fillStyle = '#fff'
    x.globalCompositeOperation = 'difference'
    if (f > 0.35) x.fillText(title, W / 2, H / 2)
    x.globalCompositeOperation = 'source-over'
    x.textAlign = 'left'
  } else if (scene === 3) {
    const z = H * (0.5 + 0.08 * live.kick)
    picture(W * 0.6 - (z - H * 0.5) / 2, H * 0.25 - (z - H * 0.5) / 2, z)
    x.font = `700 17px ${MONO}`
    const lines = [song.bpm ? bpmText(song.bpm) : 'NO BPM', `T ${Math.floor(live.time)} S`, ...song.tags.slice(0, 3)]
    lines.forEach((line, i) => {
      x.fillStyle = i ? rgba(live, 'light', 0.85) : '#fff'
      if (arrive * 6 > i) x.fillText(line.toUpperCase(), 16, 30 + i * 27)
    })
  } else {
    for (let i = 0; i < 22; i++) {
      const at = Math.floor((i / 22) * 225) + 8
      const v = sound[at] / 255
      const peak = sound[512 + at] / 255
      const X = 8 + i * 13.2
      x.fillStyle = rgba(live, 'main')
      for (let y = 0; y < v * 13; y++) x.fillRect(X, H - 14 - y * 11, 10, 8)
      x.fillStyle = rgba(live, 'light')
      x.fillRect(X, H - 10 - peak * 140, 10, 3)
    }
  }

  // A scene arrives in slices that slide into place.
  if (arrive < 1) {
    for (let i = 0; i < 9; i++) {
      const y = (i * H) / 9
      const d = Math.round((1 - arrive) ** 2 * W * 0.5 * Math.sin(i * 2.7 + k))
      if (d) x.drawImage(canvas, 0, y, W, H / 9, d, y, W, H / 9)
    }
  }
}
