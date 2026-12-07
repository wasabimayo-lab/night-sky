import { expect, test } from 'claude-code/testing'

import { cygnus, journey, showsMonthly, waitSegment } from './journey'
import { SIGNS, stretchOf } from './zodiac'

const count = (text: string, part: string) => text.split(part).length - 1
const archer = SIGNS.find(sign => sign.name === 'Sagittarius')!

// Cygnus's moments play in the shader, by a clock the scene carries: it must
// be there for a task that links or finishes Cygnus, and for no other.
test("the scene carries a clock for Cygnus's moments only", () => {
  expect(journey(8, 'link').top).toContain('jck') // Cygnus's first star
  expect(journey(12, 'link').top).toContain('jck')
  expect(journey(13, 'complete').top).toContain('jck') // Cygnus finished
  expect(cygnus(13)).toEqual({ cygMode: 2, cygLit: 6 })
  expect(journey(7, 'complete').top).toBe('') // Orion finished
  expect(journey(14, 'link').top).toBe('') // Cassiopeia
  expect(journey(13).top).toBe('') // at rest
})

// Every star of the journey stands in its place from the first, waiting; a
// task only draws a line and lights one. So the count of stars drawn in the
// right and left boxes never changes: 39 in the right box (Orion 7,
// Cassiopeia 5, the Big Dipper 7, the Little Dipper 6 beside the pole star,
// Bootes 7, Virgo 7; a lit bright star's halo is not counted) and Leo's 9 in
// the left. Cygnus's six are the shader's, there from the first too.
test("the journey's stars are in the sky before any task", () => {
  const stars = (svg: string) => count(svg, '<circle cx=') - count(svg, 'fill="url(#glow')
  const empty = journey(0)
  expect(stars(empty.right)).toBe(7 + 5 + 7 + 6 + 7 + 7)
  expect(stars(empty.west)).toBe(9)
  expect(count(empty.right, '<line')).toBe(0)
  for (const tasks of [1, 7, 18, 30, 40, 55]) {
    const sky = journey(tasks)
    expect(stars(sky.right)).toBe(7 + 5 + 7 + 6 + 7 + 7)
    expect(stars(sky.west)).toBe(9)
  }
  expect(cygnus(0)).toEqual({ cygMode: 1, cygLit: 0 })
  expect(cygnus(9)).toEqual({ cygMode: 1, cygLit: 2 })
})

// The 'turn' style: a figure's stars are not in the sky before its turn. They
// come, a star after a star, as the figure before it finishes. Cygnus is the
// shader's: hidden until then, and the scene carries the clock it fades in by.
test("in the 'turn' style a figure's stars come when its turn does", () => {
  const stars = (svg: string) => count(svg, '<circle cx=') - count(svg, 'fill="url(#glow')
  const turn = (tasks: number, event?: 'link' | 'complete' | 'dream') => journey(tasks, event, false, undefined, 'turn')
  expect(stars(turn(0).right)).toBe(7) // Orion's alone
  expect(stars(turn(0).west)).toBe(0)
  expect(stars(turn(20).right)).toBe(7 + 5 + 7) // Orion, Cassiopeia, the Big Dipper in hand
  // Cassiopeia finished: the Big Dipper's seven fade in.
  expect(count(turn(18, 'complete').right, 'class="jw')).toBe(7)
  expect(turn(18, 'complete').top).toBe('')
  // Orion finished: Cygnus comes in.
  expect(turn(7, 'complete').top).toContain('jck')
  expect(cygnus(0, 'turn')).toEqual({ cygMode: 0, cygLit: 0 })
  expect(cygnus(7, 'turn')).toEqual({ cygMode: 1, cygLit: 0 })
})

// The 'stars' style: a task lights one star, alone, with no line. Its last
// star's task draws every line, one after another, before the finishing
// moment every figure has, and they fade away with it: at rest a figure,
// whole or not, is its lit stars alone.
test("in the 'stars' style lines show only in a figure's finishing moment", () => {
  const stars = (svg: string) => count(svg, '<circle cx=') - count(svg, 'fill="url(#glow')
  const plain = (tasks: number, event?: 'link' | 'complete' | 'dream') => journey(tasks, event, false, undefined, 'stars')
  expect(stars(plain(0).right)).toBe(0)
  const third = plain(3, 'link')
  expect(stars(plain(3).right)).toBe(3) // at rest; the newest carries a class as it lights
  expect(count(third.right, '<line')).toBe(0)
  expect(third.right).toContain('jnew')
  // Orion's last star: its lines, each drawn in its turn inside the group
  // that fades, then the lights gather.
  const lines = count(journey(7).right, '<line')
  expect(lines).toBeGreaterThan(5)
  const whole = plain(7, 'complete')
  expect(count(whole.right, 'class="jq')).toBe(lines)
  expect(count(whole.right, '<g class="jfade">')).toBe(1)
  expect(whole.css).toContain('@keyframes jfade')
  expect(whole.right).toContain('jsp0')
  expect(whole.right).toContain('jpole')
  // At rest Orion, whole, has no line; nor has the next figure in hand.
  expect(count(plain(7).right, '<line')).toBe(0)
  expect(count(plain(16).right, '<line')).toBe(0)
  expect(stars(plain(16).right)).toBe(7 + 3)
  expect(count(plain(55).right, '<line')).toBe(0)
  // Cygnus, for the shader: 4 more than in the other styles.
  expect(cygnus(0, 'stars')).toEqual({ cygMode: 4, cygLit: 0 })
  expect(cygnus(9, 'stars')).toEqual({ cygMode: 5, cygLit: 2 })
  expect(cygnus(9, 'stars', true)).toEqual({ cygMode: 7, cygLit: 2 })
  expect(cygnus(13, 'stars')).toEqual({ cygMode: 6, cygLit: 6 })
  // What waits while Claude works is the next star, not a line.
  const next = waitSegment(1, 'stars')
  expect([next.waitAX, next.waitAY]).toEqual([next.waitBX, next.waitBY])
  const line = waitSegment(1)
  expect([line.waitAX, line.waitAY]).not.toEqual([line.waitBX, line.waitBY])
  // This month's constellation too.
  const month = (lit: number, fresh: boolean) => journey(0, undefined, false, { chart: archer, lit, fresh }, 'stars')
  expect(count(month(3, false).west, '<line')).toBe(0)
  expect(count(month(archer.stars.length, false).west, '<line')).toBe(0)
  expect(count(month(archer.stars.length, true).west, 'class="jq')).toBe(archer.stars.length - 1 + archer.extra.length)
  expect(month(archer.stars.length, true).west).toContain('jmerge')
})

