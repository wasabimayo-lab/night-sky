import {
  abs,
  type Buffer,
  buffer,
  clamp,
  composer,
  dot,
  dt,
  exp,
  first,
  floor,
  fract,
  length,
  min,
  max,
  mix,
  normalize,
  picture,
  pointers,
  pow,
  range,
  scene,
  shader,
  size,
  sin,
  smoothstep,
  step,
  table,
  time,
  values,
  vec2,
  vec3,
  vec4,
} from 'claude-code/shader'

// A hash that keeps its precision at large pixel coordinates, for the grain.
function grain(c: vec2): number {
  let p3 = vec3(fract(vec3(c.x, c.y, c.x) * 0.1031))
  p3 = vec3(p3 + dot(p3, vec3(p3.y, p3.z, p3.x) + 33.33))
  return fract((p3.x + p3.y) * p3.z)
}

// The backdrop's size in points: the window's. Every position the SVG lays
// out is worked out against it, turned to the shader's y, which points up.
function backdrop(): vec2 {
  return vec2(size)
}

function hash(c: number): number {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453)
}

// Smoothed pointer position, 0 to 1, so the near stars drift after the mouse.
const aim: Buffer = buffer({ size: [1, 1], float: 16, filter: 'nearest' }, p => {
  const prev = aim.at(vec2(0, 0))
  let target = vec2(prev.x, prev.y)
  let seen = prev.w
  for (const q of pointers) {
    if (q.gone <= 0) {
      target = vec2(q.where.x, q.where.y)
      seen = 1
    }
  }
  if (seen < 0.5) {
    target = vec2(0.5, 0.5)
  }
  const k = 1 - exp(-dt * 2.5)
  const next = mix(vec2(prev.x, prev.y), target, seen < 0.5 ? 1 : k)
  return vec4(next.x, next.y, 0, seen)
})

const COOLDOWN = 2 // seconds between click-made shooting stars

// Four slots of click-made shooting stars: x, y (points), start time, live.
const shots: Buffer = buffer({ size: [4, 1], float: 32, filter: 'nearest' }, p => {
  const i = floor(p.cell.x)
  const mine = shots.at(vec2(i, 0))
  // The slot started longest ago takes the next press.
  let oldest = 0
  let oldestT = 1e9
  let newestT = -1e9
  for (const j of range(4)) {
    const s = shots.at(vec2(j, 0))
    const t = s.w > 0.5 ? s.z : -1e9
    if (t < oldestT) {
      oldestT = t
      oldest = j
    }
    if (t > newestT) {
      newestT = t
    }
  }
  let out = vec4(mine)
  // A press within COOLDOWN seconds of the last shooting star is ignored.
  let taken = time - newestT < COOLDOWN ? 1 : 0
  for (const q of pointers) {
    if (q.down > 0.5 && q.age <= 0 && taken < 0.5) {
      taken = 1
      if (oldest === i) {
        out = vec4(q.at.x, q.at.y, time, 1)
      }
    }
  }
  return out
})

const MOUSE = 0 // 1 turns the mouse effects back on

const DIR = vec2(0.88, -0.47) // down and to the right; shader y points up
const SPEED = 520
const TAIL = 150

function starLayer(q: number, cellSize: number, density: number, uvY: number): number {
  const cell = floor(q / cellSize)
  const h1 = hash(cell)
  const h2 = hash(cell + vec2(17.3, 5.1))
  const h3 = hash(cell + vec2(3.7, 41.9))
  const pos = (cell + vec2(0.15 + 0.7 * h2, 0.15 + 0.7 * h3)) * cellSize
  const d = length(q - pos)
  const present = step(1 - density, h1)
  const twinkle = 0.7 + 0.3 * sin(time * (0.5 + h2 * 0.9) + h3 * 40)
  const sky = smoothstep(0.3, 0.45, uvY)
  return present * smoothstep(1.7, 0.2, d) * (0.35 + 0.5 * h3) * twinkle * sky
}

// Six directions around a point; the first three are three axes, 60 degrees
// apart (the wipe behind the chat taps either side along each).
const RING = table([
  [1, 0],
  [0.5, 0.866],
  [-0.5, 0.866],
  [-1, 0],
  [-0.5, -0.866],
  [0.5, -0.866],
])

const FEATHER = 120 // points over which the frost fades in at the column's sides
const MARGIN = 28 // points the frost reaches past the prompt box
const FROST = 0.22 // how far the column leans to a soft charcoal haze
const HAZE = vec3(0.118, 0.129, 0.149) // #1e2126, a touch lighter than the sky
const CLEAR = 3 // points a tap reaches past a star; stars are under 3 points wide

// ---- the chat box, held ----------------------------------------------------------
//
// The app reports the prompt box (`composer`) only part of the time. It
// reports none (all zeros) for the first twenty seconds or so after it
// starts, and for as long as a question stands over or above the prompt: a
// question dialog, or the next-step box that ends a turn with buttons, until
// the person sends a message. Through those times it feeds the shader no
// pointers either, so nothing here can tell where the chat is, or whether
// the sidebar has opened or closed. The last box reported is kept, so the
// haze, the cleared band and the left group stay where the chat last was.
// x, y: the box's left and right, 0 to 1; z: 1 once a box has been reported;
// w: the box's middle as the haze and the cleared band follow it. When the
// sidebar opens or closes the chat jumps to its new place; the band slides
// there in about a second, so the stars beside the chat come and go in a
// sweep, not all at once.
//
// Until then the box stands where the app puts it with the sidebar open: a
// person comes to a chat from the sidebar, so it is open more often than
// not when the shader starts, and the left group is then in its place from
// the first frame. It is also the safer guess: with the sidebar in fact
// closed the left group sits a little right of its place, in full view,
// where the other guess would leave it under an open sidebar.
const SIDEBAR = 244 // points: the open sidebar's width
const CHAT_HALF = 325 // points: half the chat's width in a wide window

const chatBox: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const prev = chatBox.at(vec2(0, 0))
  const wide = composer.z - composer.x > 0.05
  const known = !first && prev.z > 0.5
  const mid = (SIDEBAR + size.x) / 2
  const half = min(CHAT_HALF, size.x * 0.2)
  const left = wide ? composer.x : known ? prev.x : (mid - half) / size.x
  const right = wide ? composer.z : known ? prev.y : (mid + half) / size.x
  const at = (left + right) / 2
  const soft = !first && prev.w > 0.001 ? mix(prev.w, at, 1 - exp(-dt * 4)) : at
  return vec4(left, right, wide || known ? 1 : 0, soft)
})

// The chat box's left and right in points, as the band follows them.
//
// In the 'simple' style there is no band: it is put far off the window's
// left, where `column` and `words` are 0 at every pixel. The sky behind the
// chat is then as it is everywhere else, stars and all, with no haze over
// it, and nothing in the picture depends on where the chat is.
function band(): vec2 {
  const c = chat()
  const half = (c.y - c.x) / 2
  const none = fixedStyle()
  return vec2(mix((c.w - half) * size.x, -10000, none), mix((c.w + half) * size.x, -10000, none))
}

function chat(): vec4 {
  return chatBox.at(vec2(0, 0))
}

// 0 outside the chat column, 1 inside, soft at its sides. The column is
// the prompt box's width. `b` is the band (`band`), as the picture read it.
function column(x: number, b: vec2): number {
  const left = b.x - MARGIN
  const right = b.y + MARGIN
  return smoothstep(left - FEATHER, left, x) * (1 - smoothstep(right, right + FEATHER, x))
}

