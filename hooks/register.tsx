import type { Register, ThemeSetArgs } from 'claude-code'

import {
  SKY_COUNT,
  TOTAL,
  completionOf,
  cygnus,
  eventAfter,
  journey,
  monthSegment,
  waitSegment,
  progress,
  showsMonthly,
  stageNamed,
  tasksFor,
  type JourneyEvent,
  type MonthSign,
  type Style,
} from './journey'
import { SHOWERS, today, tonightLine, type Today } from './days'
import { makeColors } from './make-colors.js'
import { SIGNS, signOf, stretchOf, type Sign } from './zodiac'

// Charcoal night: dark, calm grays with a faint blue cast so text reads easily.
const { theme, problems } = makeColors({
  label: 'Night sky',
  only: 'dark',
  roles: { accent: '#8fb3e0', danger: '#e07a72', success: '#86c18a', warning: '#d9b26a', pro: '#b49be0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#16181c',
        'surface-1': '#1c1f24',
        'surface-2': '#22252b',
        'surface-3': '#272a31',
        'text-primary': '#eceef2',
        'text-secondary': '#c6cad3',
        'text-muted': '#a2a7b2',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  // Glass fully clear: the app's panels (the one under the prompt too) let the
  // sky through. Blur or a tint brought vertical streaks at their edges.
  backdrop: { scene: 'night', glass: { blur: 0, opacity: 0 } },
}

// ---- scene ---------------------------------------------------------------

const W = 1600
const H = 900

// Deterministic pseudo-random so the sky is the same on every redraw.
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// Twinkle: each star takes one of many classes, each with its own length,
// offset and uneven rhythm, so stars never pulse together.
const TW_CLASSES = 24
const TW_SHAPES = 4

// How far into a cycle of `period` seconds the clock time `at` (seconds) is,
// as a negative animation-delay: a redrawn scene then picks every cycle up
// where it was, and no star or shooting star jumps when the scene changes.
function phase(at: number, period: number, offset = 0): string {
  return `-${((at + offset) % period).toFixed(2)}s`
}

function twinkleCss(at: number): string {
  const r = rng(91)
  const out: string[] = [
    '.s { animation-timing-function: ease-in-out; animation-iteration-count: infinite; }',
    '@keyframes tw0 { 0%, 100% { opacity: 1; } 18% { opacity: 0.55; } 30% { opacity: 0.95; } 71% { opacity: 0.7; } }',
    '@keyframes tw1 { 0%, 100% { opacity: 0.9; } 9% { opacity: 1; } 47% { opacity: 0.45; } 62% { opacity: 0.85; } }',
    '@keyframes tw2 { 0%, 100% { opacity: 1; } 35% { opacity: 0.8; } 52% { opacity: 1; } 83% { opacity: 0.5; } }',
    '@keyframes tw3 { 0%, 100% { opacity: 0.75; } 24% { opacity: 1; } 41% { opacity: 0.6; } 66% { opacity: 0.95; } 88% { opacity: 0.55; } }',
  ]
  for (let i = 0; i < TW_CLASSES; i++) {
    const dur = +(4 + r() * 9).toFixed(2)
    const offset = r() * 13
    out.push(
      `.t${i} { animation-name: tw${i % TW_SHAPES}; animation-duration: ${dur}s; animation-delay: ${phase(at, dur, offset)}; }`,
    )
  }
  return out.join('\n')
}

// sky.ts keeps a copy of the brighter stars below (STARS) for the
// constellation lines: change the seed, count or layout here and regenerate it.
// `small`, for the 'Simple' style: the larger ones are drawn smaller, in the
// same places.
function stars(small = false): string {
  const r = rng(7)
  const out: string[] = []
  const count = 230
  for (let i = 0; i < count; i++) {
    const x = r() * W
    const y = r() * H * 0.78
    const big = r()
    // Most stars tiny and dim, a few larger and brighter.
    const radius = big > 0.97 ? (small ? 1.1 : 1.7) : big > 0.88 ? (small ? 0.9 : 1.15) : big > 0.6 ? 0.8 : 0.55
    // Stars behind the chat column are dimmer, so text reads easily there.
    const fromMid = Math.abs(x / W - 0.5)
    const calm = 0.7 + 0.3 * Math.min(1, Math.max(0, (fromMid - 0.14) / 0.12))
    const base = ((big > 0.97 ? 1 : big > 0.88 ? 0.9 : big > 0.6 ? 0.72 : 0.55) * calm).toFixed(2)
    const cls = Math.floor(r() * TW_CLASSES)
    const tint = r()
    const fill = tint > 0.9 ? '#cfdcff' : tint > 0.82 ? '#ffe9c9' : '#f2f4f8'
    out.push(
      `<circle class="s t${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="${fill}" fill-opacity="${base}"/>`,
    )
  }
  // A denser dust of faint stars along the Milky Way band.
  for (let i = 0; i < 280; i++) {
    const t = r()
    const x = t * W
    const y = 640 - t * 520 + (r() - 0.5) * 140
    if (y < 0 || y > H * 0.8) continue
    out.push(
      `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.35 + r() * 0.35).toFixed(2)}" fill="#e8ecf5" opacity="${(0.25 + r() * 0.35).toFixed(2)}"/>`,
    )
  }
  return out.join('')
}

// ---- shooting stars ----------------------------------------------------------
//
// More often than in the real sky (there, a few an hour), so they are seen,
// but shaped like real ones, in kinds of their own:
//
//   quick     most of them: short, fast, gone in about half a second
//   steady    a longer trail, under a second
//   bright    now and then: long, thick, bright, about a second
//   tinted    rarely: a faint green or amber cast, as some real ones have
//   grazer    very rarely: low over the mountains, long and slow, nearly level
//
// Each keeps its own place, direction and timing, and the set repeats only
// every few minutes, so the same one is not seen falling again soon.
//
//   at rest            about one every 3 seconds
//   while Claude works about one every 1.5 seconds
//   a shower's peak    one more about every 0.55 seconds, out of its radiant
//   around the peak    one more about every 1.5 seconds

type Kind = {
  name: string
  /** Seconds in view and how far the head flies meanwhile. */
  show: number
  travel: number
  len: number
  width: number
  opacity: number
  /** The tail's gradient. */
  tail: string
}

const METEOR_KINDS: Kind[] = [
  { name: 'q1', show: 0.35, travel: 140, len: 60, width: 1.4, opacity: 0.85, tail: 'tail' },
  { name: 'q2', show: 0.5, travel: 180, len: 75, width: 1.5, opacity: 0.9, tail: 'tail' },
  { name: 'q3', show: 0.65, travel: 220, len: 90, width: 1.5, opacity: 0.95, tail: 'tail' },
  { name: 's1', show: 0.8, travel: 270, len: 115, width: 1.7, opacity: 1, tail: 'tail' },
  { name: 'b1', show: 1.05, travel: 360, len: 160, width: 2.3, opacity: 1, tail: 'tail' },
  { name: 'b2', show: 1.25, travel: 420, len: 190, width: 2.5, opacity: 1, tail: 'tail' },
  { name: 'tg', show: 0.75, travel: 260, len: 110, width: 1.8, opacity: 1, tail: 'tailg' },
  { name: 'ta', show: 0.75, travel: 260, len: 110, width: 1.8, opacity: 1, tail: 'taila' },
  { name: 'gz', show: 2.2, travel: 380, len: 230, width: 1.6, opacity: 0.85, tail: 'tail' },
]
// How the kinds are dealt out: most quick, some steady, a few bright,
// tinted and grazers rare.
const DEAL = 'q1 q2 q3 q1 q2 q3 q1 q2 q3 q2 s1 s1 s1 b1 b2 b1 q1 q2 tg ta gz q3 q1 s1'.split(' ')

type Meteor = { x: number; y: number; angle: number; kind: Kind; delay: number }

/**
 * Sporadic shooting stars, `count` of them over a `cycle` of seconds. They
 * start in the sky on either side of the chat, where the sky shows, and fly
 * outward or down, so they are not lost behind it. Grazers skim low and
 * nearly level.
 */
function sporadic(seed: number, count: number, cycle: number): Meteor[] {
  const r = rng(seed)
  const out: Meteor[] = []
  for (let i = 0; i < count; i++) {
    const kind = METEOR_KINDS.find(k => k.name === DEAL[i % DEAL.length])!
    const left = r() < 0.5
    const grazer = kind.name === 'gz'
    const x = grazer ? (left ? 80 + r() * 60 : W - 80 - r() * 60) : left ? 60 + r() * 380 : W - 60 - r() * 380
    const y = grazer ? 430 + r() * 70 : 40 + r() * 380
    // Left side: down and to the left or straight down; right side: mirrored.
    const angle = grazer ? (left ? 4 + r() * 6 : 170 + r() * 6) : left ? 80 + r() * 75 : 25 + r() * 75
    out.push({ x: Math.round(x), y: Math.round(y), angle: Math.round(angle), kind, delay: -Math.round(r() * cycle) })
  }
  return out
}

/**
 * A meteor shower's shooting stars. As in the real sky they appear anywhere,
 * but each flies straight away from the radiant, so traced back they all meet
 * there.
 */
function showerMeteors(radiant: { x: number; y: number }, peak: boolean, cycle: number): Meteor[] {
  const r = rng(Math.round(radiant.x * 7 + radiant.y))
  const out: Meteor[] = []
  const count = peak ? 55 : 20
  for (let i = 0; i < count; i++) {
    // Anywhere in the sky above the mountains, but not on the radiant itself.
    let x = 0
    let y = 0
    do {
      x = 60 + r() * (W - 120)
      y = 40 + r() * 460
    } while (Math.hypot(x - radiant.x, y - radiant.y) < 120)
    const a = (Math.atan2(y - radiant.y, x - radiant.x) * 180) / Math.PI + (r() - 0.5) * 7
    const kind = METEOR_KINDS.find(k => k.name === DEAL[i % DEAL.length] && k.name !== 'gz') ?? METEOR_KINDS[1]!
    out.push({ x: Math.round(x), y: Math.round(y), angle: Math.round(a), kind, delay: -Math.round(r() * cycle) })
  }
  return out
}

/** One keyframe set per kind and cycle; each star only picks one and a delay. */
function kindCss(cycle: number, tag: string): string {
  return METEOR_KINDS.map(k => {
    const seen = ((k.show / cycle) * 100).toFixed(3)
    const lit = ((k.show / cycle) * 12).toFixed(3)
    return `@keyframes ${tag}${k.name} { 0% { opacity: 0; transform: translateX(0); } ${lit}% { opacity: ${k.opacity}; } ${seen}% { opacity: 0; transform: translateX(${k.travel}px); } 100% { opacity: 0; transform: translateX(${k.travel}px); } }`
  }).join('\n')
}

function meteors(
  list: Meteor[],
  prefix: string,
  cycle: number,
  tag: string,
): { svg: string; css: (at: number) => string } {
  const svg = list
    .map(
      (m, i) =>
        `<g transform="translate(${m.x} ${m.y}) rotate(${m.angle})"><g class="m ${prefix}${i}"><line x1="0" y1="0" x2="${-m.kind.len}" y2="0" stroke="url(#${m.kind.tail})" stroke-width="${m.kind.width}" stroke-linecap="round"/><circle r="${m.kind.width}" fill="#fff"/></g></g>`,
    )
    .join('')
  const css = (at: number) =>
    list
      .map((m, i) => `.${prefix}${i} { animation: ${tag}${m.kind.name} ${cycle}s linear ${phase(at, cycle, -m.delay)} infinite; }`)
      .join('\n')
  return { svg, css }
}

// Always there: fifty-five over a cycle of two and a half minutes (about one
// every three seconds), so the same one comes back only after that long.
const CYCLE = 160
const CALM = meteors(sporadic(11, 55, CYCLE), 'mc', CYCLE, 'k')
// Added while Claude works: fifty-five more, about one every 1.5 seconds in all.
const BUSY = meteors(sporadic(23, 55, CYCLE), 'mb', CYCLE, 'k')
const SHOWER_CYCLE = 30
const KIND_CSS = kindCss(CYCLE, 'k') + '\n' + kindCss(SHOWER_CYCLE, 'ks')

const STARS = stars()
const STARS_SMALL = stars(true)

function scene(
  busy: boolean,
  tasks: number,
  event?: JourneyEvent,
  all = false,
  day: Today = { chilseok: false },
  sign?: MonthSign,
  at = 0,
  style: Style = 'all',
): string {
  const j = journey(tasks, event, all, sign, style)
  const shower = meteors(
    day.shower ? showerMeteors(day.shower.radiant, day.shower.peak, SHOWER_CYCLE) : [],
    'ms',
    SHOWER_CYCLE,
    'ks',
  )
  const falling = CALM.svg + (busy ? BUSY.svg : '') + shower.svg
  // The root takes the window's own size. The sky fills it ("slice"); the
  // journey sits in a box pinned to the right edge, scaled to the height.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
<style>
${twinkleCss(at)}
.m { opacity: 0; }
${KIND_CSS}
${CALM.css(at)}
${busy ? BUSY.css(at) : ''}
${shower.css(at)}
.mw { animation: drift 60s ease-in-out ${phase(at, 60)} infinite; }
@keyframes drift { 0%, 100% { opacity: 1; } 50% { opacity: 0.88; } }
${j.css}
</style>
<defs>
${j.defs}
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#121417"/>
<stop offset="0.6" stop-color="#181a1f"/>
<stop offset="1" stop-color="#1f2227"/>
</linearGradient>
<radialGradient id="band" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#c3cce0" stop-opacity="0.24"/>
<stop offset="0.45" stop-color="#a4afc6" stop-opacity="0.11"/>
<stop offset="1" stop-color="#9aa6bf" stop-opacity="0"/>
</radialGradient>
<radialGradient id="lane" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#0f1114" stop-opacity="0.35"/>
<stop offset="1" stop-color="#0f1114" stop-opacity="0"/>
</radialGradient>
<radialGradient id="core" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" stop-color="#e0d5c4" stop-opacity="0.16"/>
<stop offset="1" stop-color="#d9cfc0" stop-opacity="0"/>
</radialGradient>
<linearGradient id="tail" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
<stop offset="1" stop-color="#ffffff" stop-opacity="1"/>
</linearGradient>
<linearGradient id="tailg" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#b8f0cc" stop-opacity="0"/>
<stop offset="1" stop-color="#e2fbe9" stop-opacity="1"/>
</linearGradient>
<linearGradient id="taila" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#ffd09a" stop-opacity="0"/>
<stop offset="1" stop-color="#fff0dc" stop-opacity="1"/>
</linearGradient>
<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#2a2e35" stop-opacity="0"/>
<stop offset="1" stop-color="#2a2e35" stop-opacity="0.5"/>
</linearGradient>
</defs>
<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<!-- milky way -->
<g class="mw" transform="translate(800 380) rotate(-18)">
<ellipse cx="0" cy="0" rx="980" ry="150" fill="url(#band)"/>
<ellipse cx="-80" cy="10" rx="620" ry="70" fill="url(#band)"/>
<ellipse cx="120" cy="-6" rx="300" ry="55" fill="url(#core)"/>
<ellipse cx="-260" cy="18" rx="240" ry="34" fill="url(#lane)"/>
<ellipse cx="260" cy="-14" rx="200" ry="26" fill="url(#lane)"/>
</g>
${style === 'simple' ? STARS_SMALL : STARS}
${falling}
<!-- mountains -->
<rect x="0" y="560" width="${W}" height="200" fill="url(#haze)"/>
<path d="M0 700 L120 640 L210 670 L330 590 L430 650 L540 610 L650 660 L780 570 L900 640 L1010 600 L1130 655 L1250 585 L1370 640 L1480 610 L1600 650 L1600 900 L0 900 Z" fill="#1d2025"/>
<path d="M0 770 L90 735 L200 760 L310 705 L420 750 L520 725 L640 770 L760 715 L880 755 L990 728 L1100 772 L1220 720 L1340 760 L1460 732 L1600 765 L1600 900 L0 900 Z" fill="#121418"/>
<path d="M0 840 L140 815 L300 835 L470 808 L640 838 L820 812 L1000 840 L1180 815 L1360 838 L1600 818 L1600 900 L0 900 Z" fill="#0c0d10"/>
</svg>
<!-- the journey: constellations, the pole star, gold stars -->
<svg width="100%" height="100%" viewBox="0 0 420 900" preserveAspectRatio="xMaxYMid meet">
${j.right}
</svg>
<!-- the left group: this month's constellation, and Leo -->
<svg width="100%" height="100%" viewBox="0 0 420 900" preserveAspectRatio="xMinYMid meet">
${j.west}
</svg>
${j.top}
</svg>`
}

// ---- hooks -----------------------------------------------------------------

let busy = false

// How the journey shows (journey.ts, Style): the manifest's `style` setting,
// whose values are these names. `styleTry` is another the simulator shows
// for a look, saving nothing.
const STYLES: Record<string, Style> = { 'All stars': 'all', 'By turn': 'turn', 'Stars only': 'stars', Simple: 'simple' }
const STYLE_NAMES = Object.keys(STYLES)
const STYLE_NOTES: Record<Style, string> = {
  all: 'every star of every constellation is in the sky, dim, from the start; each task links one with a line',
  turn: "a constellation's stars appear when the one before it is finished; each task links one with a line",
  stars: "each task lights one star and no line; a constellation's lines draw only in the moment it is finished, then fade away",
  simple: "as 'Stars only', with the bright stars drawn smaller, every constellation kept in one place when the sidebar or a side panel opens, and the stars left to show behind the chat",
}
let style: Style = 'stars'
let styleTry: Style | undefined

function styleName(s: Style): string {
  return STYLE_NAMES.find(name => STYLES[name] === s) ?? ''
}

/** The style a person named: its name, with or without the spaces, its id, or a part of its name. */
function styleCalled(given: string): Style | undefined {
  const bare = given.replace(/\s+/g, '').toLowerCase()
  if (bare === '') {
    return undefined
  }
  const squeezed = (name: string) => name.replace(/\s+/g, '').toLowerCase()
  const ids: Style[] = ['all', 'turn', 'stars', 'simple']
  const exact = STYLE_NAMES.find(name => squeezed(name) === bare)
  if (exact !== undefined) {
    return STYLES[exact]
  }
  const part = STYLE_NAMES.find(name => squeezed(name).includes(bare))
  return ids.find(id => id === bare) ?? (part !== undefined ? STYLES[part] : undefined)
}

type Settings = {
  config: {
    list: () => Promise<readonly { key: string }[]>
    set: (args: { key: string; value: string }) => Promise<{ deny?: string }>
  }
}

/**
 * Stores the style as the setting, which loads the mod again with it.
 * Resolves to why it was not stored, when it was not.
 */
async function saveStyle($: Settings, next: Style): Promise<string | undefined> {
  try {
    const rows = await $.config.list()
    const row =
      rows.find(x => x.key === 'night-sky.style') ?? rows.find(x => x.key.startsWith('night-sky') && x.key.endsWith('.style'))
    if (row === undefined) {
      return 'The style setting was not found.'
    }
    const { deny } = await $.config.set({ key: row.key, value: styleName(next) })
    return deny === undefined ? undefined : `The style could not be saved: ${deny}`
  } catch {
    return 'The style could not be saved.'
  }
}

// Finished tasks, kept in $.store so the sky remembers across restarts. The
// store is one for every chat: all of them build the same sky. Each chat
// keeps its own copy of the count and catches up with the store (see
// `catchUp`), so tasks finished in other chats show here too, and a task
// finished here is added to the newest count, not to a stale one.
let tasks = 0

// This month's zodiac constellation, shown in the upper left. It is linked
// like the journey's own, and it goes first: while it is not whole a
// finished task links its next star, and the journey waits. It is counted
// apart from the journey: `signKey` names the stretch of the year the count
// belongs to (the next sign starts from none), and `signMoment` is set while
// the star linked last plays its moment.
let sign: Sign | undefined
let signKey = ''
let signLit = 0
let signMoment = false

type Saved = { tasks?: unknown; skies?: unknown; sign?: { key?: unknown; lit?: unknown } }

/** The stars the store holds for this month's constellation. */
function savedSign(saved: Saved | undefined): number {
  const s = saved?.sign
  if (sign === undefined || s === undefined || s.key !== signKey || typeof s.lit !== 'number' || !(s.lit >= 0)) {
    return 0
  }
  return Math.min(Math.floor(s.lit), sign.stars.length)
}

/** Whether the next finished task links a star of this month's constellation, not the journey's. */
function signInHand(): boolean {
  return sign !== undefined && showsMonthly(sign) && signLit < sign.stars.length
}

/** The steps this month's constellation takes at the head of a replayed journey. */
function lead(): number {
  return sign !== undefined && showsMonthly(sign) ? sign.stars.length : 0
}

/** What the store keeps: the journey's count and this month's stars. */
function toSave() {
  return { tasks, skies: SKY_COUNT, sign: { key: signKey, lit: signLit } }
}

/** The counts the store holds, if other chats have moved them past this chat's. */
async function catchUp($: { store: { get: (key: string) => Promise<unknown> } }): Promise<boolean> {
  const saved = (await $.store.get('journey')) as Saved | undefined
  const theirs = typeof saved?.tasks === 'number' && saved.tasks >= 0 ? Math.floor(saved.tasks) : 0
  const stars = savedSign(saved)
  if (theirs <= tasks && stars <= signLit) {
    return false
  }
  tasks = Math.max(tasks, theirs)
  signLit = Math.max(signLit, stars)
  return true
}
// How often a chat looks for stars other chats have linked.
const CATCH_UP_MS = 30000
// The moment of the last finished task, played once while this is set.
let moment: JourneyEvent | undefined
// A preview shows another point of the journey for one moment, saving nothing.
let preview: number | undefined
// The whole sky at once: every constellation of a dream, for a look.
let previewAll = false

// The first count after `from` whose task plays `kind`.
function nextOf(kind: JourneyEvent, from: number): number {
  for (let t = from + 1; t <= TOTAL; t++) {
    if (eventAfter(t) === kind) {
      return t
    }
  }
  // None ahead: replay the first one of the journey.
  for (let t = 1; t <= TOTAL; t++) {
    if (eventAfter(t) === kind) {
      return t
    }
  }
  return 1
}

const KINDS: Record<string, JourneyEvent> = {
  '': 'complete',
  complete: 'complete',
  constellation: 'complete',
  dream: 'dream',
  link: 'link',
  star: 'link',
}
const MOMENT_MS = 18000
const ALL_MS = 30000
// "/night-sky preview journey": the step it shows now and the moment playing
// there, and which run of it is on (any /night-sky command ends a run). The
// first steps link this month's constellation (`lead`), the rest the journey:
// step `lead() + t` shows the journey after `t` tasks. Each
// task stays for as long as its moment takes to play out: a link's line
// draws and its star lights by 4.4 seconds in; a finished constellation's
// light reaches the pole star, which swells, by 10.9; a dream's gold star
// has settled by 12.4. Where a figure's stars come when its turn does, they
// fade in after a dream's moment, a second more; where only stars light, a
// finished figure's lines draw first (and fade as the moment goes), up to
// three seconds more.
const REPLAY_MS: Record<JourneyEvent, number> = { link: 5000, complete: 11500, dream: 13000 }
function replayMs(kind: JourneyEvent, look: Style): number {
  const more = kind === 'link' ? 0 : look === 'stars' || look === 'simple' ? 3000 : look === 'turn' && kind === 'dream' ? 1000 : 0
  return REPLAY_MS[kind] + more
}
const REPLAY_EMPTY_MS = 3000
const REPLAY_END_MS = 8000
let replay: number | undefined
// "/night-sky sim": the pane whose buttons step the same count by hand.
const SIM = 'night-sky-sim'
let replayMoment: JourneyEvent | undefined
// Whether the count it shows plays its moments (a step back shows it at rest).
let replayPlays = false
let replayId = 0
// Each moment gets its own number, so an older moment's timer never ends a newer one.
let momentId = 0

// What is special about today's date; checked at the start and every half hour.
let day: Today = { chilseok: false }
let dayPreview: Today | undefined
// A preview shows another month's constellation, whole, in the upper left for a while.
let signPreview: Sign | undefined
const SIGN_MS = 30000
const MONTHS = 'January February March April May June July August September October November December'.split(' ')
const SIGN_EACH_MS = 5000
const DAY_PREVIEW_MS = 30000

const USE_SHADER = true
// "/night-sky preview work": the sky as while Claude works, for a minute.
let workPreview = false
let workPreviewId = 0
const WORK_PREVIEW_MS = 60000
// The scene as last drawn, and what it was drawn for.
let drawn = ''
let drawnKey = ''

function describe(n: number): string {
  const p = progress(n)
  const lines = [`Tasks finished: ${n}`]
  if (p.resting) {
    lines.push('Every constellation of the skies made so far is finished', `Stars waiting for the next sky: ${p.waiting}`)
  } else {
    lines.push(
      `Sky: ${p.sky} (dream ${p.dreams + 1})`,
      `Constellation: ${p.name} (${p.meaning}), ${p.stars}/${p.of} stars linked`,
      `Constellations in this sky: ${p.toward}/${p.count} finished`,
    )
  }
  lines.push(`Constellations finished: ${p.constellations}`, `Dreams reached (gold stars): ${p.dreams}`)
  lines.push(`Style: ${styleName(style)} (to change it: /night-sky style ${STYLE_NAMES.join(' | ')})`)
  if (sign !== undefined) {
    lines.push(
      showsMonthly(sign)
        ? `This month's constellation: ${sign.name}, ${signLit}/${sign.stars.length} stars linked${signInHand() ? ' (until it is whole, each finished task links a star here first)' : ''}`
        : `This month's constellation: ${sign.name} (one of the journey's own)`,
    )
  }
  const tonight = tonightLine(day)
  if (tonight !== undefined) {
    lines.push(tonight)
  }
  return lines.join('\n')
}

