import { audioEngine } from '../audio/AudioEngine'
import { ROLES, clamp, rgbPalette, smooth, type Rgb } from './color'
import { drawHologram } from './hologram'
import { HORIZON, LAND, PAST, PAST_ROWS, PAST_SECONDS, type HorizonView } from './horizon'
import type { Live } from './live'
import { BALLS, MarbleField, SIDE } from './marbles'
import { PocketScreen } from './pocket'
import { printPoster, printStrip } from './poster'
import { ScanLayer } from './scan'
import * as S from './shaders'
import { drawSigns, drawWord } from './signs'
import { SLICES, levelBetween, loudAt } from '../audio/songLevels'
import type { StageSong } from './song'
import { drawScreen, printDeck, printRecord } from './turntable'

// The Now Playing stage: listens to the song, keeps the beat, and draws the chosen visual on one
// canvas with the graphics card. It only runs while something moves: a moment after the song is
// paused it stops drawing altogether, and closing the view throws everything away.

export interface Stage {
  setSong: (song: StageSong) => void
  setVisual: (visual: number) => void
  /** Something about the current song changed or became known (tags, tempo, measured levels). */
  update: (facts: Partial<Pick<StageSong, 'tags' | 'bpm' | 'levels'>>) => void
  /** For the Limelight scene: where it sits in the window, its land and the colors along it, and
   *  what the land is made of, if it should have the waveform's three colors instead. */
  setHorizon: (view: HorizonView) => void
  setLand: (land: Uint8Array<ArrayBuffer>, tint: Uint8Array<ArrayBuffer>, strata: Uint8Array<ArrayBuffer> | null) => void
  dispose: () => void
}

export const HORIZON_SCENE = 19
/** Width and height of the small copy of the scene that lights the rest of the window. */
export const SMALL = [192, 108] as const

export interface StageEvents {
  /** A small copy of the whole window's scene is in the canvas' bottom left corner. */
  onSmall?: () => void
  /** The graphics card was reset; the stage has to be made again. */
  onLost: () => void
  /** This visual can't be drawn on this computer. */
  onBroken: (visual: number) => void
}

const POND = 2
const BUTTERFLY = 3
const HOLOGRAM = 6
const TURNTABLE = 7
const POSTER = 8
const SYMBOLS = 9
const MARBLES = 10
const WORDS = 15
const SCAN = 16
const POCKET = 17

type Source = [fragment: string, vertex?: string]
const PROGRAMS: Record<string, Source> = {
  scene: [S.SCENE],
  pond: [S.POND],
  pondWater: [S.POND_SIM],
  butterfly: [S.FLY],
  butterflyTrail: [S.FLY_SIM],
  bars: [S.BARS],
  orb: [S.ORB],
  hologram: [S.HOLO],
  turntable: [S.DECK],
  poster: [S.POSTER],
  symbols: [S.SYMBOLS],
  marbles: [S.MBALL, S.MVERT],
  marbleTrail: [S.FADE],
  marbleLines: [S.MLINE, S.MVERT],
  marbleWall: [S.MBG],
  radar: [S.RADAR],
  tunnel: [S.TUNNEL],
  donut: [S.DONUT],
  tiles: [S.TILES],
  words: [S.WORDS],
  scan: [S.SCAN],
  pocket: [S.POCKET],
  dots: [S.DOTS],
  horizon: [HORIZON]
}
/** What each visual needs, the program that makes the final picture first. Same order as VISUALS. */
const NEEDS: string[][] = [
  ['scene'],
  ['scene'],
  ['pond', 'pondWater'],
  ['butterfly', 'butterflyTrail'],
  ['bars'],
  ['orb'],
  ['hologram'],
  ['turntable'],
  ['poster'],
  ['symbols'],
  ['marbles', 'marbleTrail', 'marbleLines', 'marbleWall'],
  ['radar'],
  ['tunnel'],
  ['donut'],
  ['tiles'],
  ['words'],
  ['scan'],
  ['pocket'],
  ['dots'],
  ['horizon']
]

