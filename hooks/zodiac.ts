// The twelve constellations of the zodiac, one for each stretch of the year.
// The one for today's date shows in the upper left of the sky (journey.ts
// draws it). Stars are given as they sit in the real sky: right ascension and
// declination in degrees, apparent magnitude, spectral class; `from` says
// which earlier star each one's line comes from, `extra` closes shapes.
//
// The dates are the customary ones of the signs, not where the sun stands
// today, which has drifted by about one constellation since they were set.

export type Spectral = 'B' | 'A' | 'F' | 'G' | 'K' | 'M'
export type SkyStar = readonly [ra: number, dec: number, mag: number, spec: Spectral]
export type Chart = {
  stars: readonly SkyStar[]
  from: readonly number[]
  extra: readonly (readonly [number, number])[]
}
export type Sign = Chart & {
  name: string
  /** The first day of its stretch: month, day. */
  start: readonly [number, number]
}

// Leo and Virgo are also constellations of the journey's spring sky.
export const LEO: Chart = {
  stars: [
    [152.1, 12.0, 1.35, 'B'], // Regulus
    [151.8, 16.8, 3.49, 'A'], // Eta Leonis
    [155.0, 19.8, 2.08, 'K'], // Algieba
    [154.2, 23.4, 3.44, 'F'], // Adhafera
    [148.2, 26.0, 3.88, 'K'], // Rasalas
    [146.5, 23.8, 2.98, 'G'], // Algenubi
    [168.5, 20.5, 2.56, 'A'], // Zosma
    [177.3, 14.6, 2.14, 'A'], // Denebola
    [168.6, 15.4, 3.33, 'A'], // Chertan
  ],
  from: [-1, 0, 1, 2, 3, 4, 2, 6, 7],
  extra: [
    [8, 0],
    [8, 6],
  ],
}

export const VIRGO: Chart = {
  stars: [
    [201.3, -11.2, 0.97, 'B'], // Spica
    [190.4, -1.4, 2.74, 'F'], // Porrima
    [184.9, -0.7, 3.89, 'A'], // Zaniah
    [177.7, 1.8, 3.61, 'F'], // Zavijava
    [193.9, 3.4, 3.38, 'M'], // Minelauva
    [195.5, 11.0, 2.83, 'G'], // Vindemiatrix
    [203.7, -0.6, 3.37, 'A'], // Heze
  ],
  from: [-1, 0, 1, 2, 1, 4, 0],
  extra: [[6, 4]],
}

