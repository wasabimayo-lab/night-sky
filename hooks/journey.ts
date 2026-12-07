// The journey: every task Claude finishes links one star, and the stars make
// real constellations. Each sky is one dream:
//
//   the north sky   Orion (setting out) -> Cygnus (growing) -> Cassiopeia
//                   (steadiness) -> the Big Dipper (direction) -> the Little
//                   Dipper (arrival), whose last star is the pole star itself
//   the spring sky  Bootes -> Virgo -> Leo, along the arc of the Dipper's handle
//
// Each finished constellation sends its light to the pole star, "my dream",
// which brightens. When a sky's last constellation is finished the dream is
// reached: the pole star flares, a gold star leaves it and stays beside it,
// and the pole star, which never leaves the end of the Little Dipper's
// handle, dims to begin the next dream. Finished constellations never leave,
// so the skies add up into one chart.
//
// Placement follows the real sky as far as the screen allows, north up and
// east to the left. Around the pole star, Cassiopeia and the Big Dipper sit
// on opposite sides, the Dipper's pointer stars aimed at it. The right group
// is drawn in a 420 x 900 box pinned to the window's right edge, the left
// group in one pinned to its left edge, with this month's zodiac
// constellation above it. Cygnus flies on the Milky Way to the left of the
// chat: the shader draws it there and slides it along when the sidebar opens
// or closes (sky.ts), so its stars here are only data. When a side panel
// opens on the right, the shader moves the right group left, clear of it.
//
// Every star keeps its real look as seen from Earth: its apparent
// magnitude sets how big and bright it draws, its spectral class its color.
//
// How the stars not linked yet show is the person's choice (`Style`, the
// mod's one option):
//
//   'all'    every star of every sky stands in its place from the first,
//            small and dim among the other stars; a task draws a line to one
//            and it lights to its real brightness
//   'turn'   a figure's stars come into the sky, dim, when its turn comes
//            (the figure before it is finished); a task draws a line to one
//   'stars'  no star shows before its task, and no line is drawn: a task
//            lights one star, alone. When a figure's last star lights, its
//            lines draw one after another, once, its stars' lights gather
//            and leave for the pole star as in the other styles, and the
//            lines fade slowly away meanwhile: its stars stay, with no line
//   'simple' as 'stars', with the bright stars drawn smaller, and every
//            figure kept in one place: the shader does not move them when
//            the sidebar or a side panel opens, and clears no band behind
//            the chat

import { LEO, VIRGO, type Sign, type SkyStar, type Spectral } from './zodiac'

export type Style = 'all' | 'turn' | 'stars' | 'simple'

/** The styles that light a star with no line ('stars', and 'simple', which is 'stars' kept plain). */
function plainOf(style: Style): boolean {
  return style === 'stars' || style === 'simple'
}

// Stars drawn smaller, in the 'simple' style: set by `journey` as it draws.
let small = false

type Star = { x: number; y: number; mag: number; spec: Spectral }
type Pt = { x: number; y: number }

type Figure = {
  name: string
  meaning: string
  /** Stars in linking order; the first is lit alone. */
  stars: readonly Star[]
  /** For each star after the first, the earlier star its line comes from. */
  from: readonly number[]
  /** Lines that close a shape, drawn once both ends are lit. */
  extra: readonly (readonly [number, number])[]
  /** Positions are relative to the pole star, whose own star is the last. */
  onPole?: boolean
  /** Cygnus: drawn left of the chat by the shader, not here. */
  left?: boolean
  /** Drawn in the box pinned to the window's left edge. */
  west?: boolean
  /** How much stronger its lines draw than the others' (short, bent lines read fainter). */
  lineBoost?: number
}

const FIGURES: readonly Figure[] = [
  {
    name: 'Orion',
    meaning: 'setting out, courage',
    stars: [
      { x: 252, y: 420, mag: 0.5, spec: 'M' }, // Betelgeuse, red supergiant
      { x: 326, y: 427, mag: 1.64, spec: 'B' }, // Bellatrix
      { x: 305, y: 487, mag: 2.23, spec: 'B' }, // Mintaka
      { x: 292, y: 493, mag: 1.69, spec: 'B' }, // Alnilam
      { x: 278, y: 499, mag: 1.77, spec: 'B' }, // Alnitak
      { x: 266, y: 562, mag: 2.09, spec: 'B' }, // Saiph
      { x: 338, y: 552, mag: 0.13, spec: 'B' }, // Rigel, blue supergiant
    ],
    from: [-1, 0, 1, 2, 3, 4, 2],
    extra: [[4, 0]],
  },
  {
    name: 'Cygnus',
    meaning: 'growth, spreading wings',
    // In the left box (300 wide), around Sadr at (150, 450).
    stars: [
      { x: 145, y: 406, mag: 1.25, spec: 'A' }, // Deneb, the tail
      { x: 150, y: 450, mag: 2.23, spec: 'F' }, // Sadr, the heart
      { x: 106, y: 473, mag: 2.48, spec: 'K' }, // Gienah, a wing
      { x: 192, y: 437, mag: 2.87, spec: 'B' }, // Delta Cygni, the other wing
      { x: 158, y: 492, mag: 3.89, spec: 'K' }, // Eta Cygni, the neck
      { x: 166, y: 536, mag: 3.08, spec: 'K' }, // Albireo, the beak
    ],
    from: [-1, 0, 1, 1, 1, 4],
    extra: [],
    left: true,
  },
  {
    name: 'Cassiopeia',
    meaning: 'steadiness',
    stars: [
      { x: 228, y: 113, mag: 2.28, spec: 'F' }, // Caph
      { x: 269, y: 150, mag: 2.24, spec: 'K' }, // Schedar
      { x: 305, y: 120, mag: 2.15, spec: 'B' }, // Navi
      { x: 341, y: 146, mag: 2.68, spec: 'A' }, // Ruchbah
      { x: 382, y: 105, mag: 3.37, spec: 'B' }, // Segin
    ],
    from: [-1, 0, 1, 2, 3],
    extra: [],
    lineBoost: 1.6,
  },
  {
    name: 'Big Dipper',
    meaning: 'direction, a wish',
    stars: [
      { x: 188, y: 365, mag: 1.86, spec: 'B' }, // Alkaid
      { x: 223, y: 353, mag: 2.23, spec: 'A' }, // Mizar
      { x: 248, y: 350, mag: 1.77, spec: 'A' }, // Alioth
      { x: 275, y: 355, mag: 3.31, spec: 'A' }, // Megrez, the faintest
      { x: 280, y: 385, mag: 2.44, spec: 'A' }, // Phecda
      { x: 323, y: 390, mag: 2.37, spec: 'A' }, // Merak
      { x: 318, y: 350, mag: 1.79, spec: 'K' }, // Dubhe
    ],
    from: [-1, 0, 1, 2, 3, 4, 5],
    extra: [[6, 3]],
  },
  {
    name: 'Ursa Minor',
    meaning: 'arrival',
    stars: [
      { x: -38, y: 88, mag: 2.08, spec: 'K' }, // Kochab
      { x: -63, y: 98, mag: 3.05, spec: 'A' }, // Pherkad
      { x: -65, y: 70, mag: 4.95, spec: 'F' }, // Eta UMi
      { x: -40, y: 60, mag: 4.29, spec: 'A' }, // Zeta UMi
      { x: -33, y: 38, mag: 4.21, spec: 'G' }, // Epsilon UMi
      { x: -18, y: 18, mag: 4.35, spec: 'A' }, // Delta UMi (Yildun)
      { x: 0, y: 0, mag: 1.98, spec: 'F' }, // Polaris, drawn as the pole star
    ],
    from: [-1, 0, 1, 2, 3, 4, 5],
    extra: [[3, 0]],
    onPole: true,
  },
]

