type Point = [number, number]

const CELL = 64
export const SIGNS = 16

/** Sixteen little signs in a row, from almost nothing to a full block. Symbols picks one per spot by
 *  how light the cover is there. */
export function drawSigns(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = CELL * SIGNS
  canvas.height = CELL
  const x = canvas.getContext('2d')!
  x.fillStyle = '#000'
  x.fillRect(0, 0, canvas.width, CELL)
  x.lineCap = x.lineJoin = 'round'
  const ink = (color: string): void => {
    x.fillStyle = x.strokeStyle = color
  }
  const disc = (a: number, b: number, r: number): void => {
    x.beginPath()
    x.arc(a, b, r, 0, 7)
    x.fill()
  }
  const ring = (r: number, width: number): void => {
    x.lineWidth = width
    x.beginPath()
    x.arc(0, 0, r, 0, 7)
    x.stroke()
  }
  const line = (width: number, ...points: Point[]): void => {
    x.lineWidth = width
    x.beginPath()
    points.forEach(([a, b]) => x.lineTo(a, b))
    x.stroke()
  }
  const shape = (...points: Point[]): void => {
    x.beginPath()
    points.forEach(([a, b]) => x.lineTo(a, b))
    x.fill()
  }
  const star = (points: number, outer: number, inner: number): void => {
    const corners = Array.from({ length: points * 2 }, (_, i): Point => {
      const r = i % 2 ? inner : outer
      const a = -Math.PI / 2 + (i * Math.PI) / points
      return [Math.cos(a) * r, Math.sin(a) * r]
    })
    shape(...corners)
  }

  const signs: (() => void)[] = [
    () => {},
    () => disc(0, 0, 5),
    // Plus.
    () => {
      line(5, [-10, 0], [10, 0])
      line(5, [0, -10], [0, 10])
    },
    () => ring(14, 4),
    () => line(5, [-15, 14], [15, 14], [0, -15], [-15, 14]),
    // Lightning.
    () => shape([7, -24], [-15, 4], [-2, 4], [-8, 24], [16, -5], [3, -5]),
    // Two notes.
    () => {
      disc(-11, 15, 8)
      disc(12, 11, 8)
      line(4.5, [-4, 15], [-4, -17], [19, -21], [19, 11])
      line(8, [-3, -15], [18, -19])
    },
    () => star(4, 25, 9),
    // Sun.
    () => {
      ring(18, 5)
      for (let i = 0; i < 8; i++) {
        x.save()
        x.rotate((i * Math.PI) / 4)
        line(5, [0, -20], [0, -25])
        x.restore()
      }
      disc(0, 0, 7)
    },
    () => star(5, 26, 12),
    // Flower.
    () => {
      for (let i = 0; i < 6; i++) disc(Math.cos(i * 1.0472) * 15, Math.sin(i * 1.0472) * 15, 9)
      ink('#000')
      disc(0, 0, 6)
    },
    () => star(12, 28, 20),
    // An 8 in a disc.
    () => {
      disc(0, 0, 27)
      ink('#000')
      disc(0, -9, 6)
      disc(0, 8, 7.5)
    },
    // A star cut out of a square.
    () => {
      x.fillRect(-27, -27, 54, 54)
      ink('#000')
      star(4, 17, 6)
    },
    () => {
      x.fillRect(-29, -29, 58, 58)
      ink('#000')
      disc(0, 0, 6)
    },
    () => x.fillRect(-32, -32, CELL, CELL)
  ]
  signs.forEach((draw, i) => {
    x.save()
    x.beginPath()
    x.rect(i * CELL, 0, CELL, CELL)
    x.clip()
    x.translate(i * CELL + CELL / 2, CELL / 2)
    ink('#fff')
    draw()
    x.restore()
  })
  return canvas
}

/** The title as one long strip, for Words. Its shape (width / height) goes to the shader. */
export function drawWord(title: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const x = canvas.getContext('2d')!
  const text = `${title.toUpperCase()} `
  const font = '900 84px "Arial Black","Segoe UI Black",sans-serif'
  x.font = font
  canvas.width = Math.min(4096, Math.ceil(x.measureText(text).width + 10))
  canvas.height = 80
  x.fillStyle = '#000'
  x.fillRect(0, 0, canvas.width, 80)
  x.font = font
  x.fillStyle = '#fff'
  x.fillText(text, 5, 70)
  return canvas
}
