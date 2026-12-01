// Aether Voyager: a magepunk airship in big pixels, hovering right of the words over a sea of cloud. An oxblood
// envelope with brass fittings, a wooden gondola, and under it an arcane crystal in a brass cage. Far left a
// floating island carries a beacon tower. Golden hour in light mode, moonlight in dark mode.
// While Claude works the crystal blazes, a rune ring turns round it, the propeller races and sparks trail.
// Pure string building: no DOM, no imports, the same output on every build.
//
// One unit is one big pixel: the frame is 160 by 100 of them, about 9 screen pixels each in a 1440 wide window.

import type { Engine } from '../types'

const W = 160
const H = 100
const HORIZON = 78

/**
 * The airship's centre and the envelope's half length and height. Sized to fit the gap between the conversation
 * (to about x 125) and the right edge of a 3:2 window (about x 155), so none of it sits behind the words.
 */
const SHIP = { x: 140, y: 30, a: 12, b: 6 }
/** The gondola: its top row, and its half width either side of the ship's centre. */
const DECK = { top: SHIP.y + SHIP.b + 3, half: 8 }
const CORE = { x: SHIP.x, y: DECK.top + 9 }
const PROP = { x: SHIP.x - DECK.half - 4, y: DECK.top + 2 }
const ORB = { x: 28, y: 19, r: 5.5 }
const ISLE = { x: 22, y: 66, rx: 13 }
/** Where the conversation column falls, measured in the app with the sidebar shut: kept calm. */
const COLUMN = { x0: 34, x1: 126 }
const PENNANT = { x: SHIP.x - 4, y: SHIP.y - SHIP.b - 5 }
/** The lantern hung from the prow. */
const LAMP = { x: SHIP.x + DECK.half + 3, y: DECK.top + 3 }

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function bayer(x: number, y: number): number {
  return ((BAYER4[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] ?? 0) + 0.5) / 16
}

/** A repeatable stream of numbers in [0, 1). */
function random(seed: number): () => number {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

/** Picks one of a ramp of inks for a lightness in [0, 1], ordered-dithering between neighbours. */
function tone(ramp: readonly string[], lum: number, x: number, y: number, soft = 0.35): string {
  const place = clamp(lum, 0, 0.999) * ramp.length
  const band = Math.floor(place)
  const frac = place - band
  // Only the last `soft` of each band dithers into the next, so most of each band is flat colour.
  const mix = clamp((frac - (1 - soft)) / soft, 0, 1)

  return ramp[Math.min(mix > bayer(x, y) ? band + 1 : band, ramp.length - 1)] ?? ramp[0] ?? ''
}

/** A frame of big pixels, each holding a class name or nothing; a later set paints over an earlier one. */
class Grid {
  private readonly cells: (string | undefined)[] = new Array(W * H).fill(undefined)

  set(x: number, y: number, ink: string): void {
    const cx = Math.round(x)
    const cy = Math.round(y)

    if (cx >= 0 && cy >= 0 && cx < W && cy < H) this.cells[cy * W + cx] = ink
  }

  get(x: number, y: number): string | undefined {
    return x >= 0 && y >= 0 && x < W && y < H ? this.cells[y * W + x] : undefined
  }

  rect(x0: number, y0: number, x1: number, y1: number, ink: string): void {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) this.set(x, y, ink)
    }
  }

  /** A dark outline round everything drawn, one pixel outside it, in `ink`. */
  outline(ink: string, keep: (x: number, y: number) => boolean = () => true): void {
    const add: [number, number][] = []

    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (this.get(x, y) !== undefined || !keep(x, y)) continue

        const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.get(x + (dx ?? 0), y + (dy ?? 0)) !== undefined)

        if (touches) add.push([x, y])
      }
    }

    for (const [x, y] of add) this.set(x, y, ink)
  }

  /** One path per class, each a run of cells along a row, shifted by (dx, dy). */
  paths(dx = 0, dy = 0): string {
    const runs = new Map<string, string[]>()

    for (let y = 0; y < H; y += 1) {
      let x = 0

      while (x < W) {
        const ink = this.cells[y * W + x]

        if (ink === undefined) {
          x += 1
          continue
        }

        let end = x + 1

        while (end < W && this.cells[y * W + end] === ink) end += 1

        const list = runs.get(ink) ?? []
        list.push(`M${x + dx} ${y + dy}h${end - x}v1h-${end - x}z`)
        runs.set(ink, list)
        x = end
      }
    }

    return [...runs].map(([ink, list]) => `<path class="${ink}" d="${list.join('')}"/>`).join('')
  }
}

// ---------------------------------------------------------------- sky, orb, stars

function sky(): Grid {
  const grid = new Grid()
  const ramp = ['k0', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6']

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      // The sky warms toward the sun (or pales toward the moon) as well as toward the cloud line.
      const near = Math.max(0, 1 - Math.hypot((x - ORB.x) / 1.4, y - ORB.y) / 62)
      const lum = Math.min(y / HORIZON, 1) * 0.9 + near * near * 0.32

      grid.set(x, y, tone(ramp, lum, x, y, 0.3))
    }
  }

  // The sun or the moon in two stepped halos; craters show only by night.
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 60; x += 1) {
      const d = Math.hypot(x - ORB.x, y - ORB.y)

      if (d <= ORB.r) grid.set(x, y, 'mn')
      else if (d <= ORB.r + 1.5) grid.set(x, y, 'mg')
      else if (d <= ORB.r + 3.5) grid.set(x, y, 'mh')
    }
  }

  for (const [dx, dy] of [[-2, -1], [-1, -1], [1, 2], [2, -2], [-1, 2], [2, 1]] as const) grid.set(ORB.x + dx, ORB.y + dy, 'mc')

  return grid
}