// ---- the spring sky ---------------------------------------------------------
//
// The second dream: follow the arc of the Big Dipper's handle to Arcturus
// (Bootes), on to Spica (Virgo), and across to Leo. Bootes and Virgo sit in
// the right box, between the chat and the northern figures; Leo, whose real
// place under the Dipper's bowl Orion holds here, goes to the left box.

/**
 * Places stars given as they sit in the real sky (right ascension and
 * declination in degrees), north up and east to the left, as the sky is seen:
 * the first star goes to `anchor`, `scale` pixels to a degree.
 */
function chart(anchor: Pt, scale: number, stars: readonly SkyStar[]): Star[] {
  const [ra0, dec0] = stars[0]!
  const c = Math.cos((dec0 * Math.PI) / 180)
  return stars.map(([ra, dec, mag, spec]) => ({
    x: Math.round((anchor.x - (ra - ra0) * c * scale) * 10) / 10,
    y: Math.round((anchor.y - (dec - dec0) * scale) * 10) / 10,
    mag,
    spec,
  }))
}

const SPRING: readonly Figure[] = [
  {
    name: 'Bootes',
    meaning: 'carrying on',
    stars: chart({ x: 140, y: 445 }, 5, [
      [213.9, 19.2, -0.05, 'K'], // Arcturus, where the Dipper's arc arrives
      [208.7, 18.4, 2.68, 'G'], // Muphrid
      [217.9, 30.4, 3.58, 'K'], // Rho Bootis
      [218.0, 38.3, 3.03, 'A'], // Seginus
      [225.5, 40.4, 3.5, 'G'], // Nekkar
      [228.9, 33.3, 3.47, 'G'], // Delta Bootis
      [221.2, 27.1, 2.37, 'K'], // Izar
    ]),
    from: [-1, 0, 0, 2, 3, 4, 5],
    extra: [[6, 0]],
  },
  {
    name: 'Virgo',
    meaning: 'harvest',
    stars: chart({ x: 120, y: 570 }, 3.5, VIRGO.stars),
    from: VIRGO.from,
    extra: VIRGO.extra,
  },
  {
    name: 'Leo',
    meaning: 'confidence',
    stars: chart({ x: 270, y: 340 }, 6, LEO.stars),
    from: LEO.from,
    extra: LEO.extra,
    west: true,
  },
]

// ---- skies and progress -----------------------------------------------------
//
// Each sky is one dream. Finished constellations never leave: the skies add
// up into one chart. When every sky made so far is finished, further tasks
// wait (they are kept, not drawn) until the next sky is made.

type Sky = { name: string; figures: readonly Figure[] }

const SKIES: readonly Sky[] = [
  { name: 'Northern sky', figures: FIGURES },
  { name: 'Spring sky', figures: SPRING },
]
const CYGNUS = 1 // its place in the north sky; the shader draws it

const sizeOf = (sky: Sky) => sky.figures.reduce((n, fig) => n + fig.stars.length, 0)

/** How many skies there are, and the tasks the first `skies` of them take. */
export const SKY_COUNT = SKIES.length
export function tasksFor(skies: number): number {
  return SKIES.slice(0, skies).reduce((n, sky) => n + sizeOf(sky), 0)
}
export const TOTAL = tasksFor(SKY_COUNT)

/** Where the journey stands after `all` finished tasks. */
export function progress(all: number) {
  let left = Math.max(0, Math.floor(all))
  let dreams = 0
  let constellations = 0
  while (dreams < SKIES.length && left >= sizeOf(SKIES[dreams]!)) {
    left -= sizeOf(SKIES[dreams]!)
    constellations += SKIES[dreams]!.figures.length
    dreams += 1
  }
  const sky = SKIES[dreams]
  if (sky === undefined) {
    // Every sky is finished: the tasks left over wait for the next one.
    return { dreams, constellations, resting: true, waiting: left, toward: 0, stars: 0, of: 0, count: 1, sky: '', name: '', meaning: '' }
  }
  let toward = 0
  while (left >= sky.figures[toward]!.stars.length) {
    left -= sky.figures[toward]!.stars.length
    toward += 1
  }
  const fig = sky.figures[toward]!
  return {
    /** Dreams reached: skies finished. */
    dreams,
    /** Constellations finished in all. */
    constellations: constellations + toward,
    resting: false,
    waiting: 0,
    /** Constellations finished in the sky in progress, and how many it has. */
    toward,
    count: sky.figures.length,
    /** Stars linked in the constellation in progress, and how many it has. */
    stars: left,
    of: fig.stars.length,
    sky: sky.name,
    name: fig.name,
    meaning: fig.meaning,
  }
}