test("the 'simple' style is 'stars' with smaller bright stars, kept in place", () => {
  const radii = (svg: string) => [...svg.matchAll(/<circle(?: class="[^"]*")? cx="[^"]*" cy="[^"]*" r="([0-9.]+)"/g)].map(m => Number(m[1]))
  const lines = (svg: string) => count(svg, '<line')
  for (const tasks of [3, 16, 40]) {
    const stars = journey(tasks, undefined, false, undefined, 'stars').right
    const simple = journey(tasks, undefined, false, undefined, 'simple').right
    // The same stars and lines (none at rest), drawn smaller.
    expect(radii(simple).length).toBe(radii(stars).length)
    expect(lines(simple)).toBe(lines(stars))
    expect(Math.max(...radii(simple))).toBeLessThan(Math.max(...radii(stars)))
  }
  // The smallest stars stay about as they are.
  const faint = (style: 'stars' | 'simple') => Math.min(...radii(journey(55, undefined, false, undefined, style).right))
  expect(Math.abs(faint('simple') - faint('stars'))).toBeLessThan(0.15)
  // A finished figure's moment plays as in 'stars'.
  const whole = journey(7, 'complete', false, undefined, 'simple')
  expect(count(whole.right, '<g class="jfade">')).toBe(1)
  // Drawing in 'simple' leaves the next drawing in another style as it was.
  expect(journey(16, undefined, false, undefined, 'stars').right).toBe(journey(16, undefined, false, undefined, 'stars').right)
  // Cygnus, for the shader: 8 more than in 'stars' (smaller, and kept in place).
  expect(cygnus(0, 'simple')).toEqual({ cygMode: 12, cygLit: 0 })
  expect(cygnus(9, 'simple', true)).toEqual({ cygMode: 15, cygLit: 2 })
  expect(cygnus(13, 'simple')).toEqual({ cygMode: 14, cygLit: 6 })
  const next = waitSegment(1, 'simple')
  expect([next.waitAX, next.waitAY]).toEqual([next.waitBX, next.waitBY])
})

// This month's constellation is linked a star a task, like the journey's own.
test("this month's constellation shows as far as it has been linked", () => {
  const lines = (lit: number, fresh = false) => count(journey(0, undefined, false, { chart: archer, lit, fresh }).west, '<line')
  expect(lines(0)).toBe(0)
  expect(lines(1)).toBe(0)
  expect(lines(2)).toBe(1)
  expect(lines(3)).toBe(3) // the third star also closes a shape
  expect(lines(archer.stars.length)).toBe(archer.stars.length - 1 + archer.extra.length)
  // A star linked just now draws its own lines in; nothing else is added.
  const fresh = journey(0, undefined, false, { chart: archer, lit: 3, fresh: true })
  expect(count(fresh.west, '<line')).toBe(3)
  expect(count(fresh.west, 'class="ml')).toBe(2)
  expect(fresh.west).toContain('mnew')
  expect(fresh.west).not.toContain('jsp0')
  // Its last star: the finishing moment every constellation has. Its stars'
  // lights gather, one light crosses from the left box to the right, and
  // the pole star swells as it arrives.
  const whole = journey(0, undefined, false, { chart: archer, lit: archer.stars.length, fresh: true })
  expect(count(whole.west, '<g class="jsp')).toBe(archer.stars.length)
  expect(whole.west).toContain('jmerge')
  expect(whole.west).toContain('jorbw')
  expect(whole.right).toContain('jorbe')
  expect(whole.right).toContain('jpole')
  expect(whole.css).toContain('@keyframes jpole')
  // At rest it is whole, with no moment.
  const rest = journey(0, undefined, false, { chart: archer, lit: archer.stars.length, fresh: false })
  expect(rest.west).not.toContain('jsp0')
  expect(rest.right).not.toContain('jpole')
})

test('a constellation of the journey is not also shown as the month\'s', () => {
  const lion = SIGNS.find(sign => sign.name === 'Leo')!
  expect(showsMonthly(lion)).toBe(false)
  expect(showsMonthly(archer)).toBe(true)
})

test('a stretch of the year is named by its sign and the year it began', () => {
  expect(stretchOf(new Date(2026, 10, 30).getTime())).toBe('Sagittarius 2026')
  expect(stretchOf(new Date(2026, 11, 22).getTime())).toBe('Capricornus 2026')
  expect(stretchOf(new Date(2027, 0, 5).getTime())).toBe('Capricornus 2026')
  expect(stretchOf(new Date(2027, 0, 20).getTime())).toBe('Aquarius 2027')
})