function stars(): string {
  const r = random(42)
  const groups = [new Grid(), new Grid(), new Grid(), new Grid()]
  let placed = 0

  while (placed < 70) {
    const x = Math.floor(r() * W)
    const y = Math.floor(r() * 56)

    if (Math.hypot(x - ORB.x, y - ORB.y) < 13 || Math.hypot((x - SHIP.x) / 20, (y - SHIP.y) / 16) < 1) continue

    const grid = groups[r() < 0.35 ? Math.floor(r() * 3) : 3] ?? new Grid()

    // Behind the words the stars stay faint, so no bright point sits under a letter.
    const behindWords = x >= COLUMN.x0 && x <= COLUMN.x1

    grid.set(x, y, behindWords ? 'sd' : r() < 0.18 ? 'sw' : 'st')

    if (!behindWords && r() < 0.1) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) grid.set(x + dx, y + dy, 'sa')
    }

    placed += 1
  }

  return `<g class="stars">${groups.map((grid, i) => `<g class="${i < 3 ? `tw t${i}` : ''}">${grid.paths()}</g>`).join('')}</g>`
}

/** Shafts of sunlight fanning down and right from the sun, solid wedges in three falling strengths. Day only. */
function rays(): string {
  const grid = new Grid()

  for (let y = 0; y < 76; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const d = Math.hypot(x - ORB.x, y - ORB.y)
      const angle = Math.atan2(y - ORB.y, x - ORB.x)

      if (d < ORB.r + 5 || d > 100 || angle < 0.08 || angle > 1.3) continue

      // Shafts of uneven width, so the fan doesn't read as a pattern.
      const index = Math.floor(angle / 0.17)
      const phase = angle / 0.17 - index

      if (phase < 0.18 + ((index * 37) % 5) * 0.06) grid.set(x, y, d < 40 ? 'ry0' : d < 70 ? 'ry1' : 'ry2')
    }
  }

  return `<g class="day"><g class="rays">${grid.paths()}</g></g>`
}

/** High thin cirrus, lit from beneath by the low sun, or silvered by the moon. Wraps the frame's width. */
function cirrus(): Grid {
  const grid = new Grid()
  const streaks: readonly (readonly [number, number, number])[] = [
    [38, 9, 26], [72, 5, 15], [94, 13, 19], [146, 7, 24], [6, 34, 13], [56, 41, 17],
  ]

  for (const [x0, y, length] of streaks) {
    for (let i = 0; i < length; i += 1) {
      const x = (x0 + i) % W
      const t = i / (length - 1)
      const end = t < 0.12 || t > 0.85

      grid.set(x, y, end ? 'ci0' : 'ci1')

      if (t > 0.25 && t < 0.7) grid.set((x + 3) % W, y + 1, 'ci0')
    }
  }

  return grid
}

// ---------------------------------------------------------------- clouds

type Puff = { x: number; y: number; r: number }

/**
 * A bank of cloud as a union of puffs that wraps across the frame's width, so two copies side by side drift
 * with no seam. Lit from above: each cell's light is how near it is to the top of the highest puff over it.
 */
function cloudBank(
  seed: number,
  base: number,
  count: number,
  rMin: number,
  rMax: number,
  inks: readonly string[],
  squash: number,
  rim: string,
): Grid {
  const r = random(seed)
  const puffs: Puff[] = []

  let x = r() * 10

  for (let i = 0; i < count; i += 1) {
    // Mostly low puffs, now and then a towering head with a smaller one riding its shoulder.
    const tower = r() < 0.22
    const radius = (rMin + r() * (rMax - rMin)) * (tower ? 1.7 : 1)

    puffs.push({ x, y: base - radius * (tower ? 0.75 : 0.3) + r() * 3, r: radius })

    if (tower) puffs.push({ x: x + radius * 0.8, y: base - radius * 0.55, r: radius * 0.6 })

    x = (x + (W / count) * (0.55 + r() * 0.9)) % W
  }

  const grid = new Grid()

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let lum = -1

      for (const puff of puffs) {
        const dx = Math.min(Math.abs(x - puff.x), W - Math.abs(x - puff.x))
        const dy = (y - puff.y) / squash

        if (Math.hypot(dx, dy) <= puff.r) {
          // Lightest at the puff's crown, darker toward its middle and below.
          lum = Math.max(lum, 1 - (y - (puff.y - puff.r * squash)) / (puff.r * squash * 1.6))
        }
      }

      if (lum < 0 && y >= base) lum = 0.12 - (y - base) * 0.01

      if (lum > -1) grid.set(x, y, tone(inks, clamp(lum, 0, 1), x, y, 0.4))
    }
  }

  // Rim light: the top edge of every puff, and its left flank toward the low sun or moon.
  const edge: [number, number][] = []

  for (let y = 1; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (grid.get(x, y) === undefined) continue

      const top = grid.get(x, y - 1) === undefined
      const left = grid.get((x - 1 + W) % W, y) === undefined && grid.get(x, y - 2) === undefined

      if (top || left) edge.push([x, y])
    }
  }

  for (const [x, y] of edge) grid.set(x, y, rim)

  return grid
}

/** Two copies of a bank, side by side, in a group that slides one frame width to the left and repeats. */
function drift(grid: Grid, name: string): string {
  return `<g class="drift ${name}">${grid.paths()}${grid.paths(W)}</g>`
}