// The same column, close to the words: where stars and lines are cleared
// away. It is narrower than the haze, so a constellation near the chat, as
// when the sidebar opens and the chat moves over, is not faded with it.
const NEAR = 10 // points past the prompt box that are cleared
const NEAR_FEATHER = 36

function words(x: number, b: vec2): number {
  const left = b.x - NEAR
  const right = b.y + NEAR
  return smoothstep(left - NEAR_FEATHER, left, x) * (1 - smoothstep(right, right + NEAR_FEATHER, x))
}

// ---- what is open beside the chat ------------------------------------------------
//
// The app says where the prompt box is, not what is open beside the chat,
// and the chat sits in the middle of the room left between the two. The
// groups go by one plain rule each, from where the chat is alone, with
// nothing remembered and nothing guessed:
//
//   the chat right of the window's middle   the left group follows it (the
//                                           sidebar has opened); the right
//                                           group stays
//   the chat left of the middle             the right group moves left, by
//                                           twice as far as the chat moved
//                                           (a side panel has opened); the
//                                           left group stays
//
// With the sidebar closed, twice the chat's move is the panel's width, and
// the right group hangs from the panel's edge. With the sidebar open too, it
// falls short by the sidebar's width, and that much of the group lies under
// the panel. Where the room beside the chat is too narrow for a group, part
// of it lies behind the chat. The right group moves four tenths of the
// window at most.
const LEAN = 30 // points off the middle before the chat counts as moved

// How far the chat's middle stands right (+) or left (-) of the window's, in points.
function chatOff(): number {
  const c = chat()
  return ((c.x + c.y) / 2 - 0.5) * size.x
}

// How far the right group is to stand from its place: 0, or less (to the left).
function eastAim(): number {
  const off = chatOff()
  return off < -LEAN ? max(2 * off, -0.4 * size.x) * (1 - fixedStyle()) : 0
}

// How far it is moved now, as it slides there (kept in `nowBox`, below).
function eastShift(): number {
  return nowBox.at(vec2(0, 0)).w
}

// ---- constellation lines ---------------------------------------------------

// The first 120 scene stars above the mountains (a shader holds only so
// many numbers), as the SVG places them in its
// 1600 x 900 viewBox. Generated from register.tsx's star list (same seed).
const STARS = table([
  [1369, 253],
  [1556, 372],
  [579, 338],
  [573, 125],
  [730, 75],
  [135, 425],
  [564, 219],
  [775, 125],
  [788, 122],
  [1106, 533],
  [1412, 260],
  [805, 338],
  [1415, 145],
  [334, 36],
  [337, 357],
  [563, 144],
  [1119, 309],
  [160, 270],
  [1238, 162],
  [1195, 305],
  [297, 18],
  [140, 257],
  [886, 355],
  [1083, 164],
  [1197, 302],
  [938, 107],
  [739, 189],
  [851, 202],
  [45, 228],
  [1455, 300],
  [392, 302],
  [1511, 96],
  [288, 478],
  [1393, 318],
  [462, 278],
  [995, 76],
  [1051, 158],
  [1559, 0],
  [1397, 290],
  [772, 184],
  [666, 463],
  [1220, 326],
  [496, 313],
  [1386, 123],
  [647, 344],
  [124, 392],
  [376, 308],
  [697, 127],
  [1366, 537],
  [1144, 257],
  [279, 341],
  [516, 178],
  [1239, 333],
  [299, 440],
  [65, 432],
  [627, 139],
  [1387, 335],
  [1385, 181],
  [776, 396],
  [361, 486],
  [778, 79],
  [319, 18],
  [402, 288],
  [196, 139],
  [1530, 312],
  [1126, 176],
  [1082, 473],
  [241, 302],
  [1496, 136],
  [963, 473],
  [1196, 292],
  [911, 283],
  [832, 284],
  [952, 216],
  [1323, 221],
  [1135, 473],
  [230, 321],
  [471, 161],
  [1057, 11],
  [1248, 289],
  [1570, 260],
  [1111, 514],
  [80, 402],
  [1491, 86],
  [677, 450],
  [44, 370],
  [828, 525],
  [1573, 174],
  [1426, 326],
  [1322, 132],
  [1585, 389],
  [133, 114],
  [47, 279],
  [772, 266],
  [1044, 249],
  [275, 509],
  [921, 133],
  [1009, 267],
  [1252, 21],
  [1031, 460],
  [406, 19],
  [159, 161],
  [1312, 456],
  [986, 26],
  [652, 249],
  [1598, 417],
  [1020, 128],
  [796, 204],
  [1276, 531],
  [885, 365],
  [1542, 143],
  [253, 522],
  [735, 319],
  [1344, 354],
  [510, 83],
  [982, 92],
  [413, 260],
  [1477, 219],
  [576, 274],
  [544, 206],
])
const STAR_COUNT = 120

const LINK = 260 // points: the farthest a line may reach to the next star
const DRAW = 0.7 // seconds each line takes to draw
const REST = 1.8 // seconds the finished figure stays
const FADE = 1.6 // seconds the fade takes
const LINE = 0.24 // how bright a line is
const SILVER = vec3(0.8, 0.83, 0.88)

// Where a scene star sits on screen, in points, y up: the SVG fills the
// window by "xMidYMid slice".
function starPoint(i: number): vec2 {
  const s = vec2(STARS.at(i))
  const k = max(backdrop().x / 1600, backdrop().y / 900)
  const ox = (backdrop().x - 1600 * k) / 2
  const oy = (backdrop().y - 900 * k) / 2
  return vec2(s.x * k + ox, backdrop().y - (s.y * k + oy))
}

// What the searches share, worked out once a frame: the SVG's scale and
// offset (x, y-flip) and the chat column's sides, in points.
type Frame = { k: number; ox: number; top: number; left: number; right: number }

function frameNow(): Frame {
  const k = max(backdrop().x / 1600, backdrop().y / 900)
  return {
    k: k,
    ox: (backdrop().x - 1600 * k) / 2,
    top: backdrop().y - (backdrop().y - 900 * k) / 2,
    left: chat().x * size.x - MARGIN - FEATHER * 0.5,
    right: chat().y * size.x + MARGIN + FEATHER * 0.5,
  }
}

function placed(i: number, f: Frame): vec2 {
  const s = vec2(STARS.at(i))
  return vec2(s.x * f.k + f.ox, f.top - s.y * f.k)
}

function hidden(x: number, f: Frame): boolean {
  return x > f.left && x < f.right
}

// The next star of the figure: near, but picked with a little chance so the
// same spot gives different figures, never doubling straight back, never
// behind the chat column. -1 when none is within reach.
function pickNext(from: vec2, used: vec4, dir: vec2, seed: number, f: Frame): number {
  let best = -1
  let bestScore = 1e9
  for (const i of range(STAR_COUNT)) {
    const v = vec2(placed(i, f) - from)
    const d = length(v)
    const isUsed = i === used.x || i === used.y || i === used.z || i === used.w
    const score = d * (0.55 + 0.9 * fract((i * 0.618034 + seed) * 13.7))
    if (!isUsed && d < LINK && dot(v, dir) > -0.6 * d && !hidden(from.x + v.x, f) && score < bestScore) {
      bestScore = score
      best = i
    }
  }
  return best
}

