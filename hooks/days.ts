// Special nights of the real calendar, read from the local date.
//
// Meteor showers: around each major shower's peak (the night before to the
// night after) shooting stars fall more often, streaming out of the part of
// the sky where that shower seems to come from, most of all on the peak.
//
// Chilseok (the seventh night of the seventh lunar month): the Weaver star
// (Vega) and the Herdsman star (Altair) meet across the Milky Way on a bridge
// of small lights, as in the tale. Its solar dates move every year, so they
// are listed here; the list runs to 2033 and needs extending after that.

export type Shower = {
  name: string
  month: number
  day: number
  /** Where in the scene (1600 x 900) the shooting stars stream out from. */
  radiant: { x: number; y: number }
}

// Peak nights of the major showers, as seen from the northern hemisphere.
export const SHOWERS: readonly Shower[] = [
  { name: 'Quadrantids', month: 1, day: 3, radiant: { x: 1250, y: 70 } },
  { name: 'Lyrids', month: 4, day: 22, radiant: { x: 300, y: 110 } },
  { name: 'Eta Aquariids', month: 5, day: 6, radiant: { x: 1350, y: 190 } },
  { name: 'Perseids', month: 8, day: 12, radiant: { x: 260, y: 80 } },
  { name: 'Orionids', month: 10, day: 21, radiant: { x: 1380, y: 150 } },
  { name: 'Leonids', month: 11, day: 17, radiant: { x: 300, y: 150 } },
  { name: 'Geminids', month: 12, day: 14, radiant: { x: 1300, y: 100 } },
]

// Chilseok's solar dates (month, day), by year.
const CHILSEOK: Record<number, readonly [number, number]> = {
  2026: [8, 19],
  2027: [8, 8],
  2028: [8, 26],
  2029: [8, 16],
  2030: [8, 5],
  2031: [8, 24],
  2032: [8, 12],
  2033: [8, 1],
}

export type Today = {
  shower?: Shower & { peak: boolean }
  chilseok: boolean
}

const DAY = 86400000

/** What is special about the local date of `ms`. */
export function today(ms: number): Today {
  const now = new Date(ms)
  const midnight = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime()
  const at = midnight(now.getFullYear(), now.getMonth() + 1, now.getDate())
  let shower: Today['shower']
  for (const s of SHOWERS) {
    // The peak this year, last year or next year, whichever is nearest.
    for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
      const off = Math.round((at - midnight(y, s.month, s.day)) / DAY)
      if (Math.abs(off) <= 1) {
        shower = { ...s, peak: off === 0 }
      }
    }
  }
  const c = CHILSEOK[now.getFullYear()]
  const chilseok = c !== undefined && now.getMonth() + 1 === c[0] && now.getDate() === c[1]
  return { shower, chilseok }
}

/** A line for the status command about tonight, or none. */
export function tonightLine(t: Today): string | undefined {
  const parts: string[] = []
  if (t.shower) {
    parts.push(t.shower.peak ? `Tonight the ${t.shower.name} are at their peak` : `The ${t.shower.name} are near their peak`)
  }
  if (t.chilseok) {
    parts.push('Tonight is Chilseok, the night the Weaver Girl (Vega) and the Cowherd (Altair) meet')
  }
  return parts.length > 0 ? parts.join(' · ') : undefined
}