// ---------------------------------------------------------------- the floating island

function island(): Grid {
  const grid = new Grid()
  const r = random(77)
  const jag = Array.from({ length: 40 }, () => r())
  const rock = ['r0', 'r1', 'r2', 'r3']

  // The rock: a jagged cone hanging under a flat top, lit from the left.
  for (let x = ISLE.x - ISLE.rx; x <= ISLE.x + ISLE.rx; x += 1) {
    const u = (x - ISLE.x) / ISLE.rx
    const depth = Math.round(15 * Math.pow(1 - u * u, 0.8) + ((jag[x - ISLE.x + ISLE.rx] ?? 0) - 0.5) * 4)

    for (let y = ISLE.y; y <= ISLE.y + depth; y += 1) {
      const down = (y - ISLE.y) / Math.max(depth, 1)
      grid.set(x, y, tone(rock, 0.78 - (u + 1) * 0.3 - down * 0.25, x, y))
    }

    // Grass over the top edge, a little ragged.
    grid.set(x, ISLE.y - 1, (jag[(x * 7) % 40] ?? 0) < 0.3 ? 'g2' : 'g1')
    grid.set(x, ISLE.y, 'g0')

    if ((jag[(x * 3) % 40] ?? 0) > 0.75 && Math.abs(u) < 0.85) grid.set(x, ISLE.y - 2, 'g1')
  }

  // Rim light down the rock's sunward flank, roots hanging from its underside, crystal veins glinting in it.
  const rimmed: [number, number][] = []

  for (let y = ISLE.y + 1; y < H; y += 1) {
    for (let x = ISLE.x - ISLE.rx; x <= ISLE.x; x += 1) {
      if (grid.get(x, y) !== undefined && grid.get(x - 1, y) === undefined) rimmed.push([x, y])
    }
  }

  for (const [x, y] of rimmed) grid.set(x, y, 'rr')

  for (const [dx, length, kink] of [[-9, 3, -1], [-5, 4, 1], [-1, 2, 0], [4, 4, -1], [8, 3, 1]] as const) {
    const x = ISLE.x + dx
    let y = ISLE.y

    while (grid.get(x, y + 1) !== undefined) y += 1

    for (let k = 1; k <= length; k += 1) grid.set(k > 2 ? x + kink : x, y + k, 'rt')
  }

  for (const [dx, dy, ink] of [[-5, 4, 'c2'], [-4, 5, 'c1'], [2, 8, 'c3'], [3, 8, 'c2'], [3, 9, 'c1'], [-1, 11, 'c2']] as const) {
    grid.set(ISLE.x + dx, ISLE.y + dy, ink)
  }

  // The beacon tower: stone lit on the left, a copper cone roof, two lamplit windows.
  const tx = ISLE.x - 3

  for (let y = ISLE.y - 15; y < ISLE.y - 1; y += 1) {
    grid.set(tx, y, 'w2')
    grid.set(tx + 1, y, 'w1')
    grid.set(tx + 2, y, 'w1')
    grid.set(tx + 3, y, 'w0')
  }

  for (let k = 0; k < 5; k += 1) {
    const y = ISLE.y - 16 - k
    const half = 2.5 - k * 0.5

    for (let x = Math.round(tx + 1.5 - half); x <= Math.round(tx + 1.5 + half); x += 1) grid.set(x, y, x <= tx + 1 ? 'cu1' : 'cu0')
  }

  grid.set(tx + 1, ISLE.y - 11, 'lw')
  grid.set(tx + 2, ISLE.y - 6, 'lw')

  // A small tree and a bush.
  grid.rect(ISLE.x + 6, ISLE.y - 3, ISLE.x + 6, ISLE.y - 2, 'tk')
  grid.rect(ISLE.x + 4, ISLE.y - 7, ISLE.x + 8, ISLE.y - 4, 'g1')
  grid.rect(ISLE.x + 5, ISLE.y - 8, ISLE.x + 7, ISLE.y - 8, 'g2')
  grid.set(ISLE.x + 4, ISLE.y - 7, 'g2')
  grid.rect(ISLE.x + 9, ISLE.y - 3, ISLE.x + 10, ISLE.y - 2, 'g1')

  grid.outline('io')

  return grid
}

/**
 * The lighthouse lamp at the tower top, which says whose move it is. While Claude works it is banked low; when
 * Claude has finished and waits for you it burns steady; when Claude has asked you something it flashes a signal.
 * Drawn in solid pixels only: a see-through warm glow over the night sky turns grey.
 */
function beacon(engine: Engine): string {
  const x = ISLE.x - 2
  const y = ISLE.y - 23
  const lamp = new Grid()

  if (engine === 'busy') {
    lamp.rect(x - 1, y, x, y, 'l1')

    return lamp.paths()
  }

  lamp.rect(x - 1, y - 1, x, y + 1, 'l2')
  lamp.rect(x - 1, y, x, y, 'l3')

  // A sparkle round the lamp: short arms while it waits, long arms and diagonals while it signals.
  const signal = engine === 'asking'
  const arms = new Grid()
  const reach = signal ? 4 : 2

  for (let k = 2; k <= reach; k += 1) {
    const ink = k === 2 ? 'l2' : 'l1'

    arms.set(x - 1 - k + 1, y, ink)
    arms.set(x + k, y, ink)
    arms.set(x, y - k, ink)
    arms.set(x - 1, y - k, ink)
  }

  if (signal) {
    for (const [dx, dy] of [[-3, -3], [2, -3], [-4, -2], [3, -2], [-3, 2], [2, 2]] as const) arms.set(x + dx, y + dy, 'l1')
  }

  return `${lamp.paths()}<g class="${signal ? 'signal' : 'steady'}">${arms.paths()}</g>`
}

