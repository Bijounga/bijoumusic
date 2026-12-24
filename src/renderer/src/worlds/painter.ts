import { LAND, PAST, PAST_ROWS } from '../nowplaying/horizon'
import type { Rgb, RgbPalette } from '../nowplaying/color'
import { FULL, PLAIN } from './kit'
import { sourceOf, type Scene } from './scenes'

// Draws scenes anywhere on one canvas: a tile, a strip of small ones or the whole window, each with
// its own colors and clock. It knows nothing about the app; the places on screen come from outside.

/** A rectangle in the canvas' own page pixels: left, top, width, height. */
export type Rect = [number, number, number, number]

export interface View {
  scene: Scene
  box: Rect
  /** The part of the box that shows, with rounded corners. */
  clip?: Rect
  round?: number
  fade?: number
  /** The top of the visible part comes in over this many pixels. */
  melt?: number
  /** A bright edge on the inside, about this wide: the rim of a bubble. */
  rim?: number
  /** Where the sky is kept clear and deep behind words: middle and reach, in page pixels. */
  hush?: Rect
  /** Nothing is drawn outside of this. */
  bounds?: Rect
  /** Height of the water line above the bottom of the box, and pixels per unit of the scene. */
  water: number
  unit: number
  /** Where the landmark stands, if not where the scene puts it (in the scene's own measure). */
  mark?: [number, number, number]
  colors: RgbPalette
  light: Rgb
  clock: number
  /** The playing song's cover and land are in it. */
  song: boolean
}

export interface Sound {
  bass: number
  mid: number
  high: number
  kick: number
  kt: number
  rise: number
  spin: number
  /** Beats so far. */
  beat: number
  /** How far along the song is, 0-1. */
  prog: number
  ring: Float32Array
  sound: Uint8Array<ArrayBuffer>
  past: Uint8Array<ArrayBuffer>
  pastHead: number
}

const SLOTS = ['aud', 'art', 'land', 'past', 'tint'] as const
type Slot = (typeof SLOTS)[number]

/** The land of a scene without a song: a made-up one with quiet and lively stretches. */
function plainLand(): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(LAND * 4)
  const wave = (u: number, seed: number): number =>
    0.5 + 0.5 * Math.sin(u * 2 + seed) * 0.6 + 0.5 * Math.sin(u * 5 + seed * 2.3) * 0.28 + 0.5 * Math.sin(u * 11 + seed * 4.1) * 0.12
  let noise = 0.5
  for (let i = 0; i < LAND; i++) {
    // Whole turns, so it can go round and round.
    const u = (i / LAND) * Math.PI * 2
    const smooth = 0.34 + 0.56 * wave(u * 3, 1.3)
    const far = 0.4 + 0.45 * wave(u * 2, 4)
    const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
    noise += (r - noise) * 0.45
    const crest = smooth * (0.86 + 0.22 * noise)
    out.set([crest, smooth, far, crest * (0.5 + 0.5 * r)].map((v) => Math.round(255 * Math.min(1, v))), i * 4)
  }
  return out
}

export interface Painter {
  /** Page size of the canvas and how many real pixels to spend on each page pixel. */
  resize: (width: number, height: number, scale: number) => void
  setCover: (picture: TexImageSource | null) => void
  setLand: (land: Uint8Array<ArrayBuffer>, tint: Uint8Array<ArrayBuffer>) => void
  hear: (sound: Sound) => void
  /** Whether the graphics card has this scene ready; asking for it starts getting it ready. */
  ready: (scene: Scene) => boolean
  clear: () => void
  /** Empties a part of the canvas, so it can be drawn again. */
  wipe: (part: Rect) => void
  draw: (view: View) => void
  /** A plain wash in the scene's colors, for while it isn't ready. */
  drawPlain: (view: View) => void
  /** Draws a view as a small picture in the canvas' bottom left corner. */
  drawSmall: (view: View, width: number, height: number) => void
  dispose: () => void
}

interface Program {
  handle: WebGLProgram
  shaders: WebGLShader[]
  at: Record<string, WebGLUniformLocation | null> | null
}