// Pictures the programs read, by the name they use for it. The place in the list is its slot.
const TEXTURES = ['aud', 'art', 'prev', 'holo', 'ink', 'strip', 'vin', 'scr', 'glyph', 'word', 'over', 'pos', 'bcol', 'land', 'past', 'tint', 'strata'] as const
type TextureName = (typeof TEXTURES)[number]

interface Program {
  handle: WebGLProgram
  shaders: WebGLShader[]
  uniforms: Record<string, WebGLUniformLocation | null> | null
}

/** Widest picture drawn; bigger windows stretch it. Steps down by itself on a slow computer. */
const WIDTHS = [1600, 1280, 960, 720]

export function createStage(canvas: HTMLCanvasElement, events: StageEvents): Stage | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: true
  })
  if (!gl) return null
  const fine = !!gl.getExtension('EXT_color_buffer_float')
  gl.getExtension('OES_texture_float_linear')
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null

  let song: StageSong | null = null
  let visual = 0
  let disposed = false

  const live: Live = {
    song: null as unknown as StageSong,
    time: 0,
    T: 7,
    bass: 0,
    mid: 0,
    high: 0,
    kick: 0,
    kt: 9,
    rise: 0,
    spin: 0,
    bc: 0,
    ring: new Float32Array(6).fill(99),
    sn: 0,
    st: 0,
    colors: rgbPalette({ deep: [0.2, 0, 0], main: [0.5, 0, 0], second: [0.4, 0, 0], light: [0.9, 0, 0] }),
    sound: new Uint8Array(256 * 3),
    calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  /* ---------- programs ---------- */

  const programs = new Map<string, Program>()
  function start(name: string): Program {
    const known = programs.get(name)
    if (known) return known
    const [fragment, vertex = S.FULL] = PROGRAMS[name]
    const handle = gl!.createProgram()!
    const shaders = (
      [
        [gl!.VERTEX_SHADER, vertex],
        [gl!.FRAGMENT_SHADER, fragment]
      ] as const
    ).map(([type, source]) => {
      const shader = gl!.createShader(type)!
      gl!.shaderSource(shader, source)
      gl!.compileShader(shader)
      gl!.attachShader(handle, shader)
      return shader
    })
    gl!.linkProgram(handle)
    const program: Program = { handle, shaders, uniforms: null }
    programs.set(name, program)
    return program
  }

  /** Whether the graphics card has finished preparing it. Asking for more before that would freeze
   *  the window until it has. */
  const prepared = (name: string): boolean => {
    const { handle, uniforms } = start(name)
    return !!uniforms || !parallel || !!gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR)
  }

  function use(name: string): Record<string, WebGLUniformLocation | null> {
    const program = start(name)
    if (!program.uniforms) {
      if (!gl!.getProgramParameter(program.handle, gl!.LINK_STATUS) && !gl!.isContextLost()) {
        const log = program.shaders.map((shader) => gl!.getShaderInfoLog(shader)).join('\n')
        throw new Error(`${name}: ${log}\n${gl!.getProgramInfoLog(program.handle)}`)
      }
      program.uniforms = {}
      const count = gl!.getProgramParameter(program.handle, gl!.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < count; i++) {
        const { name: uniform } = gl!.getActiveUniform(program.handle, i)!
        program.uniforms[uniform] = gl!.getUniformLocation(program.handle, uniform)
      }
    }
    gl!.useProgram(program.handle)
    return program.uniforms
  }

  /* ---------- pictures ---------- */

  const textures: Partial<Record<TextureName, WebGLTexture>> = {}
  const slot = (name: TextureName): number => gl.TEXTURE0 + TEXTURES.indexOf(name)

  interface TextureLook {
    mipmaps?: boolean
    repeat?: boolean
    sharp?: boolean
  }

  function makeTexture({ mipmaps, repeat, sharp }: TextureLook): WebGLTexture {
    const texture = gl!.createTexture()!
    gl!.bindTexture(gl!.TEXTURE_2D, texture)
    const min = sharp ? gl!.NEAREST : mipmaps ? gl!.LINEAR_MIPMAP_LINEAR : gl!.LINEAR
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, min)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, sharp ? gl!.NEAREST : gl!.LINEAR)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, repeat ? gl!.REPEAT : gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    return texture
  }

  function bind(name: TextureName, look: TextureLook): void {
    gl!.activeTexture(slot(name))
    if (textures[name]) gl!.bindTexture(gl!.TEXTURE_2D, textures[name]!)
    else textures[name] = makeTexture(look)
  }

  /** Sends a drawn picture to the graphics card. `cutout` is for pictures with see-through parts. */
  function send(name: TextureName, picture: TexImageSource, look: TextureLook & { cutout?: boolean } = {}): void {
    bind(name, look)
    gl!.pixelStorei(gl!.UNPACK_FLIP_Y_WEBGL, true)
    gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!look.cutout)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, picture)
    if (look.mipmaps) gl!.generateMipmap(gl!.TEXTURE_2D)
    gl!.pixelStorei(gl!.UNPACK_FLIP_Y_WEBGL, false)
    gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }

  /** Two canvases for visuals that build on their own last picture (water, trails): read one, draw
   *  the other, swap. */
  let pair: { w: number; h: number; textures: WebGLTexture[]; targets: WebGLFramebuffer[]; now: number } | null = null
  function dropPair(): void {
    pair?.textures.forEach((texture) => gl!.deleteTexture(texture))
    pair?.targets.forEach((target) => gl!.deleteFramebuffer(target))
    pair = null
  }
  function needPair(w: number, h: number): NonNullable<typeof pair> {
    if (pair && pair.w === w && pair.h === h) return pair
    dropPair()
    pair = { w, h, textures: [], targets: [], now: 0 }
    gl!.activeTexture(slot('prev'))
    for (let i = 0; i < 2; i++) {
      const texture = makeTexture({})
      if (fine) gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, w, h, 0, gl!.RGBA, gl!.HALF_FLOAT, null)
      else gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
      const target = gl!.createFramebuffer()!
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, target)
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, 0)
      gl!.clearColor(0, 0, 0, 1)
      gl!.clear(gl!.COLOR_BUFFER_BIT)
      pair.textures.push(texture)
      pair.targets.push(target)
    }
    return pair
  }

  /* ---------- drawing ---------- */

  const marbles = new MarbleField()
  const pocket = new PocketScreen()
  const scan = new ScanLayer()
  const sheet = (): HTMLCanvasElement => document.createElement('canvas')
  const inkSheet = sheet()
  const stripSheet = sheet()
  const recordSheet = sheet()
  const screenSheet = sheet()
  const hologramSheet = sheet()
  const overSheet = sheet()
  let inkKey = ''
  let wordKey = -1
  let stripShape = 20
  let wordShape = 10
  /** Drops for the Pond: where, how big, how strong. */
  let drops: [number, number, number, number][] = []

  function pass(
    name: string,
    target: WebGLFramebuffer | null,
    w: number,
    h: number,
    mode: number = gl!.TRIANGLES,
    count = 3
  ): void {
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, target)
    gl!.viewport(0, 0, w, h)
    const u = use(name)
    const set = (uniform: string, value: number): void => {
      if (u[uniform]) gl!.uniform1f(u[uniform], value)
    }
    if (u.R) gl!.uniform2f(u.R, canvas.width, canvas.height)
    set('split', split)
    if (u.geo && horizon) {
      const small = w === SMALL[0]
      const [W, H] = horizon.window
      gl!.uniform4f(u.geo, W, horizon.water, horizon.unit, small ? 0 : 1)
      gl!.uniform4fv(u.view, small ? [0, 0, W, H] : horizon.part)
      gl!.uniform1i(u.kind, horizon.scenery)
      gl!.uniform1f(u.headp, pastHead / PAST)
    }
    for (const key of ['T', 'bass', 'mid', 'high', 'kick', 'kt', 'rise', 'spin', 'sn', 'st'] as const) set(key, live[key])
    // There is always a picture; this tells the programs that look better plain than with a drawn
    // stand-in whether it's the song's own cover.
    set('hasArt', live.song.image ? 1 : 0)
    set('night', visual === 1 ? 1 : 0)
    set('prog', clamp(live.time / live.song.duration))
    set('bc', live.bc % 4096)
    set('stripA', stripShape)
    set('wordA', wordShape)
    set('rad', marbles.radius)
    set('lift', marbles.lift)
    set('lines', mode === gl!.LINES ? 1 : 0)
    if (u['ring[0]']) gl!.uniform1fv(u['ring[0]'], live.ring)
    if (u.lum) gl!.uniform2fv(u.lum, live.song.tones)
    if (u.scan) gl!.uniform3fv(u.scan, scan.at)
    ROLES.forEach((role, i) => {
      if (u[`C${i}`]) gl!.uniform3fv(u[`C${i}`], live.colors[role])
    })
    if (u['drop[0]']) {
      const all = new Float32Array(24)
      for (let i = 0; i < 6; i++) all.set(drops[i] ?? [-9, -9, 0.01, 0], i * 4)
      gl!.uniform4fv(u['drop[0]'], all)
    }
    TEXTURES.forEach((texture, i) => {
      const picture = texture === 'prev' ? pair?.textures[pair.now] : textures[texture]
      if (!u[texture] || !picture) return
      gl!.activeTexture(gl!.TEXTURE0 + i)
      gl!.bindTexture(gl!.TEXTURE_2D, picture)
      gl!.uniform1i(u[texture], i)
    })
    gl!.drawArrays(mode, 0, count)
  }

  /** The last seconds of sound, a column for each moment, going round. */
  let horizon: HorizonView | null = null
  /** How far the land's own colors have come through (0-1), and where that's going. */
  let split = 0
  let splitGoal = 0
  const past = new Uint8Array(PAST * PAST_ROWS)
  let pastHead = 0
  let pastOwed = 0
  /** Comes up slowly after a jump, so the light in the sky never starts with a hard edge. */
  let pastGain = 0
  let turn = 0
  function remember(dt: number): void {
    pastOwed += (dt * PAST) / PAST_SECONDS
    pastGain = Math.min(1, pastGain + dt / 1.6)
    while (pastOwed >= 1) {
      pastOwed--
      pastHead = (pastHead + 1) % PAST
      for (let j = 0; j < PAST_ROWS; j++) past[j * PAST + pastHead] = live.sound[Math.floor((j * 256) / PAST_ROWS)] * pastGain * pastGain
    }
  }

  /** Everything that is printed once per song and size instead of drawn per frame. */
  function print(w: number, h: number): void {
    const { song: s } = live
    const key = [s.id, visual, w, h, s.levels ? 1 : 0, Math.round(s.duration), s.bpm, ...s.tags].join()
    if (key === inkKey) return
    inkKey = key
    inkSheet.width = w
    inkSheet.height = h
    const x = inkSheet.getContext('2d')!
    if (visual === TURNTABLE) {
      printRecord(recordSheet, live)
      send('vin', recordSheet, { mipmaps: true, cutout: true })
      printDeck(x, w, h, live)
    } else printPoster(x, w, h, live)
    send('ink', inkSheet, { cutout: true })
    stripShape = printStrip(stripSheet, live)
    send('strip', stripSheet, { mipmaps: true, repeat: true, cutout: true })
  }

  function drawMarbles(steps: number, w: number, h: number): void {
    const aspect = w / h
    marbles.begin(live, aspect)
    if (marbles.colorsChanged) {
      marbles.colorsChanged = false
      bind('bcol', { sharp: true })
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, SIDE, SIDE, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, marbles.colors)
    }
    const sendSpots = (): void => {
      bind('pos', { sharp: true })
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA32F, SIDE, SIDE, 0, gl!.RGBA, gl!.FLOAT, marbles.spots)
    }
    const trail = needPair(Math.round(w * 0.6), Math.round(h * 0.6))
    for (let i = 0; i < steps; i++) {
      marbles.step(live, aspect, i === 0)
      const target = trail.targets[1 - trail.now]
      pass('marbleTrail', target, trail.w, trail.h)
      sendSpots()
      gl!.enable(gl!.BLEND)
      gl!.blendFunc(gl!.ONE, gl!.ONE)
      if (marbles.age < 2.6 || i === steps - 1) pass('marbleLines', target, trail.w, trail.h, gl!.LINES, BALLS * 2)
      gl!.disable(gl!.BLEND)
      trail.now = 1 - trail.now
    }
    if (!steps) sendSpots()
    pass('marbleWall', null, w, h)
    gl!.enable(gl!.BLEND)
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
    pass('marbles', null, w, h, gl!.POINTS, BALLS)
    gl!.disable(gl!.BLEND)
  }

  /** Draws one picture; `steps` is how many 60ths of a second have gone by, for the visuals that
   *  build on their last picture. Returns false when the visual isn't prepared yet. */
  function paint(steps: number): boolean {
    if (!song || !NEEDS[visual].map(prepared).every(Boolean)) return false
    const box = canvas.parentElement!
    const k = Math.min(1, (WIDTHS[quality] * 0.75) / Math.sqrt(Math.max(1, box.clientWidth * box.clientHeight)))
    const w = Math.max(2, Math.round(box.clientWidth * k))
    const h = Math.max(2, Math.round(box.clientHeight * k))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    bind('aud', {})
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.R8, 256, 3, 0, gl!.RED, gl!.UNSIGNED_BYTE, live.sound)

    if (visual === HORIZON_SCENE) {
      if (!horizon || !textures.land) return false
      if (!audioEngine.isPaused()) remember(steps / 60)
      bind('past', { repeat: true })
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.R8, PAST, PAST_ROWS, 0, gl!.RED, gl!.UNSIGNED_BYTE, past)
      if (turn++ % 2 === 0 || !steps) {
        pass('horizon', null, SMALL[0], SMALL[1])
        events.onSmall?.()
      }
      pass('horizon', null, w, h)
      return true
    }
    if (visual === POND || visual === BUTTERFLY) {
      const scale = visual === POND ? 0.42 : 0.62
      const last = needPair(Math.round(w * scale), Math.round(h * scale))
      for (let i = 0; i < steps; i++) {
        pass(visual === POND ? 'pondWater' : 'butterflyTrail', last.targets[1 - last.now], last.w, last.h)
        last.now = 1 - last.now
        drops = []
      }
    }
    const part = live.song.bpm ? 480 / live.song.bpm : 4
    live.sn = Math.floor(live.time / part)
    live.st = live.time - live.sn * part

    if (visual === MARBLES) {
      drawMarbles(steps, w, h)
      return true
    }
    if (visual === HOLOGRAM) {
      drawHologram(hologramSheet, live, w, h)
      send('holo', hologramSheet)
    }
    if (visual === TURNTABLE) {
      drawScreen(screenSheet, live)
      send('scr', screenSheet, { mipmaps: true })
    }
    if (visual === TURNTABLE || visual === POSTER) print(w, h)
    if (visual === SYMBOLS && !textures.glyph) send('glyph', drawSigns(), { mipmaps: true })
    if (visual === WORDS && wordKey !== live.song.id) {
      wordKey = live.song.id
      const word = drawWord(live.song.title)
      wordShape = word.width / word.height
      send('word', word, { mipmaps: true, repeat: true })
    }
    if (visual === SCAN) {
      scan.draw(overSheet, live, w, h, steps)
      send('over', overSheet, { cutout: true })
    }
    if (visual === POCKET) {
      pocket.draw(overSheet, live)
      send('over', overSheet)
    }
    pass(NEEDS[visual][0], null, w, h)
    return true
  }

  /* ---------- listening ---------- */

  const tap = audioEngine.openVisualTap()
  const spectrum = new Uint8Array(tap.analyser.frequencyBinCount)
  const wave = new Uint8Array(tap.analyser.fftSize)
  const hertz = tap.sampleRate / tap.analyser.fftSize
  const falling = new Float32Array(256)
  // The loudest each band has been lately: levels are read next to it, so quiet songs move too.
  let top = { bass: 0.3, mid: 0.3, high: 0.2 }
  let usualBass = 0
  let loudest = 0.2
  let loudNow = 0
  /** The song changed or jumped, so `rise` shouldn't ease from the old place. */
  let jumped = true
  /** Something has been heard since the stage opened. Before that a paused song still gets a
   *  lively picture, from its measured levels. */
  let heard = false
  /** For counting beats on when the bass never lets up: the last heard beat, and how many since. */
  let beatAt = 0
  let beatsCounted = 0

  function hear(dt: number): void {
    const time = audioEngine.getCurrentTime()
    const playing = !audioEngine.isPaused()
    live.time = time
    const { sound } = live
    const s = live.song
    const duration = audioEngine.getDuration()
    if (duration > 0 && audioEngine.getCurrentTrackId() === s.id) s.duration = duration
    let bass = 0
    let mid = 0
    let high = 0
    if (playing) {
      heard = true
      tap.analyser.getByteFrequencyData(spectrum)
      tap.analyser.getByteTimeDomainData(wave)
      const band = (from: number, to: number): number => {
        let sum = 0
        let n = 0
        for (let i = Math.max(1, Math.round(from / hertz)); i <= to / hertz; i++) {
          sum += spectrum[i]
          n++
        }
        return sum / n / 255
      }
      bass = band(35, 150)
      mid = band(250, 2200)
      high = band(3500, 11000)
      for (let i = 0; i < 256; i++) {
        // 42 Hz to 12.6 kHz, evenly spaced to the ear.
        const at = (42 * Math.pow(300, i / 255)) / hertz
        const j = Math.floor(at)
        const v = (spectrum[j] * (1 - at + j) + spectrum[Math.min(spectrum.length - 1, j + 1)] * (at - j)) / 255
        sound[i] = 255 * clamp(Math.pow(v, 1.5) * (1.02 + (0.35 * i) / 255))
        sound[256 + i] = wave[i * 4]
      }
    } else {
      const shown = heard ? 0 : 1
      if (s.levels) {
        const at = clamp(Math.floor((time / s.duration) * SLICES), 0, SLICES - 1)
        const [l, m, h] = s.levels.totals.map((total) => levelBetween(total, at, at + 1))
        bass = clamp(l * 1.5) * shown
        mid = clamp(m * 2) * shown
        high = clamp(h * 5) * shown
      } else {
        bass = 0.45 * shown
        mid = 0.4 * shown
        high = 0.3 * shown
      }
      for (let i = 0; i < 256; i++) {
        const u = i / 255
        const curve =
          bass * Math.exp(-u * 5) +
          mid * 0.8 * Math.exp(-(((u - 0.45) / 0.25) ** 2)) +
          high * 0.6 * Math.exp(-(((u - 0.85) / 0.2) ** 2))
        const v = curve * (0.72 + 0.28 * Math.sin(i * 1.7) * Math.sin(i * 0.37))
        sound[i] = Math.max(heard ? sound[i] * 0.9 : 0, 255 * clamp(v))
        sound[256 + i] = 128 + 90 * (bass * 0.6 + mid * 0.5) * Math.sin(i * 0.11) * Math.sin(i * 0.031 + 1)
      }
    }
    for (let i = 0; i < 256; i++) {
      falling[i] = Math.max(sound[i], falling[i] - dt * 95)
      sound[512 + i] = falling[i]
    }

    const fade = Math.exp(-dt * 0.12)
    top = {
      bass: Math.max(bass, 0.12, top.bass * fade),
      mid: Math.max(mid, 0.12, top.mid * fade),
      high: Math.max(high, 0.12, top.high * fade)
    }
    const on = playing || !heard ? 1 : 0
    const nowBass = clamp(bass / top.bass) ** 1.6 * on
    const nowMid = clamp(mid / top.mid) ** 1.4 * on
    const nowHigh = clamp(high / top.high) ** 1.5 * on
    // Quick up, slow down.
    const follow = (from: number, to: number, up: number, down: number): number =>
      from + (to - from) * (1 - Math.exp(-dt * (to > from ? up : down)))
    live.bass = follow(live.bass, nowBass, 16, 5)
    live.mid = follow(live.mid, nowMid, 9, 3.5)
    live.high = follow(live.high, nowHigh, 14, 5)

    // A beat is a clear jump in the bass. When the bass never lets up there is no jump to hear, so
    // beats are counted on from the last heard one at the song's own tempo.
    live.kt += dt
    for (let i = 0; i < 6; i++) live.ring[i] += dt
    const beat = s.bpm ? 60 / s.bpm : 0
    const byEar = bass > usualBass * 1.13 + 0.02 && live.kt > 0.27
    if (playing && (byEar || time < beatAt)) {
      beatAt = time
      beatsCounted = 0
    }
    const nth = beat ? Math.floor((time - beatAt) / beat + 0.04) : 0
    const counted = !byEar && nowBass > 0.5 && nth > beatsCounted && live.kt > (beat * 0.6) / audioEngine.getPlaybackRate()
    if (nth > beatsCounted) beatsCounted = nth
    if (playing && (byEar || counted)) {
      live.kick = 1
      live.kt = 0
      live.bc++
      live.ring.copyWithin(1, 0, 5)
      live.ring[0] = 0
      drops.push([
        0.5 + (Math.random() - 0.5) * 0.86,
        0.5 + (Math.random() - 0.5) * 0.8,
        0.02 + 0.012 * nowBass,
        0.42 + 0.4 * nowBass
      ])
    } else live.kick *= Math.exp(-dt * 5.5)
    if (playing && Math.random() < dt * 7 * nowHigh * nowHigh) drops.push([Math.random(), Math.random(), 0.009, 0.22])
    if (drops.length > 6) drops = drops.slice(-6)
    usualBass += (bass - usualBass) * (1 - Math.exp(-dt * 6))

    // How far the song has opened up right now, next to its own loudest parts: from the measured
    // levels when they're there, by ear until then.
    let open: number
    if (s.levels) open = smooth(0.3, 0.92, loudAt(s.levels, s.duration, time + 0.6, 1.6) / s.levels.top)
    else {
      loudNow += (Math.hypot(bass, mid, high) - loudNow) * (1 - Math.exp(-dt * 2))
      loudest = Math.max(loudNow, loudest * Math.exp(-dt * 0.02), 0.2)
      open = smooth(0.45, 0.97, loudNow / loudest)
    }
    live.rise += (open - live.rise) * (1 - Math.exp(-dt * (jumped ? 60 : 0.9)))
    jumped = false

    if (live.calm) {
      live.kick = 0
      live.bc = 0
      live.ring.fill(99)
    }
  }

  /* ---------- the loop ---------- */

  let frameId = 0
  let last = 0
  /** Seconds of movement left after a pause, so things come to rest instead of freezing. */
  let tail = 0
  let owed = 0
  /** The picture on screen isn't the current visual yet (the graphics card is still preparing it). */
  let stale = true
  let quality = 0
  let slow = 0
  let timed = 0
  let broken = false

  function fail(error: unknown): void {
    console.error('[now playing]', error)
    broken = true
    if (!gl!.isContextLost()) events.onBroken(visual)
  }

  function draw(steps: number): void {
    if (broken) return
    try {
      if (paint(steps)) stale = false
    } catch (error) {
      fail(error)
    }
  }

  function frame(now: number): void {
    frameId = requestAnimationFrame(frame)
    const gap = (now - last) / 1000
    // At most about 60 pictures a second, also on faster monitors, and half that while another
    // program is in front: that one may need the graphics card more.
    if (gap < (document.hasFocus() ? 0.0155 : 0.031)) return
    last = now
    const dt = Math.min(0.05, gap)
    const paused = audioEngine.isPaused()
    tail = paused ? tail - gap : 1.6
    const rest = paused ? clamp(tail / 1.6) : 1
    const speed = live.calm ? 0.3 : 1
    hear(dt)
    live.T += dt * speed * (0.55 + 0.55 * live.rise + 0.35 * live.mid) * rest
    live.spin -= dt * 1.05 * speed * rest * rest
    const target = rgbPalette(live.song.palette)
    const ease = 1 - Math.exp(-dt * 4)
    for (const role of ROLES) {
      live.colors[role] = live.colors[role].map((v, i) => v + (target[role][i] - v) * ease) as Rgb
    }
    split += (splitGoal - split) * ease
    if (stale) {
      still()
    } else {
      owed += dt * 60
      const steps = Math.min(3, Math.floor(owed))
      owed -= steps
      draw(steps)
    }
    watchSpeed(gap)
    if ((paused && tail <= 0 && !stale) || broken) stop()
  }

  /** Steps the picture size down when this computer can't keep up. */
  function watchSpeed(gap: number): void {
    if (gap > 0.25 || document.hidden || !document.hasFocus()) return
    timed += gap
    if (gap > 0.026) slow += gap
    if (timed < 4) return
    if (slow / timed > 0.6 && quality < WIDTHS.length - 1) quality++
    timed = slow = 0
  }

  const go = (): void => {
    if (frameId || !song || disposed) return
    last = performance.now()
    frameId = requestAnimationFrame(frame)
  }
  const stop = (): void => {
    cancelAnimationFrame(frameId)
    frameId = 0
  }

  /** A first picture of a visual that would normally build up over time. */
  function still(): void {
    draw(visual === BUTTERFLY ? 70 : visual === POND ? 26 : visual === MARBLES ? 170 : visual === SCAN ? 60 : 1)
  }

  /** Redraws when nothing is moving. */
  function show(): void {
    if (!song || disposed) return
    if (frameId) return
    hear(0.4)
    live.colors = rgbPalette(song.palette)
    split = splitGoal
    still()
    // Not prepared yet: keep asking.
    if (stale && !broken) go()
  }

  const unlisten = audioEngine.onPlayPauseChange(() => {
    if (!audioEngine.isPaused()) go()
  })
  // Jumping to another place while paused.
  const unlistenTime = audioEngine.onTimeUpdate(() => {
    if (!audioEngine.isPaused() || frameId) return
    jumped = true
    show()
  })
  const observer = new ResizeObserver(() => show())
  observer.observe(canvas.parentElement!)
  const onContextLost = (event: Event): void => {
    event.preventDefault()
    stop()
    if (!disposed) events.onLost()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)
  gl.bindVertexArray(gl.createVertexArray())

  // Prepare the other visuals one by one in the background, so switching is instant.
  const waiting = Object.keys(PROGRAMS)
  const prepare = setInterval(() => {
    if (document.hidden || stale) return
    const name = waiting.find((key) => !programs.has(key))
    if (name) start(name)
    else clearInterval(prepare)
  }, 250)

  return {
    setSong(next) {
      const first = !song
      song = live.song = next
      if (first) live.colors = rgbPalette(next.palette)
      jumped = true
      top = { bass: 0.3, mid: 0.3, high: 0.2 }
      loudest = 0.2
      beatAt = 0
      beatsCounted = 0
      send('art', next.cover as TexImageSource, { mipmaps: true })
      if (audioEngine.isPaused()) show()
      else go()
    },
    setVisual(next) {
      if (next === visual && !stale) return
      visual = next
      broken = false
      stale = true
      dropPair()
      NEEDS[visual].forEach(start)
      if (audioEngine.isPaused()) show()
      else go()
    },
    setHorizon(view) {
      horizon = view
      show()
    },
    setLand(land, tint, strata) {
      bind('land', {})
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, LAND, 1, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, land)
      bind('tint', {})
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, tint.length / 4, 1, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, tint)
      splitGoal = strata ? 1 : 0
      if (strata) {
        bind('strata', {})
        gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, LAND, 1, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, strata)
      }
      show()
    },
    update(facts) {
      if (!song) return
      Object.assign(song, facts)
      show()
    },
    dispose() {
      disposed = true
      stop()
      clearInterval(prepare)
      unlisten()
      unlistenTime()
      observer.disconnect()
      tap.close()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