/** A thread of water falling from the island's lip, in two alternating frames. */
function waterfall(): string {
  const x = ISLE.x + ISLE.rx - 2
  const frames = [new Grid(), new Grid()]

  for (let y = ISLE.y + 1; y < 88; y += 1) {
    frames.forEach((grid, f) => {
      const on = (y + f) % 3 !== 0

      grid.set(x, y, on ? 'wa' : 'wb')

      if (y > 80 && (y + f) % 2 === 0) grid.set(x + ((y + f) % 4 === 0 ? 1 : -1), y, 'wb')
    })
  }

  return frames.map((grid, f) => `<g class="wf wf${f}">${grid.paths()}</g>`).join('')
}

// ---------------------------------------------------------------- the airship

function envelope(grid: Grid): void {
  const { x: ex, y: ey, a, b } = SHIP
  const canvas = ['e0', 'e1', 'e2', 'e3', 'e4']
  const tx = ex - a

  // Tail fins first, so the envelope covers their roots: swept back, brass on the trailing edge.
  for (const sign of [-1, 1] as const) {
    for (let k = 0; k < 5; k += 1) {
      const y = ey + sign * (2 + k)
      const lead = Math.round(tx + 7 - k * 1.2)
      const trail = Math.round(tx - 1 - k * 0.6)

      for (let x = trail; x <= lead; x += 1) {
        const edge = x === trail || (k === 4 && x <= trail + 2)

        grid.set(x, y, edge ? 'b2' : x === lead ? 'b0' : sign < 0 ? 'e1' : 'e0')
      }
    }
  }

  for (let y = ey - b - 1; y <= ey + b + 1; y += 1) {
    for (let x = ex - a - 1; x <= ex + a + 1; x += 1) {
      const u = (x - ex) / a
      const v = (y - ey) / b
      // A pointed tail and a round nose.
      const p = u < 0 ? 1.8 : 2.4
      const f = Math.pow(Math.abs(u), p) + v * v

      if (f > 1) continue

      // Light from the upper left; the rim rolls off into shadow.
      const lum = 0.64 - 0.18 * u - 0.55 * v - 0.38 * Math.pow(f, 4)
      // Gore seams: every fifth column, one flat step darker than the canvas around it.
      const seam = (x - ex) % 4 === 0 && f < 0.85
      const step = Math.floor(clamp(lum, 0, 0.999) * canvas.length)

      grid.set(x, y, seam ? (canvas[Math.max(step - 1, 0)] ?? 'e0') : tone(canvas, lum, x, y, 0.22))

      // Brass: nose cap, tail cap and a belly band.
      if (u > 0.9) grid.set(x, y, v < -0.1 ? 'b3' : 'b2')
      if (u < -0.95) grid.set(x, y, 'b1')
      if (y === ey + b - 2 && f < 0.95) grid.set(x, y, u < 0.1 ? 'b2' : 'b1')
    }
  }

  // A highlight streak along the crown.
  for (let x = ex - 8; x <= ex + 5; x += 1) if ((x - ex) % 4 !== 0) grid.set(x, ey - b + 1, 'e4')

  // The pennant's pole, standing from the crown, with a brass finial.
  for (let y = PENNANT.y; y <= ey; y += 1) if (grid.get(PENNANT.x, y) === undefined) grid.set(PENNANT.x, y, 'b1')
  grid.set(PENNANT.x, PENNANT.y - 1, 'b3')
}

/** The pennant streaming back from its pole, in three frames of a slow wave. */
function pennant(engine: Engine): string {
  const frames = 3
  const seconds = engine === 'busy' ? 0.3 : 0.5

  return Array.from({ length: frames }, (_, f) => {
    const grid = new Grid()

    for (let i = 0; i < 7; i += 1) {
      const x = PENNANT.x - 1 - i
      const off = Math.round(Math.sin(i * 0.9 - (f / frames) * Math.PI * 2) * Math.min(1, i / 3))
      const y = PENNANT.y + off

      grid.set(x, y, 'fl1')
      if (i < 4) grid.set(x, y + 1, 'fl2')
    }

    grid.outline('so', x => x < PENNANT.x)

    return `<g class="fg fg${f}" style="animation-delay:-${(((frames - f) % frames) * seconds).toFixed(2)}s">${grid.paths()}</g>`
  }).join('')
}

/** The guild sigil painted on the envelope: a ring round a single bright point. */
function sigil(ink: string): Grid {
  const grid = new Grid()
  const cx = SHIP.x + 5
  const cy = SHIP.y - 1

  for (let y = cy - 4; y <= cy + 4; y += 1) {
    for (let x = cx - 4; x <= cx + 4; x += 1) {
      const d = Math.hypot(x - cx, (y - cy) * 1.2)

      if (d > 1.9 && d < 3.1) grid.set(x, y, ink)
    }
  }

  for (const [dx, dy] of [[0, 0]] as const) {
    grid.set(cx + dx, cy + dy, ink)
  }

  return grid
}