export const register: Register = (on, options) => {
  style = (typeof options.style === 'string' ? STYLES[options.style] : undefined) ?? 'stars'

  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const saved = (await $.store.get('journey')) as Saved | undefined
    tasks = typeof saved?.tasks === 'number' && saved.tasks >= 0 ? Math.floor(saved.tasks) : 0
    // A sky added since the count was saved starts from its first star: the
    // tasks that waited while it did not exist are not poured into it.
    const known = typeof saved?.skies === 'number' ? saved.skies : 1
    if (known < SKY_COUNT) {
      tasks = Math.min(tasks, tasksFor(known))
      await $.store.set('journey', { ...saved, tasks, skies: SKY_COUNT })
    }
    await $.command.register({
      name: 'night-sky',
      description: "Show the night sky's progress, pick a style, preview a scene, or open the simulator",
      argumentHint: '[sim | style [name] | preview work|journey|all|final|constellation [name]|dream|star|shower|chilseok|month [name]]',
    })
    // Nothing is said when no app draws the sky yet: said on the status line,
    // it stayed there after one did.
    $.ui.status(undefined)
    // Today's date decides the meteor showers, Chilseok and the month's
    // constellation. A new stretch of the year starts its constellation from
    // the stars the store holds for it: none, unless another chat was first.
    const checkDay = async () => {
      const now = await $.clock.now()
      const fresh = today(now)
      const stretch = stretchOf(now)
      if (JSON.stringify(fresh) !== JSON.stringify(day) || stretch !== signKey) {
        day = fresh
        if (stretch !== signKey) {
          sign = signOf(now)
          signKey = stretch
          signMoment = false
          signLit = savedSign((await $.store.get('journey')) as Saved | undefined)
        }
        $.ui.invalidate('ui.render')
      }
    }
    await checkDay()
    const line = tonightLine(day)
    if (line !== undefined) {
      $.ui.toast(line)
    }
    $.clock.every(30 * 60 * 1000, () => void checkDay())
    // Stars linked in other chats appear here too, without their moment
    // (that plays in the chat whose task it was). Not while a moment or a
    // preview of this chat's own is on screen.
    $.clock.every(CATCH_UP_MS, async () => {
      if (moment === undefined && preview === undefined && !previewAll && (await catchUp($))) {
        $.ui.invalidate('ui.render')
      }
    })
    // The theme goes up last, once the plugins beneath and the engine have
    // started: one theme stands at a time, the latest set, so a theme that a
    // plugin beneath sets as the chat starts does not take this one's place.
    const result = await next(e)
    await $.theme.set(LOOK)
    $.ui.invalidate('ui.render')
    return result
  })

  on('command.run', { command: 'night-sky' }, async ($, e) => {
    const [verb = '', what = '', who = ''] = e.args.trim().split(/\s+/)
    // Any /night-sky ends a journey that is replaying.
    replayId += 1
    if (replay !== undefined || styleTry !== undefined) {
      replay = undefined
      replayMoment = undefined
      replayPlays = false
      styleTry = undefined
      $.ui.invalidate('ui.render')
    }
    if (verb === 'style') {
      // Which of the three ways the journey shows; naming one stores it.
      const given = e.args.trim().split(/\s+/).slice(1).join(' ')
      const list = STYLE_NAMES.map(name => `- ${name}: ${STYLE_NOTES[STYLES[name]!]}`).join('\n')
      if (given === '') {
        return { text: `Style now: ${styleName(style)}\n${list}\nTo change it: /night-sky style stars only` }
      }
      const want = styleCalled(given)
      if (want === undefined) {
        return { text: `Styles to pick from:\n${list}` }
      }
      if (want === style) {
        return { text: `The style is already '${styleName(style)}'.` }
      }
      const refused = await saveStyle($, want)
      return {
        text: refused ?? `The style is now '${styleName(want)}': ${STYLE_NOTES[want]}. The stars linked so far are kept.`,
      }
    }
    if (verb === 'sim' || verb === 'simulator') {
      // A pane of buttons that step the sky through the journey by hand.
      replay = lead() + Math.min(tasks, TOTAL)
      $.ui.invalidate('ui.render')
      const opened = await $.ui.open({ id: SIM, title: 'Night sky simulator' })
      if (!opened.isPlaced) {
        replay = undefined
        $.ui.invalidate('ui.render')
        return { text: 'The simulator panel cannot be opened on this screen.' }
      }
      return { text: 'The night sky simulator is open. Its buttons link stars one at a time or step back. The saved progress does not change.' }
    }
    if (verb !== 'preview') {
      if (await catchUp($)) {
        $.ui.invalidate('ui.render')
      }
      return { text: describe(tasks) }
    }
    if (what === 'month' || what === 'sign' || what === 'zodiac') {
      const id = ++momentId
      const show = (next: Sign | undefined) => {
        signPreview = next
        $.ui.invalidate('ui.render')
      }
      if (who !== '') {
        // One month's constellation, by name ("aries").
        const one = SIGNS.find(x => x.name.toLowerCase() === who.toLowerCase())
        if (one === undefined) {
          return { text: `Names of the months' constellations: ${SIGNS.map(x => x.name).join(', ')}` }
        }
        show(one)
        $.clock.after(SIGN_MS, () => {
          if (momentId === id) {
            show(undefined)
          }
        })
        return { text: `${one.name} (from ${MONTHS[one.start[0] - 1]} ${one.start[1]}) is shown in the upper left (about ${SIGN_MS / 1000} seconds).` }
      }
      // All twelve in the order of the year, a few seconds each.
      SIGNS.forEach((one, i) => {
        $.clock.after(i * SIGN_EACH_MS, () => {
          if (momentId === id) {
            show(one)
          }
        })
      })
      $.clock.after(SIGNS.length * SIGN_EACH_MS, () => {
        if (momentId === id) {
          show(undefined)
        }
      })
      return {
        text: `The twelve months' constellations are shown in the upper left, ${SIGN_EACH_MS / 1000} seconds each: ${SIGNS.map(x => x.name).join(' → ')}`,
      }
    }
    if (what === 'shower' || what === 'meteors' || what === 'chilseok') {
      // Tonight as if it were that night: the Perseids at their peak, or Chilseok.
      const perseids = SHOWERS.find(x => x.month === 8)!
      dayPreview = what === 'chilseok' ? { chilseok: true } : { shower: { ...perseids, peak: true }, chilseok: false }
      const id = ++momentId
      $.ui.invalidate('ui.render')
      $.clock.after(DAY_PREVIEW_MS, () => {
        if (momentId === id) {
          dayPreview = undefined
          $.ui.invalidate('ui.render')
        }
      })
      const what2 = what === 'chilseok' ? 'Chilseok (the seventh night of the seventh lunar month)' : 'the peak of the Perseids'
      return { text: `The sky on the night of ${what2} is shown (about ${DAY_PREVIEW_MS / 1000} seconds).` }
    }
    if (what === 'work' || what === 'working') {
      // The sky as while Claude works: the waiting line breathes, and more
      // shooting stars fall. Nothing is counted or stored.
      const id = ++workPreviewId
      workPreview = true
      $.ui.invalidate('ui.render')
      $.clock.after(WORK_PREVIEW_MS, () => {
        if (workPreviewId === id) {
          workPreview = false
          $.ui.invalidate('ui.render')
        }
      })
      return {
        text: `The sky as while Claude works is shown (about ${WORK_PREVIEW_MS / 1000} seconds): what comes next pulses slowly and more shooting stars fall. The saved progress does not change.`,
      }
    }
    if (what === 'all') {
      const id = ++momentId
      previewAll = true
      moment = undefined
      signMoment = false
      $.ui.invalidate('ui.render')
      $.clock.after(ALL_MS, () => {
        if (momentId === id) {
          previewAll = false
          $.ui.invalidate('ui.render')
        }
      })
      return { text: `The sky with every constellation made so far linked is shown (about ${ALL_MS / 1000} seconds). The saved progress does not change.` }
    }
    if (what === 'journey' || what === 'replay') {
      // The whole journey from an empty sky to the sky with every task done:
      // each task plays its own moment, as it did when the task was finished,
      // and the next waits until that moment has played out. It runs on
      // through turns that start and end meanwhile; another /night-sky stops
      // it.
      const id = replayId
      const show = (count: number, kind: JourneyEvent | undefined) => () => {
        if (replayId === id) {
          replay = count
          replayMoment = kind
          replayPlays = true
          $.ui.invalidate('ui.render')
        }
      }
      replay = 0
      replayMoment = undefined
      replayPlays = false
      $.ui.invalidate('ui.render')
      let at = REPLAY_EMPTY_MS
      // This month's constellation first, then the journey. The month's
      // last star is a finished constellation's moment, like the journey's.
      const first = lead()
      for (let t = 1; t <= first + TOTAL; t++) {
        const kind = t > first ? eventAfter(t - first) : undefined
        $.clock.after(at, show(t, kind))
        at += replayMs(t === first ? 'complete' : (kind ?? 'link'), style)
      }
      $.clock.after(at + REPLAY_END_MS, () => {
        if (replayId === id) {
          replay = undefined
          replayMoment = undefined
          replayPlays = false
          $.ui.invalidate('ui.render')
        }
      })
      const seconds = Math.round((at + REPLAY_END_MS) / 1000)
      return {
        text: `From an empty sky, every task's moment plays in order to the end (this month's constellation first; ${lead() + TOTAL} steps, about ${Math.floor(seconds / 60)} min ${seconds % 60} s): ${replayMs('link', style) / 1000} seconds a star, ${replayMs('complete', style) / 1000} a finished constellation, ${replayMs('dream', style) / 1000} a dream reached. Type /night-sky to stop. The saved progress does not change.`,
      }
    }
    if (what === 'final' || what === 'end') {
      // The sky as it stands once every task is done: every constellation
      // linked, a gold star for each dream, the pole star at rest.
      const id = ++momentId
      previewAll = false
      preview = TOTAL
      moment = undefined
      signMoment = false
      $.ui.invalidate('ui.render')
      $.clock.after(ALL_MS, () => {
        if (momentId === id) {
          preview = undefined
          $.ui.invalidate('ui.render')
        }
      })
      return {
        text: `The sky after every task (${TOTAL}) is shown (about ${ALL_MS / 1000} seconds): every constellation linked, and a gold star beside the pole star for each dream reached. The saved progress does not change.`,
      }
    }
    let kind = KINDS[what]
    if (kind === undefined) {
      return { text: "Scenes: work (while Claude works), journey (from the start to the end), all (the sky just before the last dream), final (after every task), constellation (one finished), dream (a gold star), star (one star linked), shower, chilseok, month (the months' constellations)" }
    }
    // A constellation named after "constellation": its own finishing moment.
    let shown: number
    if (who !== '' && kind === 'complete') {
      const stage = stageNamed(who)
      if (stage === undefined) {
        return { text: 'Constellation names: orion, cygnus, cassiopeia, bigdipper, littledipper, bootes, virgo, leo' }
      }
      shown = completionOf(stage)
      kind = eventAfter(shown) ?? 'complete'
    } else {
      shown = nextOf(kind, tasks)
    }
    previewAll = false
    // Play the moment on a copy of the journey; the saved count is untouched.
    const id = ++momentId
    preview = shown
    moment = kind
    signMoment = false
    $.ui.invalidate('ui.render')
    $.clock.after(MOMENT_MS, () => {
      if (momentId === id) {
        preview = undefined
        moment = undefined
        $.ui.invalidate('ui.render')
      }
    })
    const names = { complete: 'a constellation being finished', dream: 'a dream being reached', link: 'one star being linked' }
    const which = kind === 'link' ? '' : ` (${progress(shown - 1).name})`
    return { text: `A preview of ${names[kind]}${which} (about ${MOMENT_MS / 1000} seconds). The saved progress does not change.` }
  })

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined && !busy) {
      busy = true
      moment = undefined
      signMoment = false
      preview = undefined
      previewAll = false
      $.ui.invalidate('ui.render')
      // The line that waits is the next one of the sky all chats share; the
      // turn does not wait for the look.
      void catchUp($).then(moved => {
        if (moved) {
          $.ui.invalidate('ui.render')
        }
      })
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) {
      return result
    }
    if (e.reason === 'answer') {
      // One finished task: one more star linked, after whatever other chats
      // have linked meanwhile.
      await catchUp($)
      preview = undefined
      // This month's constellation goes first: until it is whole the star
      // is its, and the journey waits.
      signMoment = signInHand()
      if (signMoment) {
        signLit += 1
        moment = undefined
      } else {
        tasks += 1
        moment = eventAfter(tasks)
      }
      const id = ++momentId
      await $.store.set('journey', toSave())
      $.clock.after(MOMENT_MS, () => {
        if (momentId === id) {
          moment = undefined
          signMoment = false
        }
      })
    }
    busy = false
    $.ui.invalidate('ui.render')
    return result
  })

  // The simulator: the sky at any count of tasks, stepped by hand. It shows
  // through the same count a replaying journey does, and saves nothing.
  on('ui.render', { component: 'Pane', requestId: SIM }, ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const first = lead()
    const total = first + TOTAL
    const n = replay ?? first + Math.min(tasks, TOTAL)
    const p = progress(Math.max(0, n - first))
    const look = styleTry ?? style
    // Another style for a look: the sky is drawn anew in it, saving nothing.
    const tryStyle = (next: Style) => () => {
      styleTry = next === style ? undefined : next
      $.ui.invalidate('ui.render')
    }
    const go = (count: number, withMoment: boolean) => () => {
      const to = Math.max(0, Math.min(total, count))
      replayId += 1
      replay = to
      replayMoment = withMoment && to > first ? eventAfter(to - first) : undefined
      replayPlays = withMoment
      // The same count asked for again plays its moment again.
      drawnKey = ''
      $.ui.invalidate('ui.render')
    }
    // The next task that finishes a constellation: this month's first.
    let finish = total
    if (n < first) {
      finish = first
    } else {
      for (let t = n + 1; t <= total; t++) {
        if (eventAfter(t - first) !== 'link') {
          finish = t
          break
        }
      }
    }
    const where =
      n < first
        ? "Linking this month's constellation first"
        : p.resting
          ? 'Every constellation is linked'
          : `${p.sky} · ${p.name} (${p.stars}/${p.of} stars)`
    return (
      <Box flexDirection="column">
        <Text>
          Task {n}/{total} · {p.constellations} constellations finished · {p.dreams} gold stars
        </Text>
        <Text dimColor>{where}</Text>
        {sign === undefined ? null : (
          <Text dimColor>
            This month · {sign.name} ({Math.min(n, sign.stars.length)}/{sign.stars.length} stars)
          </Text>
        )}
        <Text dimColor>{replay === undefined ? 'Showing the real progress' : 'Simulating (nothing is saved)'}</Text>
        <Text dimColor>
          Style · {styleName(look)}
          {look === style ? '' : ` (trying it; saved style: ${styleName(style)})`}
        </Text>
        <Box>
          <Button key="next" variant="primary" label="Link the next star" onPress={go(n + 1, true)} />
          <Button key="finish" label="Finish the constellation" onPress={go(finish, true)} />
        </Box>
        <Box>
          <Button key="again" label="Play this moment again" onPress={go(n, true)} />
          <Button key="back" label="One step back" onPress={go(n - 1, false)} />
        </Box>
        <Box>
          <Button key="first" label="Start (empty sky)" onPress={go(0, false)} />
          <Button key="last" label="End (all finished)" onPress={go(total, false)} />
        </Box>
        <Box>
          {STYLE_NAMES.map(name => (
            <Button key={`style-${name}`} variant={STYLES[name] === look ? 'primary' : undefined} label={name} onPress={tryStyle(STYLES[name]!)} />
          ))}
        </Box>
        {look === style ? null : (
          <Box>
            <Button
              key="keep"
              label={`Save '${styleName(look)}' as the style`}
              onPress={async () => {
                const refused = await saveStyle($, look)
                if (refused !== undefined) {
                  $.ui.toast(refused)
                }
              }}
            />
          </Box>
        )}
        <Box>
          <Button
            key="work"
            label={workPreview ? 'Stop the working look' : 'Show the working look'}
            onPress={() => {
              workPreviewId += 1
              workPreview = !workPreview
              $.ui.invalidate('ui.render')
            }}
          />
          <Button
            key="real"
            label="Back to the real sky"
            onPress={() => {
              replayId += 1
              replay = undefined
              replayMoment = undefined
              replayPlays = false
              styleTry = undefined
              workPreviewId += 1
              workPreview = false
              $.ui.invalidate('ui.render')
            }}
          />
        </Box>
      </Box>
    )
  })

  // Closing the simulator gives the real sky back.
  on('ui.close', { id: SIM }, ($, e, next) => {
    replayId += 1
    replay = undefined
    replayMoment = undefined
    replayPlays = false
    styleTry = undefined
    workPreviewId += 1
    workPreview = false
    $.ui.invalidate('ui.render')
    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'night') {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)
    // The scene is drawn anew only when what it shows changes: asked again
    // for the same sky, the same markup goes back, so its animations run on
    // and none starts over. When it does change, the clock sets every
    // cycle's phase, so the new one continues the last.
    const working = busy || workPreview
    // A journey replaying shows its own count and moment, and not the whole
    // sky, whatever else is going on.
    const first = lead()
    const shown = replay !== undefined ? Math.max(0, replay - first) : (preview ?? tasks)
    const now = replay === undefined ? moment : replayMoment
    const whole = replay === undefined && previewAll
    // This month's constellation: a preview's whole; a replaying journey's
    // linked along with it, a star a task; else as far as it has come.
    let month: MonthSign | undefined
    if (signPreview !== undefined) {
      month = { chart: signPreview, lit: signPreview.stars.length, fresh: false }
    } else if (sign !== undefined && replay !== undefined) {
      month = { chart: sign, lit: Math.min(replay, first), fresh: replayPlays && replay >= 1 && replay <= first }
    } else if (sign !== undefined) {
      month = { chart: sign, lit: signLit, fresh: signMoment && preview === undefined && !previewAll }
    }
    const look = styleTry ?? style
    const key = JSON.stringify([working, shown, now, whole, dayPreview ?? day, month?.chart.name, month?.lit, month?.fresh, look])
    if (key !== drawnKey) {
      drawn = scene(working, shown, now, whole, dayPreview ?? day, month, (await $.clock.now()) / 1000, look)
      drawnKey = key
    }
    const sky = (
      <Svg
        source={drawn}
        alt="A charcoal night sky with twinkling stars, a faint Milky Way, constellations, a pole star, mountain silhouettes and occasional shooting stars"
      />
    )
    if (!USE_SHADER) {
      return sky
    }
    // The shader clears the column behind the chat, draws Cygnus and moves
    // the left group with the sidebar, and makes the waiting line breathe.
    // The line that pulses while Claude works, drawn by the shader: this
    // month's constellation's while that goes first (Cygnus's next line then
    // keeps still), else the journey's.
    const monthNext = replay !== undefined ? replay < first : signInHand() && preview === undefined && !previewAll
    const cyg = whole ? cygnus(TOTAL, look) : cygnus(shown, look, monthNext)
    const wait =
      monthNext && month !== undefined ? monthSegment(month.chart, month.lit, look) : waitSegment(whole ? TOTAL : shown, look)
    return (
      <Shader module="./sky.ts" values={{ ...cyg, ...wait, chilseok: (dayPreview ?? day).chilseok ? 1 : 0, working: working ? 1 : 0 }}>
        {sky}
      </Shader>
    )
  })
}