// One figure at a time. Texel 0: its star indices + 1 (0 for none).
// Texel 1: when it started. A new click takes it once the last has faded.
const cons: Buffer = buffer({ size: [2, 1], float: 32, filter: 'nearest' }, p => {
  const texel = floor(p.cell.x)
  const prev = cons.at(vec2(texel, 0))
  const stars = cons.at(vec2(0, 0))
  const started = cons.at(vec2(1, 0)).x
  const lines = step(0.5, stars.y) + step(0.5, stars.z) + step(0.5, stars.w)
  const free = stars.x < 0.5 || time - started > lines * DRAW + REST + FADE
  // The press this frame, if any; the search runs once, outside this loop.
  let pressed = 0
  let at = vec2(0, 0)
  for (const q of pointers) {
    if (q.down > 0.5 && q.age <= 0 && pressed < 0.5) {
      pressed = 1
      at = vec2(q.at)
    }
  }
  let out = vec4(prev)
  if (pressed > 0.5 && free) {
    const seed = fract(at.x * 0.0137 + at.y * 0.0291 + time * 0.173)
    // How many lines: mostly two, sometimes one.
    const want = seed < 0.25 ? 1 : 2
    const f = frameNow()
    // The star nearest the click, outside the chat column.
    let i0 = -1
    let d0 = 1e9
    for (const i of range(STAR_COUNT)) {
      const pt = placed(i, f)
      const d = length(pt - at)
      if (d < d0 && !hidden(pt.x, f)) {
        d0 = d
        i0 = i
      }
    }
    const p0 = placed(i0, f)
    let i1 = -1
    let i2 = -1
    let i3 = -1
    if (i0 >= 0) {
      i1 = pickNext(p0, vec4(i0, -1, -1, -1), vec2(0, 0), seed, f)
    }
    const p1 = placed(i1, f)
    if (i1 >= 0 && want > 1.5) {
      i2 = pickNext(p1, vec4(i0, i1, -1, -1), vec2(normalize(vec2(p1 - p0))), seed + 0.31, f)
    }
    if (i1 >= 0) {
      out = texel < 0.5 ? vec4(i0 + 1, i1 + 1, i2 + 1, i3 + 1) : vec4(time, 0, 0, 0)
    }
  }
  return out
})

// Distance from q to the segment a-b.
function toSegment(q: vec2, a: vec2, b: vec2): number {
  const pa = vec2(q - a)
  const ba = vec2(b - a)
  const h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0, 1)
  return length(pa - ba * h)
}

// A star lit by a line: a small core in a faint halo.
function lit(q: vec2, at: vec2): number {
  const d = length(q - at)
  return smoothstep(2, 0, d) * 0.4 + smoothstep(8, 0, d) * 0.09
}

// One line of the figure, drawn from its start over its turn.
function segment(q: vec2, a: vec2, b: vec2, age: number, turn: number, present: number): number {
  const grow = smoothstep(turn * DRAW, (turn + 1) * DRAW, age) * present
  return smoothstep(0.7, 0.1, toSegment(q, a, vec2(a + (b - a) * grow))) * step(0.001, grow)
}

// The silver light of the figure at q.
function constellation(q: vec2): number {
  const c = cons.at(vec2(0, 0))
  const age = time - cons.at(vec2(1, 0)).x
  const has1 = step(0.5, c.y)
  const has2 = step(0.5, c.z)
  const has3 = step(0.5, c.w)
  const lines = has1 + has2 + has3
  const fadeAt = lines * DRAW + REST
  const on = step(0.5, c.x) * (1 - smoothstep(fadeAt, fadeAt + FADE, age))
  const s0 = starPoint(c.x - 1)
  const s1 = starPoint(max(c.y - 1, 0))
  const s2 = starPoint(max(c.z - 1, 0))
  const s3 = starPoint(max(c.w - 1, 0))
  const line =
    segment(q, s0, s1, age, 0, has1) + segment(q, s1, s2, age, 1, has2) + segment(q, s2, s3, age, 2, has3)
  const glow =
    lit(q, s0) * smoothstep(0, 0.5, age) +
    lit(q, s1) * smoothstep(DRAW * 0.85, DRAW + 0.5, age) * has1 +
    lit(q, s2) * smoothstep(DRAW * 1.85, 2 * DRAW + 0.5, age) * has2 +
    lit(q, s3) * smoothstep(DRAW * 2.85, 3 * DRAW + 0.5, age) * has3
  return on * (line * LINE + glow)
}

// ---- the clock of Cygnus's moments ----------------------------------------------
//
// When a task links a star of Cygnus or finishes it, the moment plays here,
// in the shader, and it has to start when the scene with that task is drawn.
// The shader cannot keep that time itself: the app clears its buffers when
// the scene is drawn anew, which is the very frame the moment starts on. So
// the scene carries the clock (journey.ts, `clockMark`): for CLOCK seconds
// from the time it is drawn, two small squares stand in the window's upper
// left corner (each 0.8% of the window a side), one going evenly from black
// to red, the other a steady half red. The first is the time; the second says a clock is there at all, and
// whether the picture comes with its colors as written or turned to linear
// light. The picture paints the sky over both.
//
// x: seconds into the moment (100 with no clock); y: 1 while a clock runs.
const CLOCK = 10 // seconds, as journey.ts has it
const MARK = 0.008 // of the window: each square's side

const moment: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const y = 1 - MARK / 2
  const hand = scene.sample(vec2(MARK / 2, y))
  const half = scene.sample(vec2(MARK * 1.5, y))
  const on = half.r > 0.1 && half.g < half.r * 0.3 ? 1 : 0
  // Half red reads 0.5 as written, 0.21 in linear light.
  const written = half.r < 0.35 ? clamp(1.055 * pow(max(hand.r, 0), 1 / 2.4) - 0.055, 0, 1) : hand.r
  return vec4(on > 0.5 ? written * CLOCK : 100, on, 0, 0)
})

// ---- Cygnus, left of the chat ------------------------------------------------
//
// The journey's Cygnus (journey.ts) flies on the Milky Way to the left of the
// chat. The app does not say where the sidebar ends, but the chat sits in the
// middle of the space beside it, so the free space on its left is as wide as
// the free space on its right: Cygnus goes to the middle of it, and slides
// there smoothly when the sidebar opens or closes. register.tsx sends how far
// Cygnus has come.

const V = values({
  cygLit: [0, 6],
  // journey.ts, `cygnus`: 0 hidden, 1 shown, 2 finished in this sky, 3 shown
  // while the task in hand links another figure (its next line does not
  // pulse); plus 4 in the 'stars' style: no unlit star, lines in the finishing moment alone;
  // plus 8 more in the 'simple' style: smaller stars, and nothing moves with the sidebar or a panel.
  cygMode: [0, 15],
  // The line the task in hand will draw: from, to, in the right box's
  // coordinates, or the left box's plus 1000 (journey.ts, waitSegment).
  // All zeros when there is none.
  waitAX: [0, 2000],
  waitAY: [0, 900],
  waitBX: [0, 2000],
  waitBY: [0, 900],
  // 1 on Chilseok night (days.ts): the Weaver and the Herdsman meet.
  chilseok: [0, 1],
  // 1 while Claude works: the line this task will draw pulses.
  working: [0, 1],
})

// 1 in the 'simple' style (journey.ts): the bright stars are smaller,
// neither group moves when the sidebar or a side panel opens, and there is
// no band behind the chat.
function fixedStyle(): number {
  return step(7.5, V.cygMode)
}

// The pole star in the right box, as journey.ts places it (POLE).
const POLE_X = 330
const POLE_Y = 215

// ---- while Claude works ------------------------------------------------------------
//
// The line the task in hand will draw breathes, with the star it leads to.
// It is drawn here, not in the SVG, so it comes in from nothing, slowly, when
// work begins, keeps an even rhythm at every frame, and fades when work ends.