type Progress = ReturnType<typeof progress>

/** Whether the constellation called `name` is one of the journey's: its stars are in the sky from the first. */
function isShown(name: string): boolean {
  return SKIES.some(sky => sky.figures.some(fig => fig.name === name))
}

/**
 * What the shader needs to draw Cygnus, and how many of its stars are lit.
 * The mode: 0 hidden (its turn has not come, in the styles that wait for
 * it), 1 waiting, in progress or whole, 2 finished in the sky in progress (it
 * plays its finishing moment when the scene carries the clock), 3 as 1 while
 * the task in hand links another figure (`held`: its next line keeps still);
 * plus 4 in the 'stars' and 'simple' styles, where the shader shows no unlit
 * star and no line until the figure is whole; and plus 8 more in the
 * 'simple' style, where its stars are smaller and it stays in one place.
 */
export function cygnus(tasks: number, style: Style = 'all', held = false): { cygMode: number; cygLit: number } {
  const p = progress(tasks)
  const whole = FIGURES[CYGNUS]!.stars.length
  const plain = (plainOf(style) ? 4 : 0) + (style === 'simple' ? 8 : 0)
  const shown = (held ? 3 : 1) + plain
  if (p.dreams >= 1) {
    return { cygMode: shown, cygLit: whole }
  }
  if (p.toward === CYGNUS) {
    return { cygMode: shown, cygLit: p.stars }
  }
  if (p.toward > CYGNUS) {
    return { cygMode: 2 + plain, cygLit: whole }
  }
  return { cygMode: style === 'all' ? shown : plain, cygLit: 0 }
}

/**
 * The line the task in hand will draw, for the shader, which makes it pulse
 * while Claude works: from the star it starts at to the star it reaches, in
 * the right box's coordinates, or the left box's plus 1000 for a figure drawn
 * there. All zeros when there is none: no figure in hand, a figure's first
 * star (it has no line yet), or Cygnus, which the shader draws whole. In the
 * 'stars' style no line is drawn, so it is the star itself that waits: a
 * line of no length at the place of the star the task will light.
 */
export function waitSegment(
  tasks: number,
  style: Style = 'all',
): { waitAX: number; waitAY: number; waitBX: number; waitBY: number } {
  const none = { waitAX: 0, waitAY: 0, waitBX: 0, waitBY: 0 }
  const p = progress(tasks)
  if (p.resting) {
    return none
  }
  const cur = placed(p.dreams, p.toward)
  if (cur.fig.left || p.stars >= cur.pts.length) {
    return none
  }
  const to = cur.pts[p.stars]!
  const shift = cur.fig.west ? 1000 : 0
  if (plainOf(style)) {
    return { waitAX: to.x + shift, waitAY: to.y, waitBX: to.x + shift, waitBY: to.y }
  }
  if (p.stars < 1) {
    return none
  }
  const from = cur.pts[cur.fig.from[p.stars]!]!
  return { waitAX: from.x + shift, waitAY: from.y, waitBX: to.x + shift, waitBY: to.y }
}

const ALIASES: readonly (readonly string[])[] = [
  ['orion'],
  ['cygnus', 'swan'],
  ['cassiopeia'],
  ['bigdipper', 'big-dipper', 'dipper', 'ursamajor'],
  ['littledipper', 'little-dipper', 'ursaminor'],
  ['bootes'],
  ['virgo'],
  ['leo'],
]

/** The place in the whole journey (0, 1, 2...) of the constellation a name points at. */
export function stageNamed(name: string): number | undefined {
  const i = ALIASES.findIndex(list => list.includes(name.toLowerCase()))
  return i < 0 ? undefined : i
}

/** The count at which constellation `stage` of the whole journey is finished. */
export function completionOf(stage: number): number {
  let end = 0
  let seen = 0
  for (const sky of SKIES) {
    for (const fig of sky.figures) {
      if (seen <= stage) {
        end += fig.stars.length
      }
      seen += 1
    }
  }
  return end
}

/** What the last finished task did, so its moment can play once. */
export type JourneyEvent = 'link' | 'complete' | 'dream'

export function eventAfter(tasks: number): JourneyEvent | undefined {
  const p = progress(tasks)
  if (tasks <= 0 || (p.resting && p.waiting > 0)) {
    return undefined // nothing is drawn for tasks that wait for the next sky
  }
  if (p.stars !== 0) {
    return 'link'
  }
  return p.toward === 0 ? 'dream' : 'complete'
}

/** The pole star: always the end of the Little Dipper's handle, as in the sky. */
const POLE: Pt = { x: 330, y: 215 }

/** Where the gold star of dream `d` (0, 1, 2...) settles, beside the pole star. */
function goldAt(d: number): Pt {
  const angle = ((-50 + ((d * 37) % 100)) * Math.PI) / 180
  const r = 28 + 6 * Math.floor(d / 3)
  return { x: Math.min(405, POLE.x + r * Math.cos(angle)), y: POLE.y + r * Math.sin(angle) }
}

/** Constellation `i` of sky `s`: its figure, placed. */
function placed(s: number, i: number): { s: number; i: number; fig: Figure; pts: Star[] } {
  const fig = SKIES[s]!.figures[i]!
  const pts = fig.stars.map(star => (fig.onPole ? { ...star, x: POLE.x + star.x, y: POLE.y + star.y } : star))
  return { s, i, fig, pts }
}

/** The lines among the first `lit` stars: [from, to] pairs. */
function edges(fig: Pick<Figure, 'from' | 'extra'>, lit: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 1; i < lit; i++) {
    out.push([fig.from[i]!, i])
  }
  for (const [a, b] of fig.extra) {
    if (a < lit && b < lit) {
      out.push([a, b])
    }
  }
  return out
}

/**
 * Brightness of the pole star, 0 to 1, after `toward` of its sky's `count`
 * constellations: quick at first, then slower, capped. A new pole star starts
 * at 0.35, so the dream's star is always easy to find.
 */
function poleLevel(toward: number, count: number): number {
  return 0.35 + 0.65 * (1 - (1 - toward / count) ** 2)
}