function gondola(grid: Grid): void {
  const top = DECK.top
  const x0 = SHIP.x - DECK.half
  const x1 = SHIP.x + DECK.half

  // Rigging from the belly down to the rail.
  for (const x of [x0 + 2, x0 + 6, x1 - 6, x1 - 2]) {
    grid.set(x, top - 2, 'rg')
    grid.set(x, top - 1, 'rg')
  }

  // Rail, then planked hull narrowing to a brass keel, with a pointed prow.
  grid.rect(x0, top, x1 + 1, top, 'b2')
  grid.rect(x0, top + 1, x1 + 2, top + 1, 'd2')
  grid.rect(x0 + 1, top + 2, x1 + 1, top + 2, 'd1')
  grid.rect(x0 + 2, top + 3, x1, top + 3, 'd2')
  grid.rect(x0 + 3, top + 4, x1 - 2, top + 4, 'd0')
  grid.rect(x0 + 5, top + 5, x1 - 4, top + 5, 'b0')
  grid.set(x1 + 3, top + 1, 'b2')
  grid.set(x1 + 2, top, 'b2')

  // Portholes along the planking, brass-rimmed.
  for (const x of [x0 + 4, x0 + 8, x0 + 12]) {
    grid.set(x, top + 2, 'pw')
    grid.set(x - 1, top + 2, 'b1')
    grid.set(x + 1, top + 2, 'b1')
  }

  // A lantern hung from the tip of the prow.
  grid.set(LAMP.x, LAMP.y - 1, 'b0')
  grid.set(LAMP.x, LAMP.y, 'lw')
  grid.set(LAMP.x, LAMP.y + 1, 'b0')

  // The engine housing at the stern, and the shaft out to the propeller.
  grid.rect(x0 - 2, top + 1, x0, top + 3, 'b1')
  grid.set(x0 - 2, top + 1, 'b2')
  grid.rect(PROP.x + 1, PROP.y, x0 - 3, PROP.y, 'b0')
}

/** The crystal's brass cage hanging under the keel. */
function cage(grid: Grid): void {
  const { x, y } = CORE

  grid.rect(x - 2, y - 3, x + 2, y - 3, 'b2')
  grid.set(x, y - 4, 'b1')
  grid.rect(x - 2, y - 2, x - 2, y + 2, 'b1')
  grid.rect(x + 2, y - 2, x + 2, y + 2, 'b0')
  grid.rect(x - 1, y + 3, x + 1, y + 3, 'b2')
  grid.set(x, y + 4, 'b1')
}

function crystal(grid: Grid): void {
  const { x, y } = CORE

  grid.set(x, y - 2, 'c3')
  grid.rect(x - 1, y - 1, x + 1, y + 1, 'c2')
  grid.set(x - 1, y - 1, 'c3')
  grid.set(x, y - 1, 'c3')
  grid.set(x + 1, y + 1, 'c1')
  grid.set(x, y + 2, 'c1')
}

function hull(): Grid {
  const grid = new Grid()

  envelope(grid)
  gondola(grid)
  cage(grid)
  crystal(grid)
  grid.outline('so')

  return grid
}

/** The propeller seen edge-on: two blades foreshortening as they turn, a frame at a time. */
function propeller(engine: Engine): string {
  const lengths = [3, 2, 0, 2]

  return lengths
    .map((length, f) => {
      const grid = new Grid()

      for (let k = 1; k <= length; k += 1) {
        grid.set(PROP.x, PROP.y - k, f % 2 === 0 ? 'pb' : 'pc')
        grid.set(PROP.x, PROP.y + k, f % 2 === 0 ? 'pc' : 'pb')
      }

      if (length === 0) {
        grid.set(PROP.x - 1, PROP.y, 'pc')
      }

      grid.set(PROP.x, PROP.y, 'b3')

      if (engine === 'busy') {
        for (const dy of [-3, -2, 2, 3]) if (grid.get(PROP.x, PROP.y + dy) === undefined) grid.set(PROP.x, PROP.y + dy, 'pd')
      }

      return `<g class="pf pf${f}">${grid.paths()}</g>`
    })
    .join('')
}

/** Light round the crystal in stepped rings, on the sky and not on the ship. */
function coreGlow(engine: Engine, ship: Grid): string {
  const busy = engine === 'busy'
  const rings = busy ? [3.5, 6, 9] : [3, 5]
  const grid = new Grid()

  for (let y = CORE.y - 12; y <= CORE.y + 12; y += 1) {
    for (let x = CORE.x - 16; x <= CORE.x + 16; x += 1) {
      const d = Math.hypot((x - CORE.x) / 1.35, y - CORE.y)
      const ring = rings.findIndex(radius => d < radius)

      if (ring >= 0 && ship.get(x, y) === undefined) grid.set(x, y, `h${rings.length - 1 - ring}`)
    }
  }

  return `<g class="glow">${grid.paths()}</g>`
}

/** The crystal's light thrown up onto the keel and the lower planks, as an overlay that breathes with it. */
function bounce(ship: Grid): string {
  const grid = new Grid()
  const keel = SHIP.y + SHIP.b + 5

  for (let y = keel - 2; y <= keel + 2; y += 1) {
    for (let x = CORE.x - 12; x <= CORE.x + 12; x += 1) {
      const ink = ship.get(x, y)

      const reach = 3 + (y - keel + 2) * 2.2

      if (ink !== undefined && ink !== 'pw' && Math.abs(x - CORE.x) <= reach) {
        grid.set(x, y, Math.abs(x - CORE.x) <= reach - 3 && y >= keel ? 'bn1' : 'bn')
      }
    }
  }

  return `<g class="bounce">${grid.paths()}</g>`
}

/**
 * The rune ring round the crystal while Claude works: a fine ellipse with bright runes running along it, its far
 * half behind the cage and its near half in front.
 */