// x: how much of it shows, 0 to 1, rising over a second or two and falling
// in a fraction of one; y: the time work began; z: 1 while working.
const work: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const prev = work.at(vec2(0, 0))
  const on = V.working > 0.5
  const was = !first && prev.z > 0.5
  const shown = first ? 0 : mix(prev.x, on ? 1 : 0, 1 - exp(-dt * (on ? 1.2 : 5)))
  return vec4(shown, on && !was ? time : prev.y, on ? 1 : 0, 0)
})

// The line itself, kept from while Claude worked, so that it fades where it
// was when the next task's line is already the one the mod names.
const waitSeg: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const prev = waitSeg.at(vec2(0, 0))
  const on = V.working > 0.5
  return vec4(on ? V.waitAX : prev.x, on ? V.waitAY : prev.y, on ? V.waitBX : prev.z, on ? V.waitBY : prev.w)
})

// How bright the waiting line is now, 0 to 0.8: a slow breath, three seconds
// long, that starts at its faintest the moment work begins.
function breath(): number {
  const w = work.at(vec2(0, 0))
  return w.x * (0.15 + 0.65 * (0.5 + 0.5 * sin((time - w.y) * 2.1 - 1.5708)))
}

// Each star in the left box (300 x 900, around Sadr at 150, 450), east to
// the left as the sky is seen: x, y,
// radius and opacity from its apparent magnitude, as journey.ts draws it.
const CYG = table([
  [145, 406, 2.14, 0.96], // Deneb, mag 1.25
  [150, 450, 1.71, 0.86], // Sadr, mag 2.23
  [106, 473, 1.61, 0.83], // Gienah, mag 2.48
  [192, 437, 1.45, 0.79], // Delta Cygni, mag 2.87
  [158, 492, 1.11, 0.68], // Eta Cygni, mag 3.89
  [166, 536, 1.38, 0.77], // Albireo, mag 3.08
])
// Colors by spectral class, as journey.ts has them: A bluish-white, F white,
// K orange, B blue-white.
const CYG_COLOR = table([
  [0.82, 0.86, 1],
  [0.97, 0.97, 1],
  [1, 0.82, 0.63],
  [0.7, 0.78, 1],
  [1, 0.82, 0.63],
  [1, 0.82, 0.63],
])
const CYG_FROM = table([0, 0, 1, 1, 1, 4])

// Scale of the left box as the SVG lays it out ("meet").
function leftScale(): number {
  return min(1, backdrop().y / 900)
}

// A Cygnus star in points, y up, with the box's left edge at `left`.
function cygAt(i: number, left: number): vec2 {
  const s = vec4(CYG.at(i))
  const k = leftScale()
  const top = (backdrop().y - 900 * k) / 2
  return vec2(left + s.x * k, backdrop().y - (top + s.y * k))
}

// The box's left edge with nothing open beside the chat: the chat is in the
// middle of the window, and this is where the SVG draws the rest of the left
// group.
function cygHome(): number {
  const edge = size.x / 2 - min(CHAT_HALF, size.x * 0.2) - MARGIN - FEATHER * 0.6
  return edge / 2 - 150 * leftScale()
}

// Where the box's left edge should be now, and how visible Cygnus is there.
// With the chat right of the window's middle (the sidebar open) it is the
// middle of the free space left of the chat, which is as wide as the free
// space on the chat's right. Else it is the box's own place: a side panel
// moves the chat left, and the left group stays where it is.
function cygTarget(): vec2 {
  const colL = chat().x * size.x - MARGIN - FEATHER * 0.6
  const colR = chat().y * size.x + MARGIN + FEATHER * 0.6
  const follow = step(LEAN, chatOff()) * (1 - fixedStyle())
  const free = mix(colL, size.x - colR, follow)
  // (In the 'simple' style Cygnus always shows, as the rest of the sky does
  // there, behind the chat too.)
  return vec2(mix(cygHome(), colL - free / 2 - 150 * leftScale(), follow), max(smoothstep(100, 150, free), fixedStyle()))
}

// Where Cygnus is headed. x: the box's left edge; y: the same with the chat
// centered (where the SVG draws the rest of the left group); z: 0 never set
// (or the buffer was cleared), else 1 plus how visible Cygnus is there (0 to
// 1); w: 1 on a frame that places it at once, with no slide.
//
// With the chat in the middle of the window (the sidebar closed), the place
// is worked out from the window alone, not from the box the app reports: so
// nothing shifts when a report comes in or goes missing. Only a chat that
// sits right of the middle, as with the sidebar open, is followed (see
// `beside`). Before any report the chat box is the one `chatBox` assumes,
// with the sidebar open; if the first report says otherwise, the group
// slides over.
const cygAim: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const prev = cygAim.at(vec2(0, 0))
  const blank = first || prev.z < 0.25
  const centered = cygHome()
  const to = cygTarget()
  const take = blank || abs(to.x - prev.x) > 4
  return vec4(take ? to.x : prev.x, centered, 1 + to.y, blank ? 1 : 0)
})

// Cygnus's state, kept between frames: lit stars; 1 once it has been set, 2
// in the 'stars' style; its mode, 0 to 3; and the box's left edge as it
// slides.
const cyg: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const prev = cyg.at(vec2(0, 0))
  // A cleared buffer (the app clears them when the scene is drawn anew)
  // starts over in place: no sliding in from the edge.
  const lost = first || prev.y < 0.5
  const aim = cygAim.at(vec2(0, 0))
  const left = lost || aim.w > 0.5 ? aim.x : mix(prev.w, aim.x, 1 - exp(-dt * 6))
  const all = floor(V.cygMode + 0.5)
  const raw = all - 8 * step(7.5, all)
  const plain = step(3.5, raw)
  return vec4(floor(V.cygLit + 0.5), 1 + plain, raw - 4 * plain, left)
})

// The pole star in points, y up, from the right box ("meet", right-aligned,
// and moved left of a side panel).
function poleNow(): vec2 {
  const k = min(backdrop().x / 420, backdrop().y / 900)
  const ox = backdrop().x - 420 * k + eastShift()
  const oy = (backdrop().y - 900 * k) / 2
  return vec2(ox + POLE_X * k, backdrop().y - (oy + POLE_Y * k))
}

// 1 in the 'stars' style (journey.ts): a task lights one star, alone, with
// no line, and no star shows before its task. When the last star lights,
// the lines draw one after another (the first from 1.2 seconds in, 0.35
// apart, 0.6 each: journey.ts, SEQ_*), and the rest of the finishing moment
// comes CYG_LATE seconds later than in the other styles. The lines are of
// that moment alone: they fade slowly away as the lights gather and the one
// light flies (3.5 to 8.3 seconds of it), and Cygnus is left as its stars.
function cygPlain(): number {
  return step(1.5, cyg.at(vec2(0, 0)).y)
}
const CYG_LATE = 0.8 // seconds: journey.ts, `seqLate`, for Cygnus's five lines

// What every pixel needs of Cygnus, worked out once a frame in small buffers,
// one texel per star, so the picture only reads it.
//
// x: seconds into the moment playing; y: 1 once Cygnus is finished; z: 1
// while a new star is linked (its line draws, then it lights); w: 1 while
// Cygnus has its finishing moment (the last line draws, the figure glows,
// its stars' lights gather, and one light leaves for the pole star).
function cygNow(): vec4 {
  const c = cyg.at(vec2(0, 0))
  const m = moment.at(vec2(0, 0))
  const done = step(1.5, c.z) * step(c.z, 2.5)
  const linking = (1 - done) * m.y * step(m.x, 6)
  const finishing = done * m.y * step(m.x, 9 + CYG_LATE * cygPlain())
  return vec4(m.x, done, linking, finishing)
}