// In the order of the year, from the sign that starts on January 20.
export const SIGNS: readonly Sign[] = [
  {
    name: 'Aquarius',
    start: [1, 20],
    stars: [
      [331.4, -0.3, 2.95, 'G'], // Sadalmelik
      [322.9, -5.6, 2.9, 'G'], // Sadalsuud
      [311.9, -9.5, 3.8, 'A'], // Albali
      [335.4, -1.4, 3.8, 'A'], // Sadachbia
      [337.2, 0.0, 3.65, 'F'], // Zeta Aquarii
      [338.8, -0.1, 4.0, 'B'], // Eta Aquarii
      [343.2, -7.6, 3.7, 'M'], // Lambda Aquarii
      [343.7, -15.8, 3.3, 'A'], // Skat
    ],
    from: [-1, 0, 1, 0, 3, 4, 3, 6],
    extra: [],
  },
  {
    name: 'Pisces',
    start: [2, 19],
    stars: [
      [30.5, 2.8, 3.8, 'A'], // Alrescha
      [26.3, 9.2, 4.3, 'K'], // Omicron Piscium
      [22.9, 15.3, 3.6, 'G'], // Eta Piscium
      [15.7, 7.9, 4.3, 'K'], // Epsilon Piscium
      [12.2, 7.6, 4.4, 'K'], // Delta Piscium
      [-0.2, 6.9, 4.0, 'F'], // Omega Piscium
      [-5.0, 5.6, 4.1, 'F'], // Iota Piscium
      [-10.7, 3.3, 3.7, 'G'], // Gamma Piscium
    ],
    from: [-1, 0, 1, 0, 3, 4, 5, 6],
    extra: [],
  },
  {
    name: 'Aries',
    start: [3, 21],
    stars: [
      [31.8, 23.5, 2.0, 'K'], // Hamal
      [28.7, 20.8, 2.64, 'A'], // Sheratan
      [28.4, 19.3, 3.88, 'A'], // Mesarthim
      [42.5, 27.3, 3.63, 'B'], // Bharani
    ],
    from: [-1, 0, 1, 0],
    extra: [],
  },
  {
    name: 'Taurus',
    start: [4, 20],
    stars: [
      [69.0, 16.5, 0.85, 'K'], // Aldebaran
      [65.0, 15.6, 3.65, 'G'], // Prima Hyadum
      [67.2, 19.2, 3.53, 'K'], // Ain
      [81.6, 28.6, 1.65, 'B'], // Elnath
      [84.4, 21.1, 3.0, 'B'], // Tianguan
      [60.2, 12.5, 3.47, 'B'], // Lambda Tauri
    ],
    from: [-1, 0, 1, 2, 0, 1],
    extra: [],
  },
  {
    name: 'Gemini',
    start: [5, 21],
    stars: [
      [116.3, 28.0, 1.14, 'K'], // Pollux
      [113.6, 31.9, 1.58, 'A'], // Castor
      [101.0, 25.1, 3.0, 'G'], // Mebsuta
      [95.7, 22.5, 2.9, 'M'], // Tejat
      [110.0, 22.0, 3.5, 'F'], // Wasat
      [99.4, 16.4, 1.93, 'A'], // Alhena
    ],
    from: [-1, 0, 1, 2, 0, 4],
    extra: [],
  },
  {
    name: 'Cancer',
    start: [6, 22],
    stars: [
      [131.2, 18.2, 3.9, 'K'], // Asellus Australis
      [130.8, 21.5, 4.7, 'A'], // Asellus Borealis
      [131.7, 28.8, 4.0, 'G'], // Iota Cancri
      [134.6, 11.9, 4.3, 'A'], // Acubens
      [124.1, 9.2, 3.5, 'K'], // Tarf
    ],
    from: [-1, 0, 1, 0, 0],
    extra: [],
  },
  { name: 'Leo', start: [7, 23], ...LEO },
  { name: 'Virgo', start: [8, 23], ...VIRGO },
  {
    name: 'Libra',
    start: [9, 23],
    stars: [
      [222.7, -16.0, 2.75, 'A'], // Zubenelgenubi
      [229.3, -9.4, 2.61, 'B'], // Zubeneschamali
      [233.9, -14.8, 3.9, 'K'], // Zubenelhakrabi
      [226.0, -25.3, 3.3, 'M'], // Brachium
    ],
    from: [-1, 0, 1, 0],
    extra: [[2, 0]],
  },
  {
    name: 'Scorpius',
    start: [10, 23],
    stars: [
      [247.4, -26.4, 1.0, 'M'], // Antares
      [240.1, -22.6, 2.3, 'B'], // Dschubba
      [241.4, -19.8, 2.6, 'B'], // Acrab
      [239.7, -26.1, 2.9, 'B'], // Pi Scorpii
      [249.0, -28.2, 2.8, 'B'], // Tau Scorpii
      [252.5, -34.3, 2.3, 'K'], // Larawag
      [253.6, -42.4, 3.6, 'K'], // Zeta Scorpii
      [264.3, -43.0, 1.9, 'F'], // Sargas
      [263.4, -37.1, 1.6, 'B'], // Shaula
    ],
    from: [-1, 0, 1, 1, 0, 4, 5, 6, 7],
    extra: [],
  },
  {
    name: 'Sagittarius',
    start: [11, 22],
    stars: [
      [276.0, -34.4, 1.8, 'B'], // Kaus Australis
      [275.2, -29.8, 2.7, 'K'], // Kaus Media
      [271.5, -30.4, 3.0, 'K'], // Alnasl
      [277.0, -25.4, 2.8, 'K'], // Kaus Borealis
      [281.4, -27.0, 3.2, 'B'], // Phi Sagittarii
      [285.7, -29.9, 2.6, 'A'], // Ascella
      [283.8, -26.3, 2.0, 'B'], // Nunki
      [286.7, -27.7, 3.3, 'K'], // Tau Sagittarii
    ],
    from: [-1, 0, 1, 1, 3, 0, 4, 6],
    extra: [
      [2, 0],
      [4, 1],
      [5, 4],
      [7, 5],
    ],
  },
  {
    name: 'Capricornus',
    start: [12, 22],
    stars: [
      [326.8, -16.1, 2.85, 'A'], // Deneb Algedi
      [325.0, -16.7, 3.7, 'F'], // Nashira
      [316.5, -17.2, 4.1, 'A'], // Theta Capricorni
      [305.3, -14.8, 3.1, 'K'], // Dabih
      [304.5, -12.5, 3.6, 'G'], // Algedi
      [312.9, -26.9, 4.1, 'K'], // Omega Capricorni
      [321.7, -22.4, 3.7, 'G'], // Zeta Capricorni
    ],
    from: [-1, 0, 1, 2, 3, 3, 5],
    extra: [[6, 0]],
  },
]

/** The sign whose stretch of the year the local date of `ms` falls in. */
export function signOf(ms: number): Sign {
  const now = new Date(ms)
  const key = (now.getMonth() + 1) * 100 + now.getDate()
  // Before January 20 it is still the last sign of the list.
  let found = SIGNS[SIGNS.length - 1]!
  for (const sign of SIGNS) {
    if (sign.start[0] * 100 + sign.start[1] <= key) {
      found = sign
    }
  }
  return found
}

/**
 * A name for the stretch of the year the local date of `ms` falls in: its
 * sign and the year the stretch began (Capricorn's runs into January).
 */
export function stretchOf(ms: number): string {
  const now = new Date(ms)
  const sign = signOf(ms)
  const key = (now.getMonth() + 1) * 100 + now.getDate()
  const began = key < sign.start[0] * 100 + sign.start[1] ? now.getFullYear() - 1 : now.getFullYear()
  return `${sign.name} ${began}`
}