function runeRing(engine: Engine): { back: string; front: string } {
  if (engine !== 'busy') return { back: '', front: '' }

  const rx = 8
  const ry = 2.6
  const cy = CORE.y + 1
  const line = { far: new Grid(), near: new Grid() }

  for (let i = 0; i < 120; i += 1) {
    const angle = (i / 120) * Math.PI * 2
    const grid = Math.sin(angle) < 0 ? line.far : line.near

    grid.set(CORE.x + Math.cos(angle) * rx, cy + Math.sin(angle) * ry, Math.sin(angle) < 0 ? 'ru0' : 'ru1')
  }

  const frames = 8
  const runes = 6
  const back: string[] = []
  const front: string[] = []

  for (let f = 0; f < frames; f += 1) {
    const far = new Grid()
    const near = new Grid()

    for (let k = 0; k < runes; k += 1) {
      const angle = ((k + f / frames) / runes) * Math.PI * 2
      const x = Math.round(CORE.x + Math.cos(angle) * rx)
      const y = Math.round(cy + Math.sin(angle) * ry)
      const grid = Math.sin(angle) < 0 ? far : near

      // A rune: a bright mark on the line with a tick above it.
      grid.set(x, y, 'ru2')
      grid.set(x, y - 1, 'ru2')
      grid.set(x + (k % 2 === 0 ? 1 : -1), y - 1, 'ru1')
    }

    const delay = `style="animation-delay:-${(((frames - f) % frames) * 0.2).toFixed(2)}s"`

    back.push(`<g class="rf rf${f}" ${delay}>${far.paths()}</g>`)
    front.push(`<g class="rf rf${f}" ${delay}>${near.paths()}</g>`)
  }

  return {
    back: `<g class="rl">${line.far.paths()}</g>${back.join('')}`,
    front: `<g class="rl">${line.near.paths()}</g>${front.join('')}`,
  }
}

/** Steam from the engine and, while Claude works, sparks shed by the crystal. */
function exhaust(engine: Engine): string {
  const busy = engine === 'busy'
  const r = random(busy ? 91 : 93)
  const parts: string[] = []
  const puffs = busy ? 6 : 3

  for (let i = 0; i < puffs; i += 1) {
    const seconds = (busy ? 3.2 : 5.5) + r() * 1.5
    const size = r() < 0.5 ? 2 : 1

    parts.push(
      `<rect class="puff ${r() < 0.5 ? 'p1' : 'p2'}" x="${SHIP.x - DECK.half - 3}" y="${DECK.top + 1 + Math.floor(r() * 2)}" width="${size}" height="${size}" ` +
        `style="animation-duration:${seconds.toFixed(2)}s;animation-delay:-${(r() * seconds).toFixed(2)}s"/>`,
    )
  }

  if (busy) {
    for (let i = 0; i < 7; i += 1) {
      const seconds = 2.2 + r() * 1.6

      parts.push(
        `<rect class="spark ${r() < 0.5 ? 'sp5' : 'sp6'}" x="${CORE.x + Math.round((r() - 0.5) * 4)}" y="${CORE.y + 3}" width="1" height="1" ` +
          `style="animation-duration:${seconds.toFixed(2)}s;animation-delay:-${(r() * seconds).toFixed(2)}s"/>`,
      )
    }
  }

  return parts.join('')
}

/** A second ship far off, a dark speck crossing slowly behind the clouds' tops. */
function farShip(): string {
  const grid = new Grid()
  const x = 70
  const y = 58

  grid.rect(x, y, x + 4, y, 'fs')
  grid.rect(x + 1, y - 1, x + 3, y - 1, 'fs')
  grid.set(x + 2, y + 1, 'fs')

  return `<g class="far">${grid.paths()}</g>`
}

// ---------------------------------------------------------------- style

const LIGHT: Record<string, string> = {
  // Golden hour in Claude's own warmth: a dusty blue overhead, ivory and oat, clay at the cloud line.
  k0: '#b9c6d4', k1: '#c8d0d8', k2: '#d8dad8', k3: '#e6e0d4', k4: '#efe2cc', k5: '#f2d6b6', k6: '#f0c8a2',
  mn: '#fffaec', mg: '#fbecc8', mh: '#f4e2c4', mc: '#fffaec',
  ry0: '#fff8e8', ry1: '#fff8e8', ry2: '#fff8e8', ci1: '#faf3e8', ci0: '#e2d8cc',
  fr: '#fdf4e4', q0: '#d8c2ae', q1: '#e6d4c0', q2: '#f0e4d2', q3: '#f8f0e2', qr: '#fffaf0', nr: '#fffdf6',
  rr: '#f0ccaa', rt: '#9a7a6a', l1: '#d9773f', l2: '#f6b062', l3: '#fff3d6', fl1: '#3fc4bc', fl2: '#258a88', bn: '#7a8a80', bn1: '#5fb8b4',
  st: '#ffffff', sw: '#ffffff', sa: '#ffffff', sd: '#ffffff',
  fh: '#f6ead8', fm: '#ead8c4', fs0: '#dcc6b2',
  nh: '#fdf8ee', nm: '#f2e8d8', ns: '#e4d2bc', nd: '#d4bca4',
  r0: '#a08084', r1: '#b6918c', r2: '#caa694', r3: '#debc9c',
  g0: '#7a9a62', g1: '#90b06a', g2: '#b4d080', tk: '#8a6a58', io: '#806068',
  w0: '#b0a2a0', w1: '#cfc2b8', w2: '#ebe0d2', cu0: '#6aa898', cu1: '#8cc8b4', lw: '#ffe08a',
  wa: '#e6f4ff', wb: '#a9d0ec',
  e0: '#5a2420', e1: '#7c3326', e2: '#9e4530', e3: '#bd5f40', e4: '#d68262',
  b0: '#7a5422', b1: '#a8752c', b2: '#d3a043', b3: '#f2d27a',
  d0: '#4a2c1e', d1: '#6a4128', d2: '#875535',
  rg: '#4a3a3a', pw: '#cfe6ee', so: '#2e1a24',
  pb: '#f2d27a', pc: '#a8752c', pd: '#fff1d0',
  sg: '#d3a043', sgg: '#ffe9a0',
  c1: '#2aa6b8', c2: '#62e2e6', c3: '#e4fffb', cg: '#8ff0ee', h0: '#c8fbf6', h1: '#a6f2ee', h2: '#86e6e6',
  ru0: '#3a9aa8', ru1: '#7fe0e0', ru2: '#ffffff',
  p1: '#ffffff', p2: '#f0e6e0', sp5: '#9ff6f2', sp6: '#ffe9a0',
  fs: '#a08a7a',
}