// Seconds into the finishing moment as its later part counts them: the glow,
// the lights gathering and the light leaving.
function cygLater(): number {
  return moment.at(vec2(0, 0)).x - CYG_LATE * cygPlain()
}

// Per star: x, y (points), radius, opacity.
const cygS: Buffer = buffer({ size: [6, 1], float: 32, filter: 'nearest' }, p => {
  const i = floor(p.cell.x)
  const c = cyg.at(vec2(0, 0))
  const w = cygNow()
  const s = vec4(CYG.at(i))
  const plain = cygPlain()
  const isLit = step(i + 0.5, c.x)
  // The newest star lights once its line has drawn, 2 seconds in; alone,
  // with no line (the 'stars' style, the last star too), at once.
  const isNew = (w.z + w.w * plain) * step(abs(i - (c.x - 1)), 0.1)
  const from = mix(2, 0.3, plain)
  const shown = isLit * (1 - isNew) + isNew * smoothstep(from, from + 1, w.x)
  // In the 'stars' style a star not lit does not show; the one the task in
  // hand will light breathes in its place while Claude works.
  const next = plain * step(abs(i - c.x), 0.1) * (1 - w.y) * step(0.5, c.z) * step(c.z, 2.5) * breath() * 0.85
  const at = cygAt(i, c.w)
  // In the 'simple' style a star grows about a quarter as much with its
  // brightness, as journey.ts draws the others there.
  const rad = mix(s.z, 0.85 + (s.z - 0.95) * 0.28, fixedStyle())
  return vec4(at.x, at.y, rad * mix(0.8, 1, shown), s.w * max(mix(0.5 * (1 - plain), 1, shown), next))
})

// Per star: its halo, its line's strength (0 for the first star), and the
// line's far end as it draws in.
const cygH: Buffer = buffer({ size: [6, 1], float: 32, filter: 'nearest' }, p => {
  const i = floor(p.cell.x)
  const c = cyg.at(vec2(0, 0))
  const w = cygNow()
  const s = vec4(CYG.at(i))
  const plain = cygPlain()
  const isLit = step(i + 0.5, c.x)
  const isLast = step(abs(i - (c.x - 1)), 0.1)
  const isNew = (w.z + w.w * plain) * isLast
  const from = mix(2, 0.3, plain)
  const shown = isLit * (1 - isNew) + isNew * smoothstep(from, from + 1, w.x)
  const later = cygLater()
  const glow = w.w * smoothstep(2.4, 3.8, later) * (1 - smoothstep(3.8, 6, later))
  const peak = from + 1
  const pulse = isNew * exp(-(w.x - peak) * (w.x - peak) / 0.25)
  const halo = 0.12 * shown * step(1.5, s.z) + 0.5 * pulse + 0.35 * glow
  // How much of its line is drawn. As a star is linked its line draws in,
  // and so does the last star's in the finishing moment. In the 'stars'
  // style lines show in the finishing moment alone: they draw one after
  // another, then fade away.
  const linked =
    mix(1, smoothstep(0.3, 2.5, w.x), isLast * w.z) * mix(1, smoothstep(0.2, 2.4, w.x), isLast * w.w)
  const turn = 1.2 + (i - 1) * 0.35
  const whole = w.w * smoothstep(turn, turn + 0.6, w.x)
  const grow = mix(linked, whole, plain)
  const fade = mix(1, 1 - smoothstep(3.5, 8.3, later), plain)
  // The star this task will link: its line waits as a slow pulse while
  // Claude works.
  const isNext = step(abs(i - c.x), 0.1) * (1 - w.y) * step(0.5, c.x) * step(c.z, 2.5)
  const wait = isNext * breath() * 0.85 * (1 - plain)
  const strength = ((0.4 + 0.45 * glow) * isLit * step(0.001, grow) * fade + wait) * step(0.5, i)
  const at = cygAt(i, c.w)
  const start = cygAt(CYG_FROM.at(i), c.w)
  const end = vec2(start + (at - start) * grow)
  return vec4(halo, strength, end.x, end.y)
})

// In the styles where Cygnus waits for its turn to show, it comes into the
// sky when the figure before it is finished: it (and Vega and Altair beside
// it) fades in as that moment ends, by the scene's clock. A clock running
// with no star of Cygnus lit yet is that moment.
function cygAppear(): number {
  const c = cyg.at(vec2(0, 0))
  const m = moment.at(vec2(0, 0))
  return mix(1, smoothstep(8.8, 10, m.x), m.y * step(c.x, 0.5))
}

// The light on its way to the pole star: x, y, how much it shows; and how
// much of Cygnus shows at all.
const cygO: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, p => {
  const c = cyg.at(vec2(0, 0))
  const w = cygNow()
  let cx = 0
  let cy = 0
  for (const i of range(6)) {
    const at = cygAt(i, c.w)
    cx += at.x / 6
    cy += at.y / 6
  }
  const later = cygLater()
  const t = clamp((later - 5.3) / 3.2, 0, 1)
  const orb = vec2(mix(vec2(cx, cy), poleNow(), smoothstep(0, 1, t)))
  const on = w.w * step(5.3, later) * smoothstep(0, 0.15, t) * (1 - smoothstep(0.85, 1, t))
  return vec4(orb.x, orb.y, on, step(0.5, c.z) * (cygAim.at(vec2(0, 0)).z - 1) * cygAppear())
})

// The figure's middle, where its stars' lights gather: x, y, how far they
// have come (0 to 1), and how much they show. Its second texel's x is the
// merge's glow, rising and fading between 4.7s and 5.9s of finishing.
const cygC: Buffer = buffer({ size: [2, 1], float: 32, filter: 'nearest' }, p => {
  const c = cyg.at(vec2(0, 0))
  const w = cygNow()
  let cx = 0
  let cy = 0
  for (const i of range(6)) {
    const at = cygAt(i, c.w)
    cx += at.x / 6
    cy += at.y / 6
  }
  const later = cygLater()
  const come = smoothstep(3.5, 4.9, later)
  const on = w.w * smoothstep(3.5, 3.8, later) * (1 - smoothstep(4.7, 5.0, later))
  const merge = w.w * smoothstep(4.7, 5.2, later) * (1 - smoothstep(5.2, 5.9, later))
  return p.cell.x < 1 ? vec4(cx, cy, come, on) : vec4(merge, 0, 0, 0)
})

// The light of Cygnus's stars and lines at q. It is the costliest thing in
// the sky, so it is worked out in a small buffer over Cygnus's own patch
// (cygTex, below), not at every pixel of the picture.
function cygFigure(q: vec2): vec3 {
  const o = cygO.at(vec2(0, 0))
  let out = vec3(0, 0, 0)
  const sadr = cygS.at(vec2(1, 0))
  // Only near Cygnus: its stars lie within about 130 points of Sadr.
  if (o.w > 0 && length(q - vec2(sadr.x, sadr.y)) < 130) {
    const g = cygC.at(vec2(0, 0))
    for (const i of range(6)) {
      const s = cygS.at(vec2(i, 0))
      const h = cygH.at(vec2(i, 0))
      const col = vec3(CYG_COLOR.at(i))
      const d = length(q - vec2(s.x, s.y))
      const core = smoothstep(s.z + 0.6, s.z - 0.4, d) * s.w
      const soft = smoothstep(mix(9, 5, fixedStyle()), 0, d)
      out = vec3(out + col * (core + soft * soft * h.x))
      const from = cygS.at(vec2(CYG_FROM.at(i), 0))
      const dist = toSegment(q, vec2(from.x, from.y), vec2(h.z, h.w))
      out = vec3(out + SILVER * smoothstep(0.7, 0.15, dist) * h.y)
      // This star's small light on its way to the middle.
      const spark = vec2(mix(vec2(s.x, s.y), vec2(g.x, g.y), g.z))
      const sd = length(q - spark)
      const sh = smoothstep(5, 0, sd)
      out = vec3(out + col * g.w * (smoothstep(1.4, 0.2, sd) * 0.85 + sh * sh * 0.5))
    }
    // Where the lights merge, a moment's glow before the one light rises.
    const md = length(q - vec2(g.x, g.y))
    const merge = cygC.at(vec2(1, 0)).x
    const mh = smoothstep(14, 0, md)
    out = vec3(out + vec3(1, 1, 1) * merge * (mh * mh * 0.8 + smoothstep(2, 0, md)))
  }
  return vec3(out * o.w)
}