export function createPainter(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: true
  })
  if (!gl) return null
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null
  gl.bindVertexArray(gl.createVertexArray())
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.enable(gl.SCISSOR_TEST)

  let height = 1
  let scale = 1
  let sound: Sound | null = null
  const programs = new Map<string, Program>()

  function start(id: string, fragment: () => string): Program {
    const known = programs.get(id)
    if (known) return known
    const handle = gl!.createProgram()!
    const shaders = [
      [gl!.VERTEX_SHADER, FULL] as const,
      [gl!.FRAGMENT_SHADER, fragment()] as const
    ].map(([type, source]) => {
      const shader = gl!.createShader(type)!
      gl!.shaderSource(shader, source)
      gl!.compileShader(shader)
      gl!.attachShader(handle, shader)
      return shader
    })
    gl!.linkProgram(handle)
    const program = { handle, shaders, at: null }
    programs.set(id, program)
    return program
  }

  function prepared(id: string, fragment: () => string): boolean {
    const program = start(id, fragment)
    if (program.at) return true
    if (parallel && !gl!.getProgramParameter(program.handle, parallel.COMPLETION_STATUS_KHR)) return false
    if (!gl!.getProgramParameter(program.handle, gl!.LINK_STATUS) && !gl!.isContextLost()) {
      const log = program.shaders.map((shader) => gl!.getShaderInfoLog(shader)).join('\n')
      throw new Error(`${id}: ${log}\n${gl!.getProgramInfoLog(program.handle)}`)
    }
    program.at = {}
    const count = gl!.getProgramParameter(program.handle, gl!.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < count; i++) {
      const { name } = gl!.getActiveUniform(program.handle, i)!
      program.at[name] = gl!.getUniformLocation(program.handle, name)
    }
    gl!.useProgram(program.handle)
    SLOTS.forEach((slot, i) => gl!.uniform1i(program.at![slot] ?? null, i))
    return true
  }
  const ready = (scene: Scene): boolean => prepared(scene.id, () => sourceOf(scene))

  const textures = SLOTS.map((slot, i) => {
    gl.activeTexture(gl.TEXTURE0 + i)
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    const across = slot === 'land' || slot === 'past' ? gl.REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, slot === 'art' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, across)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
    if (slot === 'art') gl.generateMipmap(gl.TEXTURE_2D)
    return texture
  })
  const use = (slot: Slot): void => {
    gl.activeTexture(gl.TEXTURE0 + SLOTS.indexOf(slot))
  }

  const lands = new Uint8Array(LAND * 4 * 2)
  lands.set(plainLand(), LAND * 4)
  const sendLand = (): void => {
    use('land')
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LAND, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, lands)
  }
  sendLand()

  /** From page pixels (from the top) to canvas pixels (from the bottom). */
  const flip = ([x, y, w, h]: Rect): Rect => [x * scale, (height - y - h) * scale, w * scale, h * scale]

  function paint(view: View, box: Rect, clip: Rect, k: number, fine: number, plain = false): void {
    if (!sound || !(plain ? prepared('plain', () => PLAIN) : ready(view.scene))) return
    const { handle, at } = programs.get(plain ? 'plain' : view.scene.id)!
    const edge = view.bounds ? flip(view.bounds) : [0, 0, canvas.width, canvas.height]
    gl!.useProgram(handle)
    const x0 = Math.max(0, edge[0], Math.floor(clip[0] - 1))
    const y0 = Math.max(0, edge[1], Math.floor(clip[1] - 1))
    const x1 = Math.min(canvas.width, edge[0] + edge[2], Math.ceil(clip[0] + clip[2] + 1))
    const y1 = Math.min(canvas.height, edge[1] + edge[3], Math.ceil(clip[1] + clip[3] + 1))
    if (x1 <= x0 || y1 <= y0) return
    gl!.viewport(0, 0, canvas.width, canvas.height)
    gl!.scissor(x0, y0, x1 - x0, y1 - y0)
    const one = (name: string, v: number): void => gl!.uniform1f(at![name] ?? null, v)
    const unit = view.unit * k
    // The whole picture's own measures, for what is placed by hand (see the kit).
    const across = box[2] / unit
    const scaleUp = (box[3] - view.water * k) / unit / 1.25
    const mark = view.mark ?? view.scene.mark
    gl!.uniform4fv(at!.box, box)
    gl!.uniform4fv(at!.clip, clip)
    gl!.uniform4f(at!.mark ?? null, ...mark, 0)
    gl!.uniform2f(at!.cam ?? null, view.water * k, unit)
    const seed = view.scene.id.length * 0.137 + view.scene.id.charCodeAt(0) * 0.061
    if (view.song) gl!.uniform3f(at!.lay ?? null, 1 / across, 0.5, 0.25)
    else gl!.uniform3f(at!.lay ?? null, 0.115, seed % 1, 0.75)
    if (view.song) gl!.uniform2f(at!.sunAt ?? null, (sound.prog - 0.5) * across, 0)
    else gl!.uniform2f(at!.sunAt ?? null, view.scene.sun[0] * scaleUp, view.scene.sun[1] * scaleUp)
    one('rad', Math.min((view.round ?? 0) * k, clip[2] / 2, clip[3] / 2))
    one('fade', view.fade ?? 1)
    one('melt', (view.melt ?? 0) * k)
    one('rim', (view.rim ?? 0) * k)
    const hush = view.hush
    if (hush) {
      const [w, h] = [view.box[2], view.box[3]]
      gl!.uniform4f(at!.hush ?? null, (hush[0] - view.box[0] - w / 2) / view.unit, (view.box[1] + h - view.water - hush[1]) / view.unit, hush[2] / view.unit, hush[3] / view.unit)
    } else gl!.uniform4f(at!.hush ?? null, 0, 0, 0, 0)
    one('T', view.clock)
    one('cover', view.song ? 1 : 0)
    one('quiet', view.song ? 0 : 1)
    one('fine', fine)
    one('headp', sound.pastHead / PAST)
    for (const key of ['bass', 'mid', 'high', 'kick', 'kt', 'rise', 'spin', 'prog', 'beat'] as const) one(key, sound[key])
    if (at!['ring[0]']) gl!.uniform1fv(at!['ring[0]'], sound.ring)
    gl!.uniform3fv(at!.C0 ?? null, view.colors.deep)
    gl!.uniform3fv(at!.C1 ?? null, view.colors.main)
    gl!.uniform3fv(at!.C2 ?? null, view.colors.second)
    gl!.uniform3fv(at!.C3 ?? null, view.colors.light)
    gl!.uniform3fv(at!.SL ?? null, view.light)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
  }

  return {
    resize(w, h, s) {
      height = h
      scale = s
      const [cw, ch] = [Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))]
      if (canvas.width !== cw) canvas.width = cw
      if (canvas.height !== ch) canvas.height = ch
    },
    setCover(picture) {
      if (!picture) return
      use('art')
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    },
    setLand(land, tint) {
      lands.set(land)
      sendLand()
      use('tint')
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tint.length / 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, tint)
    },
    hear(next) {
      sound = next
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      use('aud')
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 3, 0, gl.RED, gl.UNSIGNED_BYTE, next.sound)
      use('past')
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, PAST, PAST_ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, next.past)
    },
    ready,
    clear() {
      gl.scissor(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    wipe(part) {
      const [x, y, w, h] = flip(part)
      const [x0, y0] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))]
      gl.scissor(x0, y0, Math.max(0, Math.ceil(x + w) - x0), Math.max(0, Math.ceil(y + h) - y0))
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    drawPlain(view) {
      const box = flip(view.box)
      paint(view, box, view.clip ? flip(view.clip) : box, scale, 0, true)
    },
    draw(view) {
      const box = flip(view.box)
      paint(view, box, view.clip ? flip(view.clip) : box, scale, view.unit * scale > 70 ? 1 : 0)
    },
    drawSmall(view, w, h) {
      const k = w / view.box[2]
      paint({ ...view, round: 0, fade: 1, melt: 0, rim: 0, bounds: undefined }, [0, 0, w, h], [0, 0, w, h], k, view.unit * k > 70 ? 1 : 0)
    },
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture))
      programs.forEach(({ handle }) => gl.deleteProgram(handle))
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