const f = (n: number) => n.toFixed(1)

function len(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

// Star colors by spectral class, as the stars' temperatures give them:
// blue-white B, bluish-white A, white F, yellowish G, orange K, orange-red M.
const COLOR: Record<Spectral, string> = {
  B: '#b3c6ff',
  A: '#d1dcff',
  F: '#f6f8ff',
  G: '#fff4e8',
  K: '#ffd2a1',
  M: '#ffbb7b',
}

/** How a star of magnitude `mag` looks: 0 (faint) to 1 (the brightest here). */
function shine(mag: number): number {
  return Math.min(1, Math.max(0, (4.6 - mag) / 4.6))
}

/**
 * One star as Earth sees it: its magnitude sets its size and brightness, its
 * spectral class its color. `lit`: part of the figure so far; `waiting`: a
 * dimmer star whose turn has not come.
 */
//
// In the 'simple' style (`small`) the bright stars grow about a quarter as
// much with their brightness, and their halos are small and faint: the
// faintest stars look as they do in the other styles, and a brighter star
// shows more by its light than by its size.
function star(s: Star, how: 'lit' | 'waiting', cls = ''): string {
  const t = shine(s.mag)
  const scale = how === 'lit' ? 1 : 0.8
  const dim = how === 'lit' ? 1 : 0.5
  const r = (small ? 0.85 + 0.5 * t ** 1.3 : 0.95 + 1.8 * t ** 1.3) * scale
  const op = Math.min(1, 0.6 + 0.5 * t) * dim
  const c = COLOR[s.spec]
  const glow = small ? 2.5 + 3 * (t - 0.55) : 5 + 9 * (t - 0.55)
  const glowOp = ((0.5 * (t - 0.55)) / 0.45 + 0.25) * (small ? 0.5 : 1)
  const halo =
    how === 'lit' && t > 0.55
      ? `<circle cx="${f(s.x)}" cy="${f(s.y)}" r="${f(glow)}" fill="url(#glow${s.spec})" opacity="${glowOp.toFixed(2)}"/>`
      : ''
  return `${halo}<circle${cls} cx="${f(s.x)}" cy="${f(s.y)}" r="${r.toFixed(2)}" fill="${c}" opacity="${op.toFixed(2)}"/>`
}

function pole(at: Pt, level: number, cls = ''): string {
  const core = small ? 1 + 0.4 * level : 1.5 + 1.3 * level
  const halo = small ? 4 + 4 * level : 9 + 11 * level
  const spike = small ? 2.5 + 3 * level : 5 + 9 * level
  return `<g transform="translate(${f(at.x)} ${f(at.y)})"><g class="${cls}">
<circle r="${f(halo)}" fill="url(#poleglow)" opacity="${(0.35 + 0.45 * level).toFixed(2)}"/>
<path d="M0 ${f(-spike)}V${f(spike)}M${f(-spike)} 0H${f(spike)}" stroke="#eef0f4" stroke-width="0.45" opacity="${(0.18 + 0.27 * level).toFixed(2)}"/>
<circle r="${f(core)}" fill="#fbf8ee" opacity="${(0.72 + 0.28 * level).toFixed(2)}"/>
</g></g>`
}

function gold(at: Pt, cls = 'gold'): string {
  return `<g transform="translate(${f(at.x)} ${f(at.y)})"><g class="${cls}">
<circle r="${small ? 4 : 9}" fill="url(#goldglow)" opacity="0.55"/>
<circle r="${small ? 1.2 : 1.9}" fill="#e8c77e"/>
</g></g>`
}

const LINE = 'stroke="#c9d1df" stroke-width="0.8" stroke-linecap="round"'

function line(pts: readonly Pt[], [a, b]: readonly [number, number], attrs: string): string {
  const p = pts[a]!
  const q = pts[b]!
  return `<line x1="${f(p.x)}" y1="${f(p.y)}" x2="${f(q.x)}" y2="${f(q.y)}" ${attrs}/>`
}

/** Draws the lines that the star `newest` brings, each drawing itself in. */
function drawIn(pts: Pt[], fig: Figure, newest: number, cls: string, css: string[], delay: number): string {
  let out = ''
  edges(fig, newest + 1)
    .filter(([a, b]) => Math.max(a, b) === newest)
    .forEach((e, i) => {
      const l = len(pts[e[0]]!, pts[e[1]]!)
      const name = `${cls}${i}`
      css.push(
        `.${name} { stroke-dasharray: ${f(l)}; animation: ${name} 2.2s cubic-bezier(0.4, 0, 0.2, 1) ${delay + i * 0.4}s backwards; }`,
        `@keyframes ${name} { from { stroke-dashoffset: ${f(l)}; } to { stroke-dashoffset: 0; } }`,
      )
      out += line(pts, e, `class="${name}" ${LINE} opacity="${(0.4 * (fig.lineBoost ?? 1)).toFixed(2)}"`)
    })
  return out
}

// The 'stars' style's finishing moment: the last star has lit by SEQ_START
// seconds, then every line of the figure draws, one after another in linking
// order, SEQ_STEP apart, each taking SEQ_DRAW. The rest of the moment (the
// glow, the lights gathering, the light leaving) waits that much longer.
// The lines are of the moment alone: they fade slowly from when the lights
// start to gather (SEQ_FADE seconds of the usual moment) until the one light
// reaches the pole star (SEQ_GONE), and the figure is left as its stars.
const SEQ_START = 1.2
const SEQ_STEP = 0.35
const SEQ_DRAW = 0.6
const SEQ_FADE = 3.5
const SEQ_GONE = 8.3

/** How many seconds later than usual (2.4) a figure's finishing glow begins when its lines all draw then. */
function seqLate(fig: Pick<Figure, 'from' | 'extra'>, stars: number): number {
  const n = edges(fig, stars).length
  return Math.max(0, Math.round((SEQ_START + (n - 1) * SEQ_STEP + SEQ_DRAW - 2.4) * 100) / 100)
}

/**
 * Draws every line of a finished figure, one after another in linking order,
 * then lets them fade away; `late` is the figure's `seqLate`.
 */
function drawAll(pts: Pt[], fig: Figure, css: string[], late: number): string {
  const gone = SEQ_GONE + late
  css.push(
    `.jfade { opacity: 0; animation: jfade ${gone.toFixed(2)}s ease-in-out 0s backwards; }`,
    `@keyframes jfade { 0%, ${(((SEQ_FADE + late) / gone) * 100).toFixed(1)}% { opacity: 1; } 100% { opacity: 0; } }`,
  )
  const lines = edges(fig, pts.length)
    .map((e, i) => {
      const l = len(pts[e[0]]!, pts[e[1]]!)
      const name = `jq${i}`
      css.push(
        `.${name} { stroke-dasharray: ${f(l)}; animation: ${name} ${SEQ_DRAW}s ease-in-out ${(SEQ_START + i * SEQ_STEP).toFixed(2)}s backwards; }`,
        `@keyframes ${name} { from { stroke-dashoffset: ${f(l)}; } to { stroke-dashoffset: 0; } }`,
      )
      return line(pts, e, `class="${name}" ${LINE} opacity="${(0.4 * (fig.lineBoost ?? 1)).toFixed(2)}"`)
    })
    .join('')
  return `<g class="jfade">${lines}</g>`
}

/** A star that lights alone, with no line drawn to it first: it comes from nothing, at once. */
function aloneCss(cls: string): string[] {
  return [
    `.${cls} { transform-box: fill-box; transform-origin: center; animation: ${cls}a 1.8s ease-out 0.2s backwards; }`,
    `@keyframes ${cls}a { 0% { opacity: 0; transform: scale(0.4); } 45% { opacity: 1; transform: scale(1.9); } 100% { transform: scale(1); } }`,
  ]
}

/**
 * A figure at rest: its first `lit` stars lit, the rest waiting (or, `bare`,
 * not shown), and the lines among its first `linesTo` stars (all the lit
 * ones unless given). `newCls` is the newest lit star's class, `waitCls`
 * each waiting star's.
 */
function figure(
  fig: Figure,
  pts: Star[],
  lit: number,
  opts: { linesTo?: number; newCls?: string; bare?: boolean; waitCls?: (i: number) => string } = {},
): string {
  const lineOpacity = (0.4 * (fig.lineBoost ?? 1)).toFixed(2)
  let out = edges(fig, opts.linesTo ?? lit)
    .map(e => line(pts, e, `${LINE} opacity="${lineOpacity}"`))
    .join('')
  pts.forEach((s, i) => {
    if (fig.onPole && i === pts.length - 1) {
      return // the pole star (or the gold star it became) is drawn on its own
    }
    if (i >= lit && opts.bare) {
      return
    }
    out += star(s, i < lit ? 'lit' : 'waiting', i === lit - 1 ? (opts.newCls ?? '') : i >= lit ? (opts.waitCls?.(i) ?? '') : '')
  })
  return out
}

// ---- this month's constellation ------------------------------------------------
//
// The zodiac constellation of the date is linked like the journey's own, and
// it goes first: while it is not whole, a finished task links its next star
// and the journey waits. Once whole it stays so until the next one's stretch
// of the year begins, which starts again from its first star, and tasks go
// to the journey again. It is counted apart from the journey, so the
// journey's count never depends on the date.

/** This month's constellation as it stands: `lit` stars linked; `fresh`: the last was linked just now. */
export type MonthSign = { chart: Sign; lit: number; fresh: boolean }

/**
 * Whether this month's constellation has a place of its own in the sky: not
 * one the journey has (Leo, Virgo), whose stars already stand in theirs.
 */
export function showsMonthly(sign: Sign): boolean {
  return !isShown(sign.name)
}

/** The stars of a zodiac constellation, fitted into the upper left of the left box. */
function monthPts(sign: Sign): Star[] {
  const box = { x: 95, y: 75, w: 200, h: 145 }
  const mid = sign.stars.reduce((n, s) => n + s[1], 0) / sign.stars.length
  const c = Math.cos((mid * Math.PI) / 180)
  const flat = sign.stars.map(([ra, dec]) => ({ x: -ra * c, y: -dec }))
  const xs = flat.map(q => q.x)
  const ys = flat.map(q => q.y)
  const w = Math.max(...xs) - Math.min(...xs)
  const h = Math.max(...ys) - Math.min(...ys)
  const scale = Math.min(box.w / Math.max(w, 1), box.h / Math.max(h, 1), 7)
  const ox = box.x + (box.w - w * scale) / 2 - Math.min(...xs) * scale
  const oy = box.y + (box.h - h * scale) / 2 - Math.min(...ys) * scale
  return sign.stars.map(([, , mag, spec], i) => ({
    x: ox + flat[i]!.x * scale,
    y: oy + flat[i]!.y * scale,
    mag,
    spec,
  }))
}

/**
 * The line the next task will draw in this month's constellation, as
 * `waitSegment` gives the journey's: in the left box's coordinates plus 1000.
 * All zeros for its first star, which has no line, and once it is whole. In
 * the 'stars' style it is the place of the star the task will light.
 */
export function monthSegment(
  sign: Sign,
  lit: number,
  style: Style = 'all',
): { waitAX: number; waitAY: number; waitBX: number; waitBY: number } {
  if (lit < 0 || lit >= sign.stars.length || (lit < 1 && !plainOf(style))) {
    return { waitAX: 0, waitAY: 0, waitBX: 0, waitBY: 0 }
  }
  const pts = monthPts(sign)
  const to = pts[lit]!
  const from = plainOf(style) ? to : pts[sign.from[lit]!]!
  return { waitAX: from.x + 1000, waitAY: from.y, waitBX: to.x + 1000, waitBY: to.y }
}

type Finished = { fig: Figure; pts: Star[] }

/**
 * The zodiac constellation of the date, as far as it has been linked. With
 * its last star linked just now it is also handed back as `done`, to have
 * the finishing moment every constellation has.
 */
function monthly(
  { chart: sign, lit, fresh }: MonthSign,
  css: string[],
  style: Style,
): { svg: string; done?: Finished } {
  const pts = monthPts(sign)
  // Its lines are a little fainter than the journey's (0.3). It is in the
  // left box, so its light crosses to the pole star as Leo's does.
  const fig: Figure = {
    name: sign.name,
    meaning: '',
    stars: pts,
    from: sign.from,
    extra: sign.extra,
    lineBoost: 0.75,
    west: true,
  }
  const n = Math.max(0, Math.min(pts.length, Math.floor(lit)))
  const plain = plainOf(style)
  if (!fresh || n < 1) {
    // At rest. In the 'stars' style only its lit stars show, and no line.
    return { svg: figure(fig, pts, n, plain ? { linesTo: 0, bare: true } : {}) }
  }
  if (plain) {
    // The star lights alone. With the last one, the finishing moment draws
    // the lines.
    css.push(...aloneCss('mnew'))
    const svg = figure(fig, pts, n, { linesTo: 0, bare: true, newCls: ' class="mnew"' })
    return n === pts.length ? { svg, done: { fig, pts } } : { svg }
  }
  if (n === pts.length) {
    // Its last star: the last lines are left to draw themselves in.
    return { svg: figure(fig, pts, n, { linesTo: n - 1 }), done: { fig, pts } }
  }
  // The star linked just now: its lines draw themselves, then it lights.
  css.push(
    '.mnew { transform-box: fill-box; transform-origin: center; animation: mlight 2.2s ease-out 2.2s backwards; }',
    '@keyframes mlight { 0% { opacity: 0.32; transform: scale(0.6); } 45% { opacity: 1; transform: scale(1.9); } 100% { opacity: 0.85; transform: scale(1); } }',
  )
  return { svg: figure(fig, pts, n, { linesTo: n - 1, newCls: ' class="mnew"' }) + drawIn(pts, fig, n - 1, 'ml', css, 0.3) }
}

// ---- the clock of Cygnus's moments ---------------------------------------------
//
// Cygnus is drawn by the shader, and so are its moments: a star linked, the
// figure finished. The shader cannot tell when a moment starts (the app
// clears what it keeps when the scene is drawn anew), so the scene tells it,
// with a clock it can read off the picture: two squares in the window's upper
// left corner that stand for CLOCK seconds from the time the scene is drawn.
// One goes evenly from black to red: the time. The other is a steady half
// red: it says a clock is there, and how the picture's colors come through.
// Each is 0.8% of the window a side, whatever the window's size, so the
// shader knows where to look. It paints the sky over both (sky.ts, `moment`).
const CLOCK = 10 // seconds: a finishing moment takes 9

function clockMark(css: string[]): string {
  css.push(
    `.jck { opacity: 0; animation: jck ${CLOCK}s step-end 0s backwards; }`,
    '@keyframes jck { from { opacity: 1; } to { opacity: 1; } }',
    `.jch { animation: jch ${CLOCK}s linear 0s backwards; }`,
    '@keyframes jch { from { opacity: 0; } to { opacity: 1; } }',
  )
  return '<svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none"><g class="jck"><rect width="16" height="8" fill="#000000"/><rect class="jch" width="8" height="8" fill="#ff0000"/><rect x="8" width="8" height="8" fill="#800000"/></g></svg>'
}

// ---- the scene ----------------------------------------------------------------

/**
 * The journey's part of the scene for `tasks` finished tasks. With `event`,
 * the moment of the last task plays once; the markup alone is the settled
 * sky, which is also what reduced motion shows. `right` goes in the box
 * pinned to the window's right edge, `west` in the one pinned to its left,
 * `top` over the whole window, in its own points. `all` draws every sky
 * finished; `sign` is this month's constellation; `style` is how the stars
 * not linked yet show.
 * (The line that pulses while Claude works is the shader's: `waitSegment`.)
 */
export function journey(
  tasks: number,
  event?: JourneyEvent,
  all = false,
  sign?: MonthSign,
  style: Style = 'all',
): { css: string; right: string; west: string; top: string; defs: string } {
  const p = progress(all ? TOTAL : tasks)
  const plain = plainOf(style)
  small = style === 'simple'
  const css: string[] = [
    '.gold { animation: goldbreath 9s ease-in-out infinite; }',
    '@keyframes goldbreath { 0%, 100% { opacity: 1; } 50% { opacity: 0.82; } }',
  ]
  const right: string[] = []
  const west: string[] = []
  const top: string[] = []
  const unseen: string[] = [] // Cygnus: the shader draws it
  const into = (fig: Figure) => (fig.left ? unseen : fig.west ? west : right)
  const result = () => ({
    css: css.join('\n'),
    right: right.join('\n'),
    west: west.join('\n'),
    top: top.join('\n'),
    defs: defsAll(),
  })

  // This month's constellation, unless the journey already shows that one.
  let monthDone: Finished | undefined
  if (sign !== undefined && !isShown(sign.chart.name)) {
    const month = monthly(sign, css, style)
    west.push(month.svg)
    monthDone = all ? undefined : month.done
  }

  if (all) {
    // Every sky at once, just before the last dream is reached.
    SKIES.forEach((sky, s) =>
      sky.figures.forEach((_, i) => {
        const at = placed(s, i)
        into(at.fig).push(figure(at.fig, at.pts, at.pts.length, plain ? { linesTo: 0 } : {}))
      }),
    )
    for (let d = 0; d < SKIES.length - 1; d++) {
      right.push(gold(goldAt(d)))
    }
    const last = SKIES[SKIES.length - 1]!.figures.length
    right.push(pole(POLE, poleLevel(last - 1, last)))
    return result()
  }

  // The constellation having its finishing moment, if any.
  const done =
    event === 'complete'
      ? placed(p.dreams, p.toward - 1)
      : event === 'dream'
        ? placed(p.dreams - 1, SKIES[p.dreams - 1]!.figures.length - 1)
        : undefined

  // How much later the finishing moment's glow, lights and pole star come in
  // the 'stars' style, where the figure's lines all draw first.
  const ended: Finished | undefined = done ?? monthDone
  const late = plain && ended !== undefined ? seqLate(ended.fig, ended.pts.length) : 0
  const t = (seconds: number) => (seconds + late).toFixed(2)

  // Every finished constellation stays, whole: earlier skies, and this sky's
  // so far (in the 'stars' style as its stars alone: its lines were of its
  // finishing moment). In the 'all' style those whose turn has not come
  // stand as waiting stars, no lines.
  SKIES.forEach((sky, s) =>
    sky.figures.forEach((_, i) => {
      const at = placed(s, i)
      if (s < p.dreams || (s === p.dreams && i < p.toward)) {
        const finishing = done !== undefined && done.s === s && done.i === i
        // The one just finished leaves its last lines to draw themselves in;
        // in the 'stars' style its last star lights alone and all its lines
        // are left to the moment.
        const opts = plain
          ? { linesTo: 0, newCls: finishing ? ' class="jnew"' : '' }
          : finishing
            ? { linesTo: at.pts.length - 1 }
            : {}
        into(at.fig).push(figure(at.fig, at.pts, at.pts.length, opts))
        if (finishing && plain) {
          css.push(...aloneCss('jnew'))
        }
      } else if (style === 'all' && (p.resting || s > p.dreams || i > p.toward)) {
        into(at.fig).push(figure(at.fig, at.pts, 0))
      }
    }),
  )

  // The one in progress: its linked stars at their real brightness, the
  // rest waiting as dimmer stars.
  const cur = p.resting ? undefined : placed(p.dreams, p.toward)
  if (cur !== undefined && plain) {
    // The 'stars' style: only its lit stars, no line; the new one lights alone.
    if (event === 'link') {
      css.push(...aloneCss('jnew'))
    }
    into(cur.fig).push(
      figure(cur.fig, cur.pts, p.stars, { linesTo: 0, bare: true, newCls: event === 'link' ? ' class="jnew"' : '' }),
    )
  } else if (cur !== undefined && style === 'turn' && (event === 'complete' || event === 'dream')) {
    // The 'turn' style: the figure before it was finished just now, so this
    // one comes into the sky. Its waiting stars fade in one after another as
    // that moment ends (the light has reached the pole star; the gold star
    // is settling), not all at once with the moment's first frame.
    const from = event === 'dream' ? 11 : 8.8
    css.push('@keyframes jwait { from { opacity: 0; } }')
    cur.pts.forEach((_, i) =>
      css.push(`.jw${i} { animation: jwait 1.4s ease-out ${(from + i * 0.2).toFixed(1)}s backwards; }`),
    )
    into(cur.fig).push(figure(cur.fig, cur.pts, p.stars, { waitCls: i => ` class="jw${i}"` }))
  } else if (cur !== undefined && event === 'link') {
    // The new star's lines draw themselves, slowly, then the star lights.
    into(cur.fig).push(
      figure(cur.fig, cur.pts, p.stars, { linesTo: p.stars - 1, newCls: ' class="jnew"' }),
      drawIn(cur.pts, cur.fig, p.stars - 1, 'jl', css, 0.3),
    )
    css.push(
      '.jnew { transform-box: fill-box; transform-origin: center; animation: jlight 2.2s ease-out 2.2s backwards; }',
      '@keyframes jlight { 0% { opacity: 0.32; transform: scale(0.6); } 45% { opacity: 1; transform: scale(1.9); } 100% { opacity: 0.85; transform: scale(1); } }',
    )
  } else if (cur !== undefined) {
    into(cur.fig).push(figure(cur.fig, cur.pts, p.stars))
  }

  // A moment of Cygnus's: the shader plays it, by the scene's clock. Where
  // Cygnus waits for its turn to show, its coming into the sky is one too.
  const comes = style !== 'all' && event === 'complete' && cur?.fig.left === true
  if ((event === 'link' && cur?.fig.left === true) || done?.fig.left === true || comes) {
    top.push(clockMark(css))
  }

  // Gold stars, one for each dream reached, and the pole star still on its way.
  for (let d = 0; d < p.dreams; d++) {
    const cls = event === 'dream' && d === p.dreams - 1 ? 'gold jgold' : 'gold'
    right.push(gold(goldAt(d), cls))
  }
  const level = p.resting ? poleLevel(0, 1) : poleLevel(p.toward, p.count)
  right.push(pole(POLE, level, event === 'complete' || monthDone !== undefined ? 'jpole' : ''))

  // The constellation whose light leaves for the pole star: the journey's
  // (Cygnus's is the shader's), or this month's with its last star.
  const leaving: Finished | undefined = done !== undefined ? (done.fig.left ? undefined : done) : monthDone
  if (leaving !== undefined) {
    // The finished constellation: its last lines draw, the whole figure
    // glows once, every star sends a small light to the figure's middle (one
    // task each), and there they merge into one light that leaves for the
    // pole star.
    const n = leaving.pts.length
    const cx = leaving.pts.reduce((s, q) => s + q.x, 0) / n
    const cy = leaving.pts.reduce((s, q) => s + q.y, 0) / n
    const target = POLE
    const orb = '<circle r="10" fill="url(#poleglow)" opacity="0.7"/><circle r="1.6" fill="#ffffff"/>'
    css.push(
      `.jglow { opacity: 0; animation: jglow 3.6s ease-in-out ${t(2.4)}s backwards; }`,
      '@keyframes jglow { 0% { opacity: 0.35; } 40% { opacity: 1; } 100% { opacity: 0; } }',
      `.jmerge { opacity: 0; animation: jmerge 1.2s ease-out ${t(4.7)}s backwards; }`,
      '@keyframes jmerge { 0% { opacity: 0; transform: scale(0.4); } 45% { opacity: 1; transform: scale(1.25); } 100% { opacity: 0; transform: scale(1); } }',
    )
    into(leaving.fig).push(
      `<g class="jglow">${edges(leaving.fig, n)
        .map(e => line(leaving.pts, e, `${LINE} opacity="0.75"`))
        .join('')}${leaving.pts
        .map(
          s =>
            `<circle cx="${f(s.x)}" cy="${f(s.y)}" r="1.6" fill="${COLOR[s.spec]}"/><circle cx="${f(s.x)}" cy="${f(s.y)}" r="6" fill="url(#glow${s.spec})" opacity="0.6"/>`,
        )
        .join('')}</g>`,
      plain ? drawAll(leaving.pts, leaving.fig, css, late) : drawIn(leaving.pts, leaving.fig, n - 1, 'jd', css, 0.2),
      ...leaving.pts.map((q, i) => {
        css.push(
          `.jsp${i} { opacity: 0; animation: jsp${i} 1.4s cubic-bezier(0.5, 0, 0.3, 1) ${t(3.5 + i * 0.07)}s backwards; }`,
          `@keyframes jsp${i} { 0% { transform: translate(${f(q.x)}px, ${f(q.y)}px); opacity: 0; } 20% { opacity: 0.85; } 85% { opacity: 0.85; } 100% { transform: translate(${f(cx)}px, ${f(cy)}px); opacity: 0; } }`,
        )
        return `<g class="jsp${i}"><circle r="5" fill="url(#glow${q.spec})" opacity="0.8"/><circle r="1.1" fill="${COLOR[q.spec]}"/></g>`
      }),
      `<g transform="translate(${f(cx)} ${f(cy)})"><g class="jmerge"><circle r="12" fill="url(#poleglow)"/><circle r="1.8" fill="#ffffff"/></g></g>`,
    )
    if (leaving.fig.west) {
      // From the left box the light crosses behind the chat: one light leaves
      // the left box's edge, and another enters the right box in step with
      // it, as if the two boxes lay GAP apart, and goes on to the pole star.
      const GAP = 960
      const dx = 420 + GAP + target.x - cx
      const dy = target.y - cy
      const out = (430 - cx) / dx
      const back = (410 + GAP - cx) / dx
      const T = 3.2
      css.push(
        `.jorbw { opacity: 0; animation: jorbw ${(out * T).toFixed(2)}s linear ${t(5.3)}s backwards; }`,
        `@keyframes jorbw { 0% { transform: translate(${f(cx)}px, ${f(cy)}px); opacity: 0; } 30% { opacity: 0.9; } 100% { transform: translate(430px, ${f(cy + dy * out)}px); opacity: 0.85; } }`,
        `.jorbe { opacity: 0; animation: jorbe ${((1 - back) * T).toFixed(2)}s linear ${t(5.3 + back * T)}s backwards; }`,
        `@keyframes jorbe { 0% { transform: translate(-10px, ${f(cy + dy * back)}px); opacity: 0.85; } 75% { opacity: 0.8; } 100% { transform: translate(${f(target.x)}px, ${f(target.y)}px); opacity: 0; } }`,
      )
      west.push(`<g class="jorbw">${orb}</g>`)
      right.push(`<g class="jorbe">${orb}</g>`)
    } else {
      css.push(
        `.jorb { opacity: 0; animation: jorb 3.2s cubic-bezier(0.45, 0, 0.25, 1) ${t(5.3)}s backwards; }`,
        `@keyframes jorb { 0% { transform: translate(${f(cx)}px, ${f(cy)}px); opacity: 0; } 15% { opacity: 0.9; } 85% { opacity: 0.8; } 100% { transform: translate(${f(target.x)}px, ${f(target.y)}px); opacity: 0; } }`,
      )
      right.push(`<g class="jorb">${orb}</g>`)
    }
  }

  if (event === 'complete' || monthDone !== undefined) {
    // The light arrives: the pole star swells a little and settles brighter
    // (its brightness grows with the journey's constellations only).
    css.push(
      `.jpole { animation: jpole 2.6s ease-out ${t(8.3)}s backwards; }`,
      '@keyframes jpole { 0% { opacity: 0.8; transform: scale(1); } 35% { opacity: 1; transform: scale(1.45); } 100% { opacity: 1; transform: scale(1); } }',
    )
  }

  if (event === 'dream') {
    // The dream is reached: the pole star, at its brightest, gives one great,
    // slow flare; a gold star leaves it and settles beside it; and the pole
    // star, still in its place, dims to begin the next dream.
    const g = goldAt(p.dreams - 1)
    css.push(
      `.jflare { opacity: 0; animation: jflare 3.4s ease-out ${t(8.3)}s backwards; }`,
      '@keyframes jflare { 0% { opacity: 0; transform: scale(0.4); } 25% { opacity: 0.55; } 100% { opacity: 0; transform: scale(1.6); } }',
      `.jwhite { opacity: 0; animation: jwhite 4s ease-in-out ${t(8.1)}s backwards; }`,
      '@keyframes jwhite { 0% { opacity: 1; } 45% { opacity: 1; } 100% { opacity: 0; } }',
      `.jgold { animation: jgoldgo 2.8s cubic-bezier(0.3, 0, 0.2, 1) ${t(9.6)}s backwards, goldbreath 9s ease-in-out ${t(12.4)}s infinite; }`,
      `@keyframes jgoldgo { 0% { opacity: 0; transform: translate(${f(POLE.x - g.x)}px, ${f(POLE.y - g.y)}px); } 25% { opacity: 1; } 100% { opacity: 1; transform: translate(0px, 0px); } }`,
    )
    right.push(
      `<g transform="translate(${f(POLE.x)} ${f(POLE.y)})"><g class="jflare"><circle r="70" fill="url(#poleglow)"/></g></g>`,
      pole(POLE, 1, 'jwhite'),
    )
  }

  return result()
}

/** Gradients the journey uses: the pole star's, gold's, and each star color's halo. */
function defsAll(): string {
  const glow = (Object.keys(COLOR) as Spectral[])
    .map(
      k => `<radialGradient id="glow${k}" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="${COLOR[k]}" stop-opacity="0.45"/>
<stop offset="0.4" stop-color="${COLOR[k]}" stop-opacity="0.1"/>
<stop offset="1" stop-color="${COLOR[k]}" stop-opacity="0"/>
</radialGradient>`,
    )
    .join('\n')

  return `<radialGradient id="poleglow" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#f3f1ea" stop-opacity="0.55"/>
<stop offset="0.35" stop-color="#e6e6e4" stop-opacity="0.16"/>
<stop offset="1" stop-color="#e6e6e4" stop-opacity="0"/>
</radialGradient>
<radialGradient id="goldglow" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#f0d38f" stop-opacity="0.4"/>
<stop offset="0.4" stop-color="#e8c77e" stop-opacity="0.1"/>
<stop offset="1" stop-color="#e8c77e" stop-opacity="0"/>
</radialGradient>
${glow}`
}