// The one light on its way from Cygnus to the pole star. It leaves Cygnus's
// patch and crosses the window, so the picture draws it.
function cygOrb(q: vec2): vec3 {
  const o = cygO.at(vec2(0, 0))
  const od = length(q - vec2(o.x, o.y))
  const halo = smoothstep(10, 0, od)
  return vec3(vec3(1, 1, 1) * (o.z * o.w * (smoothstep(2, 0, od) + 0.4 * halo * halo)))
}

// ---- clear the insides of the figures -------------------------------------
//
// Background stars are scattered at random. One that lands inside a figure,
// such as in the Little Dipper's bowl, reads as part of it, so inside each
// closed shape the background stars are wiped. Each shape is shrunk a little
// toward its middle (the bowls to 92-94%, Orion's to 80%) so its own stars and lines
// are never touched. Positions are in
// the right box (journey.ts); the Little Dipper's are from the pole star.

const INSIDE = table([
  // The Little Dipper's bowl, from the pole star.
  [-38.8, 87.5],
  [-62.3, 96.9],
  [-64.2, 70.5],
  [-40.7, 61.1],
  // The Big Dipper's bowl.
  [276.9, 356.2],
  [281.5, 383.8],
  [321.1, 388.4],
  [316.5, 351.6],
  // Orion above the belt.
  [259.6, 427.6],
  [318.9, 433.2],
  [302.1, 481.2],
  [280.4, 490.9],
  // Orion below the belt.
  [281.8, 504.2],
  [303.4, 494.6],
  [329.8, 546.6],
  [272.1, 554.6],
])

// A right-box position in points, y up; `fromPole` adds the place of the
// pole star the Little Dipper hangs from.
function rightAt(i: number, fromPole: number): vec2 {
  const v = vec2(INSIDE.at(i))
  const k = min(backdrop().x / 420, backdrop().y / 900)
  const ox = backdrop().x - 420 * k
  const oy = (backdrop().y - 900 * k) / 2
  const x = v.x + fromPole * POLE_X
  const y = v.y + fromPole * POLE_Y
  return vec2(ox + x * k, backdrop().y - (oy + y * k))
}

// Each shape's four edges, worked out once a frame: a point on the edge and
// the edge's outward normal, one texel per edge (shape f's edges at 4f..4f+3).
const edgesNow: Buffer = buffer({ size: [16, 1], float: 32, filter: 'nearest' }, p => {
  const i = floor(p.cell.x)
  const f = floor(i / 4)
  const e = i - f * 4
  const fromPole = f < 0.5 ? 1 : 0
  const base = f * 4
  const p0 = rightAt(base + e, fromPole)
  const p1 = rightAt(base + (e < 2.5 ? e + 1 : 0), fromPole)
  const mid = vec2(
    (rightAt(base, fromPole) + rightAt(base + 1, fromPole) + rightAt(base + 2, fromPole) + rightAt(base + 3, fromPole)) / 4,
  )
  const edge = vec2(p1 - p0)
  let n = vec2(normalize(vec2(edge.y, -edge.x)))
  if (dot(mid - p0, n) > 0) {
    n = vec2(n * -1)
  }
  return vec4(p0.x, p0.y, n.x, n.y)
})

// 1 well inside a figure's closed shapes, 0 outside them. The shapes all lie
// in one patch of the right box (x 255 to 335, y 275 to 555 of its 420 x
// 900). The patch is worked out once a frame, with the box in its own place,
// about a point to a texel, and the picture reads it with one tap where the
// patch is now: tested against the edges at every pixel the patch could be
// moved to, it cost a tenth of the whole sky.
const figMask: Buffer = buffer({ size: [96, 288], float: 16, filter: 'linear' }, p => {
  const k = min(backdrop().x / 420, backdrop().y / 900)
  const q = vec2(
    backdrop().x - 420 * k + (245 + 100 * p.uv.x) * k,
    backdrop().y - ((backdrop().y - 900 * k) / 2 + (565 - 300 * p.uv.y) * k),
  )
  let m = 0
  for (const f of range(4)) {
    let far = -1e9
    for (const e of range(4)) {
      const t = edgesNow.at(vec2(f * 4 + e, 0))
      far = max(far, dot(q - vec2(t.x, t.y), vec2(t.z, t.w)))
    }
    m = max(m, smoothstep(0.5, -1, far))
  }
  return vec4(m, 0, 0, 1)
})

// The mask at q; `shift` is how far the right group is moved now.
function insideFigures(q: vec2, shift: number): number {
  const k = min(backdrop().x / 420, backdrop().y / 900)
  const x = (q.x - shift - (backdrop().x - 420 * k)) / k
  const y = (backdrop().y - q.y - (backdrop().y - 900 * k) / 2) / k
  let m = 0
  if (x > 245 && x < 345 && y > 265 && y < 565) {
    const t = figMask.sample(vec2((x - 245) / 100, (565 - y) / 300))
    m = t.r
  }
  return m
}

// ---- Chilseok -------------------------------------------------------------
//
// On the seventh night of the seventh lunar month, Vega (the Weaver) and
// Altair (the Herdsman), which with Cygnus's Deneb make the summer triangle,
// appear beside Cygnus on either side of the Milky Way, joined by an arc of
// small lights: the magpie bridge. Positions are in Cygnus's left box, so
// they travel with it.

const VEGA = vec2(260, 455) // west of Cygnus (to the right, as seen), mag 0.03, white
const ALTAIR = vec2(182, 590) // past Albireo's beak, mag 0.77, white
const BRIDGE = 9 // the magpies

// A point of the left box in points, y up, with the box's left edge at `left`.
function boxAt(at: vec2, left: number): vec2 {
  const k = leftScale()
  const top = (backdrop().y - 900 * k) / 2
  return vec2(left + at.x * k, backdrop().y - (top + at.y * k))
}

