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
  { name: '사분의자리 유성우', month: 1, day: 3, radiant: { x: 1250, y: 70 } },
  { name: '거문고자리 유성우', month: 4, day: 22, radiant: { x: 300, y: 110 } },
  { name: '물병자리 에타 유성우', month: 5, day: 6, radiant: { x: 1350, y: 190 } },
  { name: '페르세우스자리 유성우', month: 8, day: 12, radiant: { x: 260, y: 80 } },
  { name: '오리온자리 유성우', month: 10, day: 21, radiant: { x: 1380, y: 150 } },
  { name: '사자자리 유성우', month: 11, day: 17, radiant: { x: 300, y: 150 } },
  { name: '쌍둥이자리 유성우', month: 12, day: 14, radiant: { x: 1300, y: 100 } },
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
    parts.push(t.shower.peak ? `오늘 밤은 ${t.shower.name} 극대일입니다` : `${t.shower.name} 기간입니다`)
  }
  if (t.chilseok) {
    parts.push('오늘은 칠월칠석, 견우와 직녀가 만나는 밤입니다')
  }
  return parts.length > 0 ? parts.join(' · ') : undefined
}
