import { css } from './color'
import type { Live } from './live'
import { SLICES, levelBetween } from '../audio/songLevels'
import { bpmText, clock } from './song'

const HEAVY = '900 $px "Arial Black","Segoe UI Black",sans-serif'
const MONO = 'Consolas,Menlo,monospace'

/** The font size at which `text` fits in `max`, starting from `size`. `font` has $ for the size. */
export function fitText(x: CanvasRenderingContext2D, text: string, font: string, size: number, max: number): number {
  x.font = font.replace('$', String(size))
  const width = x.measureText(text).width
  return width > max ? (size * max) / width : size
}

/** Splits a title over two lines where the longer line comes out shortest. */
export function twoLines(text: string, over: number, firstWeighs = 1): string[] {
  const words = text.split(' ')
  if (text.length <= over || words.length < 2) return [text]
  let best = Infinity
  let lines = [text]
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ')
    const b = words.slice(i).join(' ')
    const longest = Math.max(a.length * firstWeighs, b.length)
    if (longest < best) {
      best = longest
      lines = [a, b]
    }
  }
  return lines
}

/** Everything printed on the Poster: the title, the song's own levels as a table, rulers, frames
 *  and the sticker. Drawn once per song and size, not per frame. */
export function printPoster(x: CanvasRenderingContext2D, w: number, h: number, { song }: Live): void {
  const p = song.palette
  const main = css(p.main)
  const second = css(p.second)
  const light = css(p.light)
  const margin = 0.045 * h
  const box = 0.425 * h
  const wide = 1.32
  x.textBaseline = 'alphabetic'

  const lines = twoLines(song.title.toUpperCase(), 13)
  const start = (lines.length > 1 ? 0.076 : 0.125) * h
  const room = Math.max(0.2 * h, w - 2 * margin - box - 0.125 * h) / wide
  const size = Math.min(...lines.map((line) => fitText(x, line, HEAVY, start, room)))
  x.save()
  x.scale(wide, 1)
  x.fillStyle = main
  x.font = HEAVY.replace('$', String(size))
  lines.forEach((line, i) => x.fillText(line, margin / wide - size * 0.05, margin + size * (0.76 + 0.86 * i)))
  x.restore()
  let y = margin + size * (0.76 + 0.86 * (lines.length - 1)) + 0.036 * h
  x.fillStyle = light
  x.font = `700 ${0.0205 * h}px ${MONO}`
  x.fillText(song.sub.toUpperCase(), margin, y)
  y += 0.03 * h
  x.fillStyle = main
  x.fillText(song.tags.slice(0, 4).join(' / ').toUpperCase(), margin, y)

  // The numbers are the song's real levels, one line every few seconds.
  const rows = 13
  const f = 0.0148 * h
  const y0 = h - margin - 0.075 * h - rows * f * 1.28
  if (song.levels) {
    x.font = `400 ${f}px ${MONO}`
    x.fillStyle = second
    x.fillText('TIME   BASS  MID  HIGH', margin + 0.03 * h, y0 - f * 0.4)
    for (let i = 0; i < rows; i++) {
      const [low, mid, high] = song.levels.totals.map((total) =>
        String(Math.round(100 * levelBetween(total, (SLICES * i) / rows, (SLICES * (i + 1)) / rows))).padStart(3, '0')
      )
      const at = clock((song.duration * i) / rows).padStart(5, '0')
      x.fillText(`${at}  ${low}   ${mid}  ${high}`, margin + 0.03 * h, y0 + f * 1.28 * (i + 1))
    }
  }

  // Frames, rulers and corner marks.
  x.strokeStyle = main
  x.lineWidth = Math.max(1, 0.0022 * h)
  const right = w - margin - 0.075 * h
  x.strokeRect(right - box, margin, box, 0.125 * h)
  x.beginPath()
  x.moveTo(right - 0.225 * h, margin)
  x.lineTo(right - 0.225 * h, margin + 0.125 * h)
  x.stroke()
  const tick = (X: number, Y: number, dx: number, dy: number): void => {
    x.beginPath()
    x.moveTo(X, Y)
    x.lineTo(X + dx, Y + dy)
    x.stroke()
  }
  x.strokeStyle = light
  x.globalAlpha = 0.6
  x.lineWidth = Math.max(1, 0.0014 * h)
  for (let i = 0; i <= 40; i++) {
    const Y = 0.3 * h + i * 0.0105 * h
    const length = (i % 10 ? (i % 5 ? 0.007 : 0.011) : 0.018) * h
    tick(w - margin, Y, -length, 0)
    if (Y < y0 - 0.05 * h) tick(margin, Y, length, 0)
  }
  const end = w - 0.44 * h
  for (let i = 0; i <= 60; i++) tick(margin + ((end - margin) * i) / 60, h * 0.962, 0, (i % 10 ? 0.007 : 0.014) * h)
  x.globalAlpha = 0.85
  x.fillStyle = light
  x.font = `400 ${0.0148 * h}px ${MONO}`
  x.fillText('0:00', margin, h * 0.935)
  x.textAlign = 'right'
  x.fillText(clock(song.duration), end, h * 0.935)
  x.textAlign = 'left'
  x.globalAlpha = 1

  // The sticker.
  const big = song.bpm ? bpmText(song.bpm) : clock(song.duration)
  x.save()
  x.translate(w - margin - 0.17 * h, h - margin - 0.075 * h)
  x.rotate(-0.075)
  x.fillStyle = 'rgba(0,0,0,.5)'
  x.fillRect(-0.158 * h, -0.062 * h, 0.33 * h, 0.135 * h)
  x.fillStyle = '#ece8e1'
  x.beginPath()
  x.roundRect(-0.165 * h, -0.0675 * h, 0.33 * h, 0.135 * h, 0.008 * h)
  x.fill()
  x.fillStyle = css([0.5, Math.max(0.14, p.main[1]), p.main[2]])
  const bigSize = Math.min(0.062 * h, fitText(x, big, HEAVY, 0.062 * h, (0.285 * h) / 1.2))
  x.save()
  x.scale(1.2, 1)
  x.font = HEAVY.replace('$', String(bigSize))
  x.fillText(big, (-0.146 * h) / 1.2, 0.006 * h)
  x.restore()
  x.fillStyle = '#17161a'
  const small = (song.bpm ? `${clock(song.duration)}  ` : '') + (song.tags[0] ?? 'Side A').toUpperCase()
  x.font = `700 ${fitText(x, small, `700 $px ${MONO}`, 0.0175 * h, 0.16 * h)}px ${MONO}`
  x.fillText(small, -0.144 * h, 0.036 * h)
  for (let i = 0; i < 26; i++) x.fillRect(0.03 * h + i * 0.0044 * h, 0.02 * h, (((i * 7) % 3) + 1) * 0.0011 * h, 0.03 * h)
  x.restore()
}

/** One long line of the song's details, for the text that runs along an edge. Returns its shape
 *  (width / height). */
export function printStrip(canvas: HTMLCanvasElement, { song }: Live): number {
  const text =
    [song.title, song.sub, ...song.tags.slice(0, 4), song.bpm ? bpmText(song.bpm) : '']
      .filter(Boolean)
      .join('  •  ')
      .toUpperCase() + '  •  '
  const font = '800 40px "Segoe UI",system-ui,sans-serif'
  const x = canvas.getContext('2d')!
  x.font = font
  canvas.width = Math.min(4096, Math.ceil(x.measureText(text).width))
  canvas.height = 48
  x.font = font
  x.fillStyle = '#fff'
  x.fillText(text, 0, 38)
  return canvas.width / 48
}