// The summer triangle's other two stars, whenever Cygnus is in the sky, at
// their real brightness beside Cygnus's Deneb (mag 1.25): Vega (0.03) about
// three times as bright, Altair (0.77) about one and a half. On Chilseok
// they shine a little more, and the bridge joins them.
function chilseokLight(q: vec2): vec3 {
  let out = vec3(0, 0, 0)
  const chil = smoothstep(0.05, 0.95, V.chilseok)
  // With Cygnus, as much as Cygnus shows (cygO's w: fading in when its turn
  // comes, in the styles that wait for it; hidden where there is no room).
  const on = max(cygO.at(vec2(0, 0)).w, chil * (cygAim.at(vec2(0, 0)).z - 1))
  if (on > 0) {
    const left = cyg.at(vec2(0, 0)).w
    const vega = boxAt(VEGA, left)
    const altair = boxAt(ALTAIR, left)
    if (length(q - vec2((vega + altair) / 2)) < 160) {
      // The two stars, sized as journey.ts sizes stars by magnitude, with
      // small halos; on Chilseok the halos grow a little.
      const dv = length(q - vega)
      const da = length(q - altair)
      // A star is a point: brighter means a little larger, not a disc.
      // Smaller in the 'simple' style, as the other bright stars are there.
      const sk = mix(1, 0.65, fixedStyle())
      const hv = smoothstep((5 + 6 * chil) * sk, 0, dv)
      const ha = smoothstep((4 + 5 * chil) * sk, 0, da)
      out = vec3(
        out +
          vec3(0.82, 0.86, 1) * (smoothstep((2.3 + 0.7 * chil) * sk, (1.4 + 0.6 * chil) * sk, dv) + hv * hv * (0.12 + 0.2 * chil)) +
          vec3(0.88, 0.91, 1) * (smoothstep((2 + 0.6 * chil) * sk, (1.2 + 0.5 * chil) * sk, da) * 0.95 + ha * ha * (0.08 + 0.16 * chil)),
      )
      // The bridge: an arc bowing west across the Milky Way, its small
      // lights twinkling slowly, each in its own time.
      const mid = vec2((vega + altair) / 2)
      const span = vec2(altair - vega)
      const bow = vec2(vec2(-span.y, span.x) * 0.28)
      for (const i of range(BRIDGE)) {
        const t = (i + 1) / (BRIDGE + 1)
        const a = vec2(vega + span * t + bow * (4 * t * (1 - t)))
        const d = length(q - a)
        const twinkle = 0.55 + 0.45 * sin(time * (0.6 + 0.07 * i) + i * 1.7)
        const h = smoothstep(7, 0, d)
        // Kept soft: a bridge glimpsed, not a row of lamps.
        out = vec3(out + vec3(0.86, 0.9, 1) * chil * twinkle * (smoothstep(1.1, 0.4, d) * 0.4 + h * h * 0.12))
      }
      // A faint glow along the whole bridge, near its middle.
      const near = smoothstep(60, 0, length(q - vec2(mid + bow)))
      out = vec3(out + vec3(0.7, 0.76, 0.9) * chil * near * near * 0.03)
    }
  }
  return vec3(out * on)
}

// ---- Cygnus's patch --------------------------------------------------------
//
// Cygnus, Vega, Altair and the bridge all lie in one patch of the left box:
// a square 240 across around (207, 499). Their light is worked out there, in
// a buffer of 384 texels a side (about one and a half a point), and the picture reads
// it with one tap. Worked out at every pixel of the window instead, it was
// more than half of the whole sky's cost.

// The patch in points, y up: its lower left corner and its side. A margin of
// 12 points keeps the halos whole in a short window, where the box is small.
function cygPatch(): vec3 {
  const k = leftScale()
  const top = (backdrop().y - 900 * k) / 2
  const half = 120 * k + 12
  const left = cyg.at(vec2(0, 0)).w
  return vec3(left + 207 * k - half, backdrop().y - (top + 499 * k) - half, 2 * half)
}

const cygTex: Buffer = buffer({ size: [384, 384], float: 16, filter: 'linear' }, p => {
  const r = cygPatch()
  const q = vec2(vec2(r.x, r.y) + p.uv * r.z)
  return vec4(cygFigure(q) + chilseokLight(q), 1)
})

// The patch's light at q: nothing outside it.
function cygLight(q: vec2): vec3 {
  const r = cygPatch()
  const at = vec2((q - vec2(r.x, r.y)) / r.z)
  let out = vec3(0, 0, 0)
  if (at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1) {
    const t = cygTex.sample(at)
    out = vec3(t.r, t.g, t.b)
  }
  return out
}

// ---- the left group follows the sidebar ----------------------------------------
//
// This month's constellation and Leo are drawn by the SVG, in a box pinned to
// the window's left edge, placed for a closed sidebar. When the sidebar opens
// the chat moves right and Cygnus slides after it; this moves the stars and
// lines of that part of the picture by the same amount: they are wiped where
// the SVG drew them and added, over the sky that is there, where they belong.

// How far the left group is moved right now, in points.
function westShift(): number {
  const a = cygAim.at(vec2(0, 0))
  return (cyg.at(vec2(0, 0)).w - a.x) + (a.x - a.y)
}

// What every pixel needs of the frame, in one texel, so the picture reads it
// once: the chat band's left and right in points, and how far the left and
// the right group are moved now. Its second texel keeps the right group's
// slide between frames: x: the shift as it slides; y: where it is headed;
// z: 1 once set (a cleared buffer starts over in place).
const nowBox: Buffer = buffer({ size: [2, 1], float: 32, filter: 'nearest' }, p => {
  const prev = nowBox.at(vec2(1, 0))
  const lost = first || prev.z < 0.5
  const aim = eastAim()
  const to = lost || abs(aim - prev.y) > 12 || (abs(aim) < 0.5 && abs(prev.y) > 0.5) ? aim : prev.y
  const slid = lost ? to : mix(prev.x, to, 1 - exp(-dt * 6))
  const b = band()
  return p.cell.x < 1 ? vec4(b.x, b.y, westShift(), slid) : vec4(slid, to, 1, 0)
})

// 1 inside the left group's place in the SVG (its box is 420 x 900, "meet",
// pinned left), soft at the edges; `shift` moves the place right.
function westPlace(q: vec2, shift: number): number {
  const k = min(backdrop().x / 420, backdrop().y / 900)
  const top = (backdrop().y - 900 * k) / 2
  const x = q.x - shift
  const y = backdrop().y - q.y - top
  return (
    smoothstep(70 * k, 82 * k, x) *
    (1 - smoothstep(388 * k, 400 * k, x)) *
    smoothstep(55 * k, 67 * k, y) *
    (1 - smoothstep(353 * k, 365 * k, y))
  )
}

// 1 inside the right group's place in the SVG (its box is 420 x 900, "meet",
// pinned right; the figures, the pole star and the gold stars take x 60 to
// 410, y 95 to 580 of it), soft at the edges; `shift` moves the place.
function eastPlace(q: vec2, shift: number): number {
  const k = min(backdrop().x / 420, backdrop().y / 900)
  const top = (backdrop().y - 900 * k) / 2
  const x = q.x - shift - (backdrop().x - 420 * k)
  const y = backdrop().y - q.y - top
  return (
    smoothstep(45 * k, 57 * k, x) *
    (1 - smoothstep(412 * k, 420 * k, x)) *
    smoothstep(80 * k, 92 * k, y) *
    (1 - smoothstep(590 * k, 602 * k, y))
  )
}

// The waiting line's light at q (see `work`): the line, and the star at its
// end. `west` and `east` are how far the two groups are moved now.
function waitLight(q: vec2, west: number, east: number): vec3 {
  const b = breath()
  const s = waitSeg.at(vec2(0, 0))
  let out = vec3(0, 0, 0)
  if (b > 0.002 && s.x > 0.5) {
    const k = min(backdrop().x / 420, backdrop().y / 900)
    const oy = (backdrop().y - 900 * k) / 2
    // The right box hangs from the window's right edge, or from a side
    // panel's left; the left box from the window's left, and its figures
    // move with the sidebar.
    const ox = mix(backdrop().x - 420 * k + east, west - 1000 * k, step(1000, s.x))
    const a = vec2(ox + s.x * k, backdrop().y - (oy + s.y * k))
    const c = vec2(ox + s.z * k, backdrop().y - (oy + s.w * k))
    const ab = vec2(c - a)
    const t = clamp(dot(q - a, ab) / max(dot(ab, ab), 0.001), 0, 1)
    const line = smoothstep(1.1, 0.3, length(q - (a + ab * t)))
    // The star the task in hand will light: smaller in the 'simple' style.
    const sr = mix(2.4, 1.4, fixedStyle()) * k
    const star = smoothstep(sr + 0.6, sr - 0.4, length(q - c))
    out = vec3(vec3(0.875, 0.9, 0.94) * (b * max(line, star)))
  }
  return out
}