const DARK: Record<string, string> = {
  // Moonlight: ink blue overhead, violet toward the cloud sea.
  k0: '#090d24', k1: '#0e1430', k2: '#141b3e', k3: '#1c234c', k4: '#272a58', k5: '#352f60', k6: '#463668',
  mn: '#efe6cf', mg: '#2c3568', mh: '#1d2454', mc: '#c9bea4',
  ry0: '#fff3d4', ry1: '#fff3d4', ry2: '#fff3d4', ci1: '#34427a', ci0: '#232c5a',
  fr: '#3c4678', q0: '#20274f', q1: '#2b3463', q2: '#38427a', q3: '#424e86', qr: '#55629a', nr: '#66729f',
  rr: '#6a6a9e', rt: '#1a1420', l1: '#e08440', l2: '#ffbe6a', l3: '#fff3d6', fl1: '#36a8a2', fl2: '#20686a', bn: '#24404a', bn1: '#2f6a74',
  st: '#d6dcff', sw: '#ffe7b0', sa: '#4a5290', sd: '#4c5488',
  fh: '#323c6c', fm: '#28305c', fs0: '#20264c',
  nh: '#4c5890', nm: '#3c477c', ns: '#30396a', nd: '#232a56',
  r0: '#16132a', r1: '#221d3a', r2: '#322b4e', r3: '#4a4068',
  g0: '#14261e', g1: '#1f3a2a', g2: '#3a5a46', tk: '#1a1218', io: '#090814',
  w0: '#2a2840', w1: '#3e3a5a', w2: '#5c5880', cu0: '#1f4a48', cu1: '#2f6a62', lw: '#ffcf6a',
  wa: '#9cb2e8', wb: '#56689e',
  e0: '#2a1218', e1: '#421a1e', e2: '#5e2626', e3: '#7e3a32', e4: '#9e5444',
  b0: '#4a3418', b1: '#7a5624', b2: '#a8803a', b3: '#d6b066',
  d0: '#24160f', d1: '#3a2418', d2: '#523422',
  rg: '#2a2030', pw: '#ffcf6a', so: '#08060e',
  pb: '#d6b066', pc: '#7a5624', pd: '#8d86a8',
  sg: '#a8803a', sgg: '#ffd98a',
  c1: '#1f8aa0', c2: '#4fe0e6', c3: '#e4fffb', cg: '#3fb8c6', h0: '#3c9fb4', h1: '#2c7896', h2: '#24577a',
  ru0: '#2a7088', ru1: '#6fd8e0', ru2: '#e8fffd',
  p1: '#9aa4cc', p2: '#7882aa', sp5: '#9ff6f2', sp6: '#ffd98a',
  fs: '#151a38',
}

function inkRules(inks: Record<string, string>): string {
  return Object.entries(inks)
    .map(([name, colour]) => `.${name}{fill:${colour}}`)
    .join('')
}

function style(engine: Engine): string {
  // Asking is a pause in the work: the ship idles while the lighthouse signals.
  const busy = engine === 'busy'
  const prop = busy ? 0.08 : 0.26

  return (
    inkRules(LIGHT) +
    `@media (prefers-color-scheme: dark){${inkRules(DARK)}}` +
    // Stars show only by night, a few twinkling.
    `.stars{opacity:0}@media (prefers-color-scheme: dark){.stars{opacity:1}}` +
    `.tw{animation:tw 9s steps(3) infinite}.t1{animation-duration:12s;animation-delay:-4s}.t2{animation-duration:15s;animation-delay:-8s}` +
    `@keyframes tw{0%,100%{opacity:1}50%{opacity:.2}}` +
    // Sun shafts by day only, breathing slowly.
    `.ry0{opacity:.2}.ry1{opacity:.12}.ry2{opacity:.06}` +
    `.rays{animation:ra 14s ease-in-out infinite alternate}@keyframes ra{from{opacity:.55}to{opacity:1}}` +
    `@media (prefers-color-scheme: dark){.day{display:none}}` +
    // The pennant waves; the lantern and the crystal's light on the keel breathe.
    `.fg{visibility:hidden}.fg0{visibility:visible}` +
    `.fg{animation:f3 ${busy ? 0.9 : 1.5}s linear infinite}@keyframes f3{0%{visibility:visible}33.4%,100%{visibility:hidden}}` +
    `.bounce{opacity:${busy ? 1 : 0.75}}` +
    // Clouds drift left, a pixel at a time, far banks slower than near.
    `.drift{animation:dr linear infinite}@keyframes dr{from{transform:translateX(0)}to{transform:translateX(-${W}px)}}` +
    `.cc{animation-duration:900s;animation-timing-function:steps(${W})}.cm{animation-duration:300s;animation-timing-function:steps(${W})}` +
    `.cf{animation-duration:420s;animation-timing-function:steps(${W})}.cn{animation-duration:200s;animation-timing-function:steps(${W})}` +
    `.far{animation:fa 160s steps(120) infinite}@keyframes fa{from{transform:translateX(-50px)}to{transform:translateX(70px)}}` +
    // The ship rides a pixel up and down.
    `.bob{animation:bob 4.8s steps(1) infinite}@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(1px)}}` +
    `.isle{animation:bob 7s steps(1) -2s infinite}` +
    // Propeller and rune ring: one frame at a time.
    `.pf,.rf{visibility:hidden}.pf0,.rf0{visibility:visible}` +
    `.pf{animation:p4 ${(prop * 4).toFixed(2)}s linear infinite}@keyframes p4{0%{visibility:visible}25%,100%{visibility:hidden}}` +
    `.pf1{animation-delay:-${(prop * 3).toFixed(2)}s}.pf2{animation-delay:-${(prop * 2).toFixed(2)}s}.pf3{animation-delay:-${prop.toFixed(2)}s}` +
    `.rf{animation:r8 1.6s linear infinite}@keyframes r8{0%{visibility:visible}12.5%,100%{visibility:hidden}}` +
    // The crystal's glow breathes; it burns brighter while Claude works.
    `.glow{opacity:.4;animation:gl ${busy ? 1.6 : 4}s ease-in-out infinite alternate}` +
    `@keyframes gl{from{opacity:${busy ? 0.22 : 0.14}}to{opacity:${busy ? 0.4 : 0.28}}}` +
    `.rl{opacity:.85}` +
    // The lighthouse: a slow breath while it waits for you, a clear on-off signal when Claude has asked you something.
    `.steady{animation:sd 4s ease-in-out infinite alternate}@keyframes sd{from{opacity:.45}to{opacity:1}}` +
    `.signal{animation:sg 1.6s steps(1) infinite}@keyframes sg{0%,55%{opacity:1}56%,100%{opacity:.15}}` +
    `.sgw{opacity:${busy ? 0.35 : 0};animation:${busy ? 'sw 2.4s ease-in-out infinite alternate' : 'none'}}@keyframes sw{from{opacity:.1}to{opacity:.7}}` +
    // The waterfall: two frames, swapped.
    `.wf1{visibility:hidden}.wf{animation:wf .9s steps(1) infinite}.wf1{animation-delay:-.45s}` +
    `@keyframes wf{0%{visibility:visible}50%,100%{visibility:hidden}}` +
    // Steam puffs rise and drift back; sparks fall and drift back.
    `.puff{opacity:0;animation:pu linear infinite}@keyframes pu{0%{transform:translate(0,0);opacity:0}10%{opacity:.8}100%{transform:translate(-14px,-8px);opacity:0}}` +
    `.spark{opacity:0;animation:sk linear infinite}@keyframes sk{0%{transform:translate(0,0);opacity:0}10%{opacity:1}100%{transform:translate(-9px,12px);opacity:0}}` +
    `.puff,.spark{animation-timing-function:steps(10)}` +
    `@media (prefers-reduced-motion: reduce){*{animation:none!important}}`
  )
}

// ---------------------------------------------------------------- the scene

const SKY = sky()
const STARS = stars()
const RAYS = rays()
const CIRRUS = cirrus()
const FAR = cloudBank(5, 70, 13, 4, 8, ['fs0', 'fm', 'fh'], 0.7, 'fr')
const MID = cloudBank(13, 85, 9, 3.5, 6.5, ['q0', 'q1', 'q2', 'q3'], 0.66, 'qr')
const NEAR = cloudBank(9, 89, 11, 6, 11, ['nd', 'ns', 'nm', 'nh'], 0.65, 'nr')
const ISLAND = island()
const HULL = hull()
const SIGIL = sigil('sg').paths()
const SIGIL_GLOW = sigil('sgg').paths()

export function voyagerScene(engine: Engine): string {
  const ring = runeRing(engine)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%" ` +
    'preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">' +
    `<style>${style(engine)}</style>` +
    SKY.paths() +
    RAYS +
    STARS +
    drift(CIRRUS, 'cc') +
    drift(FAR, 'cf') +
    farShip() +
    `<g class="isle">${ISLAND.paths()}${beacon(engine)}${waterfall()}</g>` +
    drift(MID, 'cm') +
    `<g class="bob">` +
    coreGlow(engine, HULL) +
    ring.back +
    HULL.paths() +
    bounce(HULL) +
    SIGIL +
    `<g class="sgw">${SIGIL_GLOW}</g>` +
    pennant(engine) +
    ring.front +
    propeller(engine) +
    exhaust(engine) +
    '</g>' +
    drift(NEAR, 'cn') +
    '</svg>'
  )
}

export const SCENE_ALT: Record<Engine, string> = {
  idle: 'A pixel airship idling over a sea of cloud while a lighthouse on a floating island burns steady: your move',
  busy: 'A pixel airship at full steam over a sea of cloud, a rune ring spinning round its blazing crystal',
  asking: 'A pixel airship holding over a sea of cloud while the island lighthouse flashes a signal: Claude has a question',
}