export default shader({
  fps: 30,
  passes: [
    chatBox,
    moment,
    work,
    waitSeg,
    aim,
    shots,
    cons,
    cygAim,
    cyg,
    nowBox,
    cygS,
    cygH,
    cygO,
    cygC,
    edgesNow,
    figMask,
    cygTex,
    picture(p => {
      // The clock's squares in the upper left corner (see `moment`) are not
      // for the eye: the sky beside them is shown there.
      let seen = vec2(p.uv)
      if (p.uv.x < MARK * 2 + 0.002 && p.uv.y > 1 - MARK - 0.002) {
        seen = vec2(p.uv + vec2(MARK * 2 + 0.004, 0))
      }
      const sharp = scene.sample(seen)
      const f = nowBox.at(vec2(0, 0))
      const lane = vec2(f.x, f.y)
      const frost = column(p.point.x, lane)
      const clear = words(p.point.x, lane)

      // The left group, moved with the sidebar, and the right group, moved
      // clear of a side panel: wiped where the SVG drew them, shown where
      // they belong now. With nothing open beside the chat nothing moves.
      // `shift` is how far what shows at this pixel was moved.
      const west = f.z
      // (At most four tenths of the window, as `eastAim` has it: said here
      // again so that the cost of moving it is counted for that much only.)
      const east = max(f.w, -0.4 * size.x)
      let shift = 0
      let there = 0
      let was = 0
      if (abs(west) >= 1) {
        there = westPlace(p.point, west)
        was = westPlace(p.point, 0)
        shift = west
      }
      if (abs(east) >= 1) {
        const here = eastPlace(p.point, east)
        was = max(was, eastPlace(p.point, 0))
        if (here > there) {
          there = here
          shift = east
        }
      }
      // Where stars are wiped (behind the chat's words, inside the figures,
      // where the left group was), keep only the smooth sky, so no point
      // there can be read as a period. A star or a line is brighter than the
      // sky on both sides of it along some direction; the edge of a mountain
      // is not: along the ridge both sides are as bright as the point. So
      // across each of six directions the brighter of the two taps either
      // side is taken, and the darkest of those six stands in: it drops
      // stars and lines and leaves ridges (and the Milky Way's shading)
      // where they are. Taking the darkest tap of all wore the ridges away
      // behind the chat, and they no longer met the ridges beside it. The
      // taps are taken only where something is wiped, and never below the
      // far ridge's lowest point (700 of the scene's 900, "slice"), where
      // the picture is all mountain and has no star or line to drop.
      const inside = insideFigures(p.point, east)
      const wipe = max(max(clear, inside), was)
      let kept = vec3(sharp.r, sharp.g, sharp.b)
      if (wipe > 0.001 && p.uv.y > 0.5 - (255 * max(size.x / 1600, size.y / 900)) / size.y) {
        let calm = vec3(kept)
        for (const k of range(3)) {
          const d = vec2(vec2(RING.at(k)) / size * CLEAR)
          const n = vec2(vec2(-d.y, d.x) * 2)
          const a1 = scene.sample(p.uv + d)
          const a2 = scene.sample(p.uv - d)
          const b1 = scene.sample(p.uv + n)
          const b2 = scene.sample(p.uv - n)
          const near = vec3(max(vec3(a1.r, a1.g, a1.b), vec3(a2.r, a2.g, a2.b)))
          const far = vec3(max(vec3(b1.r, b1.g, b1.b), vec3(b2.r, b2.g, b2.b)))
          calm = vec3(min(calm, min(near, far)))
        }
        kept = vec3(mix(kept, calm, wipe))
      }
      let soft = vec3(kept)
      if (there > 0.001) {
        // Only the stars and lines move, not the sky they were drawn on:
        // what stands out over the sky on both sides of it, along one
        // diagonal or the other (taps 9 points off, past any star's glow),
        // is added to the sky that is here. The Milky Way and the sky's own
        // shading stay where they are, and so does a ridge of the mountains:
        // its edge is as bright as one side of it along both diagonals.
        const src = vec2(p.uv - vec2(shift / size.x, 0))
        const o = vec2(vec2(9, 9) / size)
        const from = scene.sample(src)
        const f1 = scene.sample(src + o)
        const f2 = scene.sample(src - o)
        const f3 = scene.sample(src + vec2(o.x, -o.y))
        const f4 = scene.sample(src + vec2(-o.x, o.y))
        const under = vec3(
          min(max(vec3(f1.r, f1.g, f1.b), vec3(f2.r, f2.g, f2.b)), max(vec3(f3.r, f3.g, f3.b), vec3(f4.r, f4.g, f4.b))),
        )
        const lit = vec3(max(vec3(from.r, from.g, from.b) - under, vec3(0, 0, 0)))
        soft = vec3(kept + lit * there * (1 - clear) * (1 - inside))
      }
      // The haze stays in the sky: over the mountains it fades out, so the
      // ridges look the same inside and outside the column.
      const skyOnly = smoothstep(0.3, 0.45, p.uv.y)
      const base = vec3(mix(soft, HAZE, FROST * frost * skyOnly))
      // Mouse effects (near stars that follow the pointer, shooting stars and
      // constellation lines where the person clicks) are off for now: set
      // MOUSE to 1 to bring them back.
      let glow = 0
      let silver = vec3(0, 0, 0)
      if (MOUSE > 0.5) {
        const a = aim.at(vec2(0, 0))
        const off = vec2(a.x - 0.5, a.y - 0.5)

        // Two layers of near stars that drift a little with the mouse.
        glow = starLayer(p.point + off * vec2(-16, -10), 74, 0.35, p.uv.y)
        glow += starLayer(p.point + off * vec2(-30, -18) + vec2(31, 17), 120, 0.3, p.uv.y) * 1.2

        // Shooting stars from clicks.
        for (const j of range(4)) {
          const s = shots.at(vec2(j, 0))
          const age = time - s.z
          const alive = s.w * step(0, age) * step(age, 1.1)
          const head = vec2(s.x, s.y) + DIR * SPEED * age
          const rel = p.point - head
          const behind = dot(rel, DIR * -1)
          const side = dot(rel, vec2(-DIR.y, DIR.x))
          const fade = smoothstep(0, 0.06, age) * (1 - smoothstep(0.7, 1.1, age))
          const line =
            smoothstep(1.5, 0.3, side < 0 ? -side : side) * step(-1, behind) * (1 - clamp(behind / TAIL, 0, 1))
          const tip = smoothstep(3, 0, length(rel))
          glow += alive * fade * (line * 0.85 + tip)
        }
        silver = vec3(SILVER * clamp(constellation(p.point), 0, 1))
      }

      // A fixed, very faint grain so the dark gradients show no bands.
      const n = (grain(p.pixel) + grain(vec2(p.pixel + vec2(19.19, 7.31))) - 1) / 255
      const rgb = base + (vec3(0.92, 0.94, 1) * clamp(glow, 0, 1) + silver + cygLight(p.point) + cygOrb(p.point) + waitLight(p.point, west, east)) * (1 - clear) + n
      return vec4(rgb, 1)
    }),
  ],
})
